package com.vaultlan.app.network

import android.content.Context
import android.os.BatteryManager
import android.os.Build
import android.os.StatFs
import android.os.SystemClock
import android.util.Base64
import com.vaultlan.app.media.AndroidMediaBridge
import com.vaultlan.app.media.shouldAcceptDesktopMediaState
import com.vaultlan.app.media.shouldExecuteAndroidMediaCommand
import com.vaultlan.app.phone.PhoneControlManager
import com.vaultlan.app.security.Identity
import com.vaultlan.app.security.PairingCrypto
import com.vaultlan.app.security.Stored
import com.vaultlan.app.security.TrustedComputer
import com.vaultlan.app.security.VaultStorage
import com.vaultlan.app.tools.BarcodeScanRequest
import com.vaultlan.app.tools.CustomMacroItem
import com.vaultlan.app.tools.ScanCaptureRequest
import com.vaultlan.app.tools.SystemStatsSample
import com.vaultlan.app.tools.TeleprompterData
import com.vaultlan.app.tools.parseBarcodeScanRequest
import com.vaultlan.app.tools.parseCustomMacros
import com.vaultlan.app.tools.parseScanCaptureRequest
import com.vaultlan.app.tools.parseSystemStats
import com.vaultlan.app.tools.parseTeleprompter
import com.vaultlan.app.transfer.FileTransferManager
import com.vaultlan.app.transfer.TransferConnection
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import org.json.JSONArray
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import org.json.JSONObject
import java.net.Inet4Address
import java.util.UUID

enum class LanPhase { STARTING, OFFLINE, SEARCHING, CONNECTING, VERIFYING, AWAITING_NETWORK_TRUST, CONNECTED, ERROR }
enum class LanIssue { INVALID, EXPIRED, DECLINED, BUSY, PAIR_REQUIRED, REVOKED, DISCONNECTED, UNAVAILABLE }

data class NetworkApproval(val peerId: UUID, val name: String, val signature: String)
data class SasConfirmation(val sessionId: UUID, val name: String, val sas: String, val expiresAt: Long, val accepted: Boolean = false)
data class LanView(
    val phase: LanPhase = LanPhase.STARTING,
    val issue: LanIssue? = null,
    val name: String? = null,
    val latencyMs: Long? = null,
    val confirmation: SasConfirmation? = null,
    val networkApproval: NetworkApproval? = null,
    val peers: List<TrustedComputer> = emptyList(),
    val media: PcMedia? = null,
    val activeWindow: ActiveWindowState? = null,
    val inputEnabled: Boolean = false,
    val ringing: Boolean = false,
    val features: Set<String> = emptySet(),
    val pendingScanRequest: ScanCaptureRequest? = null,
    val pendingBarcodeRequest: BarcodeScanRequest? = null,
    val teleprompter: TeleprompterData? = null,
    val systemStats: SystemStatsSample? = null,
    val systemStatsHistory: List<SystemStatsSample> = emptyList(),
    val customMacros: List<CustomMacroItem> = emptyList(),
)

private data class Target(
    val ips: List<Inet4Address>, val port: Int, val id: UUID? = null, val name: String? = null,
    val fingerprint: String? = null, val token: String? = null, val pin: String? = null,
    val expiresAt: Long? = null, val saved: Boolean = false,
)

private class Attempt(val target: Target, val network: LocalNetwork, val transport: TlsSocket, val index: Int) {
    lateinit var socket: WebSocket
    var confirmation: SasConfirmation? = null
    var desktopId: UUID? = null
    var connected = false
    var transfer: TransferConnection? = null
    val exchangeId: UUID = UUID.randomUUID()
    var features: Set<String> = emptySet()
    var deadline = SystemClock.elapsedRealtime() + 10_000
    var nextPing = 0L
    var ping: Envelope? = null
    var pingStarted = 0L
}

internal class LanEngine(private val context: Context, private val scope: CoroutineScope) {
    private val events = Channel<() -> Unit>(64)
    val transfers = FileTransferManager(context, scope)
    private val alarm = PhoneAlarm(context, scope) { enqueue { ring(false) } }
    private val mediaBridge = AndroidMediaBridge(context, scope) { payload -> offer(MessageType.MEDIA_STATE, payload) }
    private val phoneControl = PhoneControlManager(context, scope) { payload -> offer(MessageType.PHONE_STATE, payload) }
    private val state = MutableStateFlow(LanView())
    val view: StateFlow<LanView> = state
    private val networks = NetworkSignatureProvider(context)
    private val discovery = Discovery(context, scope)
    private lateinit var storage: VaultStorage
    private lateinit var stored: Stored
    private lateinit var identity: Identity
    private var local: LocalNetwork? = null
    private val discovered = mutableMapOf<UUID, DiscoveredComputer>()
    private var active: Attempt? = null
    private var preferred: UUID? = null
    private var paused = false
    private var scanning = false
    private var scanAt = 0L
    private var retryAt = 0L
    private var retry = 1_000L
    @Volatile private var exchange: Pair<UUID, Set<String>>? = null
    val session get() = exchange?.first

    fun stopAlarm() { enqueue { ring(false) } }
    fun clearPendingScanRequest() { enqueue { state.value = state.value.copy(pendingScanRequest = null) } }
    fun clearPendingBarcodeRequest() { enqueue { state.value = state.value.copy(pendingBarcodeRequest = null) } }

    private fun ring(active: Boolean) {
        val playing = alarm.set(active)
        state.value = state.value.copy(ringing = playing)
        phoneControl.setRinging(playing)
        offer(MessageType.RING_DEVICE, JSONObject().put("active", playing))
    }

    fun offer(type: MessageType, payload: JSONObject): Boolean {
        val session = exchange ?: return false
        val feature = when (type) {
            MessageType.NOTIFICATION_POST, MessageType.TWO_FA_DETECTED -> "notifications"
            MessageType.CLIPBOARD_SYNC -> "clipboard"
            MessageType.OPEN_URL -> "links"
            MessageType.MEDIA_COMMAND, MessageType.MEDIA_STATE -> "media"
            MessageType.INPUT_EVENT,
            MessageType.SLEEP_TIMER_COMMAND,
            MessageType.PHONE_STATE,
            MessageType.BARCODE_SCAN_RESULT,
            MessageType.SYSTEM_STATS_SUBSCRIBE,
            MessageType.CUSTOM_MACRO_EXEC -> "input"
            MessageType.RING_DEVICE -> "ring"
            in ExchangePort.fileTypes -> "transfer"
            else -> return false
        }
        if (feature !in session.second) return false
        val text = Envelope.create(type, payload).encode()
        if (text.toByteArray(Charsets.UTF_8).size > MAX_MESSAGE) return false
        return enqueue {
            val connection = active?.takeIf { it.connected && it.exchangeId == session.first } ?: return@enqueue
            if (type == MessageType.INPUT_EVENT && !state.value.inputEnabled) return@enqueue
            if (checkNetwork(connection) && !connection.socket.send(text)) lost(connection)
        }
    }

    init {
        scope.launch {
            var callback: android.net.ConnectivityManager.NetworkCallback? = null
            try {
                storage = VaultStorage(context)
                stored = storage.read()
                identity = storage.identity(stored)
                preferred = stored.peers.lastOrNull()?.id
                callback = networks.observe { enqueue(::networkChanged) }
                networkChanged()
                launch {
                    while (true) {
                        delay(250)
                        enqueue(::tick)
                    }
                }
                for (action in events) {
                    try {
                        action()
                    } catch (error: Exception) {
                        if (error is CancellationException) throw error
                        halt(LanIssue.UNAVAILABLE)
                    }
                }
            } catch (error: Exception) {
                if (error is CancellationException) throw error
                state.value = LanView(LanPhase.ERROR, LanIssue.UNAVAILABLE)
            } finally {
                callback?.let(networks::stop)
                discovery.stop()
                close()
                events.close()
            }
        }
    }

    private fun enqueue(action: () -> Unit) = events.trySend(action).isSuccess

    fun scan(value: String) { enqueue { input { parseQr(value) } } }

    fun manual(ip: String, port: String, pin: String) {
        enqueue {
            input {
                require(pin.length == 6 && pin.all { it in '0'..'9' })
                Target(listOf(ipv4(ip.trim())), port.toInt().also { require(it in 1..65535) }, pin = pin)
            }
        }
    }

    fun select(id: UUID) {
        enqueue {
            if (stored.peers.any { it.id == id }) {
                close()
                preferred = id
                paused = false
                retryAt = 0
                retry = 1_000
                search()
                reconnect()
            }
        }
    }

    fun revoke(id: UUID) {
        enqueue {
            save(stored.peers.filterNot { it.id == id })
            if (preferred == id || active?.desktopId == id) {
                preferred = null
                active?.let { end(it, "revoked") }
                halt(LanIssue.REVOKED)
            } else state.value = state.value.copy(peers = stored.peers)
        }
    }

    fun disconnect() {
        enqueue {
            active?.let { end(it, "disconnected") }
            halt(LanIssue.DISCONNECTED)
        }
    }

    fun confirm(id: UUID, accept: Boolean) {
        enqueue {
            val connection = active ?: return@enqueue
            val confirmation = connection.confirmation?.takeIf { it.sessionId == id && !it.accepted } ?: return@enqueue
            if (!checkNetwork(connection)) return@enqueue
            if (now() >= connection.deadline) {
                halt(LanIssue.EXPIRED)
            } else if (!accept) {
                end(connection, "declined")
                halt(LanIssue.DECLINED)
            } else if (send(connection, MessageType.PAIR_CONFIRM, JSONObject().put("sessionId", id.toString()))) {
                connection.confirmation = confirmation.copy(accepted = true)
                state.value = state.value.copy(confirmation = connection.confirmation)
            } else lost(connection)
        }
    }

    fun approve(request: NetworkApproval, accept: Boolean) {
        enqueue {
            val network = networks.current()
            if (state.value.networkApproval != request || network != local || network?.signature != request.signature) return@enqueue
            if (accept) {
                save(stored.peers.map { if (it.id == request.peerId) it.copy(networks = it.networks + request.signature) else it })
                search()
                reconnect()
            } else halt(LanIssue.DECLINED)
        }
    }

    fun stop() { scope.cancel() }

    private fun search(issue: LanIssue? = null) {
        state.value = LanView(
            if (local == null) LanPhase.OFFLINE else LanPhase.SEARCHING,
            issue,
            peers = stored.peers,
            teleprompter = state.value.teleprompter,
        )
        startScan()
    }

    private fun networkChanged() {
        val next = networks.current()
        if (local == next && state.value.phase != LanPhase.STARTING) return
        close()
        resetScan()
        local = next
        retryAt = 0
        retry = 1_000
        search()
        reconnect()
    }

    private fun resetScan() {
        discovery.stop()
        scanning = false
        scanAt = 0
        discovered.clear()
    }

    private fun startScan() {
        val network = local ?: return
        if ((scanning && discovery.running) || now() < scanAt) return
        scanning = discovery.start(network, { computer ->
            enqueue {
                if (local == network) {
                    discovered[computer.id] = computer
                    reconnect()
                }
            }
        }, { id -> enqueue { if (local == network) discovered.remove(id) } })
        scanAt = now() + 8_000
    }

    private fun reconnect() {
        val network = local ?: return
        if (paused || active != null || now() < retryAt) return
        val peer = stored.peers.firstOrNull { it.id == preferred } ?: return
        if (network.signature !in peer.networks) {
            val request = NetworkApproval(peer.id, peer.name, network.signature)
            state.value = LanView(LanPhase.AWAITING_NETWORK_TRUST, name = peer.name, networkApproval = request, peers = stored.peers)
            return
        }
        val host = discovered[peer.id]?.takeIf { peer.fingerprint.startsWith(it.fingerprintPrefix) } ?: return
        open(Target(listOf(host.ip), host.port, peer.id, peer.name, peer.fingerprint, saved = true))
    }

    private fun input(parse: () -> Target) {
        val target = runCatching(parse).getOrElse {
            state.value = state.value.copy(issue = LanIssue.INVALID)
            return
        }
        if (target.expiresAt?.let { it <= System.currentTimeMillis() } == true) {
            state.value = state.value.copy(issue = LanIssue.EXPIRED)
        } else if (active != null) {
            state.value = state.value.copy(issue = LanIssue.BUSY)
        } else {
            paused = false
            open(target)
        }
    }

    private fun open(target: Target, startIndex: Int = 0) {
        val network = networks.current()?.takeIf { it == local } ?: run {
            networkChanged()
            return
        }
        val index = (startIndex until target.ips.size).firstOrNull { network.contains(target.ips[it]) }
        if (index == null) {
            halt(LanIssue.INVALID)
            return
        }
        if (target.saved && stored.peers.none { it.id == target.id && network.signature in it.networks }) return
        val transport = TlsSocket(identity, network, target.fingerprint?.let(PairingCrypto::parseFingerprint))
        val connection = Attempt(target, network, transport, index)
        try {
            connection.socket = transport.open(target.ips[index], target.port, listener(connection))
        } catch (error: Exception) {
            transport.dispose()
            throw error
        }
        active = connection
        state.value = LanView(LanPhase.CONNECTING, name = target.name, peers = stored.peers)
    }

    private fun listener(connection: Attempt) = object : WebSocketListener() {
        fun handle(webSocket: WebSocket, action: () -> Unit) {
            if (!enqueue { if (active === connection) action() }) webSocket.cancel()
        }
        override fun onOpen(webSocket: WebSocket, response: Response) = handle(webSocket) { sendRequest(connection) }
        override fun onMessage(webSocket: WebSocket, text: String) = handle(webSocket) { read(connection, text) }
        override fun onMessage(webSocket: WebSocket, bytes: ByteString) = handle(webSocket) { halt(LanIssue.INVALID) }
        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) = handle(webSocket) { lost(connection) }
        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = handle(webSocket) { lost(connection) }
    }

    private fun sendRequest(connection: Attempt) {
        if (!checkNetwork(connection)) return
        if (connection.target.expiresAt?.let { it <= System.currentTimeMillis() } == true) {
            halt(LanIssue.EXPIRED)
            return
        }
        val request = JSONObject().put("deviceId", identity.id.toString()).put("deviceName", deviceName())
        connection.target.token?.let { request.put("token", it) }
        connection.target.pin?.let { request.put("pin", it) }
        if (!send(connection, MessageType.PAIR_REQUEST, request)) lost(connection)
    }

    private fun read(connection: Attempt, text: String) {
        if (!checkNetwork(connection)) return
        try {
            val frame = Envelope.parse(text)
            val payload = frame.payload
            when {
                frame.type == MessageType.PAIR_REJECT -> {
                    val issue = when (payload.getString("reason")) {
                        "expired" -> LanIssue.EXPIRED
                        "declined" -> LanIssue.DECLINED
                        "revoked" -> LanIssue.REVOKED
                        "disconnected" -> LanIssue.DISCONNECTED
                        "busy" -> LanIssue.BUSY
                        "pair_required" -> LanIssue.PAIR_REQUIRED
                        else -> LanIssue.INVALID
                    }
                    if (issue == LanIssue.BUSY && connection.target.saved) lost(connection) else {
                        if (connection.connected) transfers.disconnected(explicit = true)
                        halt(issue)
                    }
                }
                !connection.connected && frame.type == MessageType.PAIR_CHALLENGE -> challenge(connection, payload)
                !connection.connected && frame.type == MessageType.PAIR_CONFIRM -> finish(connection, payload)
                connection.connected && frame.type == MessageType.PING -> {
                    val pong = JSONObject().put("pingId", frame.id.toString()).put("sentAt", payload.getLong("sentAt"))
                    if (!send(connection, MessageType.PONG, pong)) lost(connection)
                }
                connection.connected && frame.type == MessageType.PONG -> {
                    val ping = connection.ping
                    if (ping != null && ping.id.toString() == payload.getString("pingId") &&
                        ping.payload.getLong("sentAt") == payload.getLong("sentAt")) {
                        connection.ping = null
                        state.value = state.value.copy(latencyMs = now() - connection.pingStarted)
                    }
                }
                connection.connected && frame.type == MessageType.DEVICE_STATUS -> DeviceStatus.parse(payload)
                connection.connected && frame.type == MessageType.NOTIFICATION_ACTION && "notifications" in connection.features ->
                    ExchangePort.deliver(connection.exchangeId) { VaultLanNotificationListenerService.act(it, payload) }
                connection.connected && frame.type == MessageType.CLIPBOARD_SYNC && "clipboard" in connection.features ->
                    ExchangePort.deliver(connection.exchangeId) { AndroidClipboard.receive(context, payload) }
                connection.connected && frame.type == MessageType.OPEN_URL && "links" in connection.features ->
                    ExchangePort.deliver(connection.exchangeId) { IncomingLinks.deliver(context, payload.optString("url")) }
                connection.connected && frame.type in ExchangePort.fileTypes ->
                    connection.transfer?.let { transfers.handle(it, frame.type, payload) }
                connection.connected && frame.type == MessageType.MEDIA_STATE && "media" in connection.features -> {
                    if (shouldAcceptDesktopMediaState(payload.optString("source"))) {
                        state.value = state.value.copy(media = PcMedia.parse(payload))
                    }
                }
                connection.connected && frame.type == MessageType.MEDIA_COMMAND && "media" in connection.features -> {
                    if (shouldExecuteAndroidMediaCommand(payload.optString("target"))) {
                        mediaBridge.applyCommand(payload)
                    }
                }
                connection.connected && frame.type == MessageType.INPUT_STATE && "input" in connection.features ->
                    state.value = state.value.copy(inputEnabled = payload.optBoolean("enabled"))
                connection.connected && frame.type == MessageType.ACTIVE_WINDOW_STATE && "input" in connection.features ->
                    state.value = state.value.copy(activeWindow = ActiveWindowState.parse(payload))
                connection.connected && frame.type == MessageType.PHONE_COMMAND && "input" in connection.features ->
                    phoneControl.applyCommand(payload)
                connection.connected && frame.type == MessageType.SCAN_CAPTURE_REQUEST && "transfer" in connection.features ->
                    parseScanCaptureRequest(payload)?.let { req ->
                        state.value = state.value.copy(pendingScanRequest = req)
                    }
                connection.connected && frame.type == MessageType.BARCODE_SCAN_REQUEST && "input" in connection.features ->
                    parseBarcodeScanRequest(payload)?.let { req ->
                        state.value = state.value.copy(pendingBarcodeRequest = req)
                    }
                connection.connected && frame.type == MessageType.TELEPROMPTER_SYNC && "input" in connection.features ->
                    state.value = state.value.copy(teleprompter = parseTeleprompter(payload))
                connection.connected && frame.type == MessageType.SYSTEM_STATS && "input" in connection.features -> {
                    val sample = parseSystemStats(payload)
                    val nextHistory = (state.value.systemStatsHistory + sample).takeLast(15)
                    state.value = state.value.copy(systemStats = sample, systemStatsHistory = nextHistory)
                }
                connection.connected && frame.type == MessageType.CUSTOM_MACROS_SYNC && "input" in connection.features ->
                    state.value = state.value.copy(customMacros = parseCustomMacros(payload))
                connection.connected && frame.type == MessageType.RING_DEVICE && "ring" in connection.features ->
                    ring(payload.optBoolean("active"))
                else -> halt(LanIssue.INVALID)
            }
        } catch (_: org.json.JSONException) {
            halt(LanIssue.INVALID)
        } catch (_: IllegalArgumentException) {
            halt(LanIssue.INVALID)
        }
    }

    private fun challenge(connection: Attempt, payload: JSONObject) {
        require(connection.confirmation == null)
        val session = parseUuid(payload.getString("sessionId"))
        val desktopId = parseUuid(payload.getString("desktopId"))
        require(connection.target.id?.let { it == desktopId } != false)
        val name = cleanName(payload.getString("desktopName"))
        val credential = if (connection.target.saved) {
            Base64.decode(payload.getString("nonce"), Base64.NO_WRAP).also { require(it.size == 32) }
        } else {
            require(payload.isNull("nonce"))
            connection.target.token?.let { Base64.decode(it, Base64.NO_WRAP) }
                ?: requireNotNull(connection.target.pin).toByteArray(Charsets.US_ASCII)
        }
        require(payload.getLong("expiresAt") >= 0)
        val sas = PairingCrypto.sas(credential, connection.transport.fingerprint(), identity.fingerprint)
        connection.desktopId = desktopId
        connection.deadline = now() + 45_000
        connection.confirmation = SasConfirmation(session, name, sas, System.currentTimeMillis() + 45_000)
        state.value = LanView(LanPhase.VERIFYING, name = name, confirmation = connection.confirmation, peers = stored.peers)
    }

    private fun finish(connection: Attempt, payload: JSONObject) {
        require(payload.has("sessionId"))
        val confirm = connection.confirmation
        val name = if (payload.isNull("sessionId")) {
            require(connection.target.saved && confirm == null)
            requireNotNull(connection.target.name)
        } else {
            require(confirm != null && confirm.accepted && confirm.sessionId == parseUuid(payload.getString("sessionId")) &&
                now() < connection.deadline)
            val id = requireNotNull(connection.desktopId)
            val pin = PairingCrypto.hex(connection.transport.fingerprint())
            val old = stored.peers.find { it.id == id && it.fingerprint == pin }
            val peer = TrustedComputer(id, confirm.name, pin, old?.networks.orEmpty() + connection.network.signature)
            save(stored.peers.filterNot { it.id == id } + peer)
            preferred = id
            peer.name
        }
        val advertised = payload.optJSONArray("features") ?: JSONArray()
        connection.features = (0 until advertised.length()).map { advertised.optString(it) }
            .filter { it in ExchangePort.features }.toSet()
        connection.connected = true
        exchange = connection.exchangeId to connection.features
        connection.nextPing = now()
        resetScan()
        retry = 1_000
        state.value = LanView(
            LanPhase.CONNECTED,
            name = name,
            peers = stored.peers,
            features = connection.features,
            teleprompter = state.value.teleprompter,
        )
        if (!sendStatus(connection)) {
            lost(connection)
        } else {
            if ("media" in connection.features) {
                mediaBridge.start()
            }
            if ("input" in connection.features) {
                phoneControl.start(state.value.ringing)
            }
            if ("transfer" in connection.features) {
                val peer = TransferConnection(connection.exchangeId, PairingCrypto.hex(connection.transport.fingerprint()),
                    http = { id, request -> connection.transport.transfer(connection.target.ips[connection.index], connection.target.port, id, request) },
                    send = { type, data -> session == connection.exchangeId && offer(type, data) })
                connection.transfer = peer
                transfers.connected(peer)
            }
        }
    }

    private fun tick() {
        val connection = active
        if (connection == null) {
            startScan()
            reconnect()
            return
        }
        if (!checkNetwork(connection)) return
        val instant = now()
        if (!connection.connected) {
            if (instant >= connection.deadline) {
                if (connection.confirmation == null) lost(connection) else {
                    end(connection, "expired")
                    halt(LanIssue.EXPIRED)
                }
            }
        } else if (connection.ping != null) {
            if (instant - connection.pingStarted >= 5_000) lost(connection)
        } else if (instant >= connection.nextPing) {
            val ping = Envelope.create(MessageType.PING, JSONObject().put("sentAt", System.currentTimeMillis()))
            connection.ping = ping
            connection.pingStarted = instant
            connection.nextPing = instant + 15_000
            if (!connection.socket.send(ping.encode()) || !sendStatus(connection)) lost(connection)
        }
    }

    private fun checkNetwork(connection: Attempt): Boolean {
        if (networks.current() == connection.network) return true
        networkChanged()
        return false
    }

    private fun lost(connection: Attempt) {
        close()
        if (!connection.target.saved && !connection.connected && connection.confirmation == null &&
            connection.index + 1 < connection.target.ips.size) {
            open(connection.target, connection.index + 1)
        } else if (connection.target.saved || connection.connected) {
            retryAt = now() + retry
            retry = (retry * 2).coerceAtMost(8_000)
            resetScan()
            search()
        } else halt(LanIssue.DISCONNECTED)
    }

    private fun halt(issue: LanIssue) {
        close()
        paused = true
        search(issue)
    }

    private fun close() {
        exchange = null
        mediaBridge.stop()
        phoneControl.stop()
        VaultLanNotificationListenerService.resetSession()
        if (active?.connected == true) transfers.disconnected(explicit = false)
        alarm.set(false)
        active?.let {
            it.socket.cancel()
            it.transport.dispose()
        }
        active = null
    }

    private fun save(peers: List<TrustedComputer>) {
        val next = stored.copy(peers = peers)
        storage.write(next)
        stored = next
    }

    private fun end(connection: Attempt, reason: String) {
        val id = connection.confirmation?.sessionId?.toString() ?: JSONObject.NULL
        send(connection, MessageType.PAIR_REJECT, JSONObject().put("sessionId", id).put("reason", reason))
        if (connection.connected) transfers.disconnected(explicit = true)
        alarm.set(false)
        if (connection.socket.close(1000, null)) {
            exchange = null
            mediaBridge.stop()
            phoneControl.stop()
            VaultLanNotificationListenerService.resetSession()
            active = null
            scope.launch {
                delay(500)
                connection.transport.dispose()
            }
        }
    }

    private fun send(connection: Attempt, type: MessageType, payload: JSONObject) =
        connection.socket.send(Envelope.create(type, payload).encode())

    private fun sendStatus(connection: Attempt): Boolean {
        val battery = context.getSystemService(BatteryManager::class.java)
        val level = battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 } ?: 0
        return send(connection, MessageType.DEVICE_STATUS,
            DeviceStatus(level, battery.isCharging, deviceName(), StatFs(context.filesDir.absolutePath).availableBytes).json()
                .put("features", JSONArray(connection.features.toList())))
    }

    private fun deviceName(): String = Build.MODEL.filterNot(Char::isISOControl).take(96).trim()
        .ifEmpty { context.getString(com.vaultlan.app.R.string.app_name) }

    private fun now() = SystemClock.elapsedRealtime()

    private fun parseQr(text: String): Target {
        require(text.length <= MAX_MESSAGE)
        val json = JSONObject(text)
        require(json.getInt("v") == 1)
        val ips = json.getJSONArray("ips")
        require(ips.length() in 1..32)
        val expires = Math.multiplyExact(json.getLong("exp"), 1000L)
        require(expires in 1..(System.currentTimeMillis() + 90_000))
        val port = json.getInt("port").also { require(it in 1..65535) }
        val fingerprint = json.getString("fp").also { PairingCrypto.parseFingerprint(it) }
        val token = json.getString("token").also { require(it.length == 44 && Base64.decode(it, Base64.NO_WRAP).size == 32) }
        return Target(
            List(ips.length()) { ipv4(ips.getString(it)) }, port, parseUuid(json.getString("id")),
            cleanName(json.getString("name")), fingerprint, token, expiresAt = expires,
        )
    }
}
