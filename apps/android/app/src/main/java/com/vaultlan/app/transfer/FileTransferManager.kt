package com.vaultlan.app.transfer

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.security.PairingCrypto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.Call
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

internal enum class TransferStage { PREPARING, WAITING, ACTIVE, PAUSED, COMPLETE, FAILED, CANCELLED }
internal data class TransferRow(
    val id: UUID,
    val name: String,
    val size: Long,
    val bytes: Long,
    val sending: Boolean,
    val stage: TransferStage,
    val bytesPerSecond: Long = 0,
    val error: String? = null,
    val publishedUri: Uri? = null,
    val mimeType: String? = null,
)

internal data class TransferConnection(
    val id: UUID, val fingerprint: String,
    val http: (UUID, Request.Builder) -> Call,
    val send: (MessageType, JSONObject) -> Boolean,
)

internal class FileTransferManager(private val context: Context, private val scope: CoroutineScope) {
    private data class Offer(
        val id: UUID,
        val name: String,
        val size: Long,
        val hash: String,
        val purpose: String = "GENERAL",
    ) {
        fun json() = id(id)
            .put("fileName", name)
            .put("sizeBytes", size)
            .put("sha256", hash)
            .put("chunkSize", TransferRules.CHUNK)
            .apply { if (purpose != "GENERAL") put("purpose", purpose) }
    }

    private class Entry(val owner: String, val id: UUID, val file: File?, val part: TransferStorage.Part?, initial: TransferRow) {
        @Volatile var row = initial
        @Volatile var offer: Offer? = null
        @Volatile var job: Job? = null
        @Volatile var call: Call? = null
        @Volatile var touched = SystemClock.elapsedRealtime()
        @Volatile var started = touched
        @Volatile var base = 0L
        @Volatile var committed = false
        @Volatile var retries = 0
        fun terminal() = row.stage in listOf(TransferStage.COMPLETE, TransferStage.FAILED, TransferStage.CANCELLED)
        fun stopIo() { job?.cancel(); call?.cancel() }
    }

    private val storage = TransferStorage(context)
    private val entries = ConcurrentHashMap<UUID, Entry>()
    private val updates = MutableStateFlow<List<TransferRow>>(emptyList())
    val view = updates.asStateFlow()
    @Volatile private var connection: TransferConnection? = null

    init {
        scope.launch(Dispatchers.IO) {
            while (true) {
                delay(5_000)
                entries.values.filter { SystemClock.elapsedRealtime() - it.touched >= KEEP }.forEach { entry ->
                    if (entries.remove(entry.id, entry)) {
                        entry.stopIo()
                        entry.job?.join()
                        discard(entry)
                        publish()
                    }
                }
            }
        }
    }

    private fun publish() = synchronized(updates) {
        updates.value = entries.values
            .sortedWith(
                compareBy<Entry> { it.terminal() }
                    .thenByDescending { it.touched },
            )
            .map { it.row }
    }

    private fun state(entry: Entry, stage: TransferStage, offset: Long = entry.row.bytes, error: String? = null) {
        val now = SystemClock.elapsedRealtime()
        val seconds = ((now - entry.started) / 1000.0).coerceAtLeast(.1)
        val rate = if (stage == TransferStage.ACTIVE) ((offset - entry.base).coerceAtLeast(0) / seconds).toLong() else 0
        if (offset > entry.row.bytes) entry.retries = 0
        entry.row = entry.row.copy(bytes = offset, stage = stage, bytesPerSecond = rate, error = error)
        entry.touched = now
        publish()
    }

    fun connected(next: TransferConnection) {
        connection = next
        entries.values.filter { it.owner == next.fingerprint && it.file != null && it.row.stage == TransferStage.PAUSED }.forEach {
            val offer = it.offer ?: return@forEach
            state(it, TransferStage.WAITING)
            if (!next.send(MessageType.FILE_OFFER, offer.json())) state(it, TransferStage.PAUSED)
        }
    }

    fun disconnected(explicit: Boolean) {
        connection = null
        entries.values.filterNot(Entry::terminal).forEach {
            if (explicit) cancelEntry(it, null) else {
                it.stopIo()
                state(it, TransferStage.PAUSED)
            }
        }
    }

    fun enqueue(uris: List<Uri>, finished: () -> Unit = {}): Boolean {
        val peer = connection ?: return false
        if (uris.isEmpty() || uris.size > 12 || uris.any { it.scheme != "content" }) return false
        scope.launch(Dispatchers.IO) {
            try {
                for (uri in uris.distinct()) {
                    if (entries.size >= LIMIT || connection?.fingerprint != peer.fingerprint) break
                    val id = UUID.randomUUID()
                    val source = runCatching { storage.source(uri) }.getOrNull() ?: continue
                    val entry = Entry(peer.fingerprint, id, storage.outbound(id), null,
                        TransferRow(id, source.first, 0, 0, true, TransferStage.PREPARING))
                    entries[id] = entry
                    publish()
                    try {
                        val digest = MessageDigest.getInstance("SHA-256")
                        val file = checkNotNull(entry.file)
                        source.second.use { input ->
                            file.outputStream().buffered().use { output ->
                                stream(input, digest) { bytes, count ->
                                    if (entry.terminal()) throw CancellationException()
                                    output.write(bytes, 0, count)
                                }
                            }
                        }
                        if (entry.terminal()) { discard(entry); continue }
                        val offer = Offer(id, source.first, file.length(), PairingCrypto.hex(digest.digest()))
                        entry.offer = offer
                        entry.row = entry.row.copy(size = offer.size)
                        val current = connection?.takeIf { it.fingerprint == entry.owner }
                        state(entry, TransferStage.WAITING)
                        if (current?.send(MessageType.FILE_OFFER, offer.json()) != true) state(entry, TransferStage.PAUSED)
                    } catch (error: Exception) {
                        discard(entry)
                        if (error is CancellationException) throw error
                        state(entry, TransferStage.FAILED, error = "IO_ERROR")
                    }
                }
            } finally { withContext(NonCancellable + Dispatchers.Main.immediate) { finished() } }
        }
        return true
    }

    fun enqueueScanFile(
        sourceFile: File,
        displayName: String,
        purpose: String,
        onQueued: (Boolean) -> Unit = {},
    ): Boolean {
        val peer = connection ?: run {
            runCatching { sourceFile.delete() }
            return false
        }
        if (!sourceFile.isFile || entries.size >= LIMIT) {
            runCatching { sourceFile.delete() }
            return false
        }
        val safePurpose = if (purpose == "SCAN_CLIPBOARD") "SCAN_CLIPBOARD" else "SCAN_FILE"
        val cleanName = TransferRules.name(displayName)
        scope.launch(Dispatchers.IO) {
            var ok = false
            try {
                if (connection?.fingerprint != peer.fingerprint) return@launch
                val id = UUID.randomUUID()
                val entry = Entry(
                    peer.fingerprint,
                    id,
                    storage.outbound(id),
                    null,
                    TransferRow(id, cleanName, 0, 0, true, TransferStage.PREPARING),
                )
                entries[id] = entry
                publish()
                try {
                    val digest = MessageDigest.getInstance("SHA-256")
                    val staged = checkNotNull(entry.file)
                    sourceFile.inputStream().buffered().use { input ->
                        staged.outputStream().buffered().use { output ->
                            stream(input, digest) { bytes, count ->
                                if (entry.terminal()) throw CancellationException()
                                output.write(bytes, 0, count)
                            }
                        }
                    }
                    if (entry.terminal()) {
                        discard(entry)
                        return@launch
                    }
                    val offer = Offer(id, cleanName, staged.length(), PairingCrypto.hex(digest.digest()), safePurpose)
                    entry.offer = offer
                    entry.row = entry.row.copy(size = offer.size)
                    val current = connection?.takeIf { it.fingerprint == entry.owner }
                    state(entry, TransferStage.WAITING)
                    ok = current?.send(MessageType.FILE_OFFER, offer.json()) == true
                    if (!ok) state(entry, TransferStage.PAUSED)
                } catch (error: Exception) {
                    discard(entry)
                    if (error is CancellationException) throw error
                    state(entry, TransferStage.FAILED, error = "IO_ERROR")
                }
            } finally {
                runCatching { sourceFile.delete() }
                withContext(NonCancellable + Dispatchers.Main.immediate) { onQueued(ok) }
            }
        }
        return true
    }

    fun handle(peer: TransferConnection, type: MessageType, data: JSONObject) {
        val id = runCatching { UUID.fromString(data.getString("transferId")) }.getOrNull()?.takeIf { it.version() == 4 } ?: return
        if (connection?.id != peer.id) return
        if (type == MessageType.FILE_OFFER) {
            scope.launch(Dispatchers.IO) { incoming(peer, id, data) }
            return
        }
        val entry = entries[id]?.takeIf { it.owner == peer.fingerprint && !it.terminal() } ?: return
        val offer = entry.offer ?: return
        when (type) {
            MessageType.FILE_ACCEPT -> {
                val offset = data.optLong("resumeOffset", -1)
                if (entry.file != null && entry.row.stage == TransferStage.WAITING
                    && data.optString("transferPath") == "/transfer/$id" && TransferRules.validOffset(offset, offer.size)) {
                    start(peer, entry, offset) { upload(peer, entry, offer, offset) }
                }
            }
            MessageType.FILE_PROGRESS -> {
                val offset = data.optLong("bytesTransferred", -1)
                if (entry.file != null && offset >= entry.row.bytes && TransferRules.validOffset(offset, offer.size)) {
                    state(entry, TransferStage.ACTIVE, offset)
                }
            }
            MessageType.FILE_COMPLETE -> if (entry.file != null) {
                state(entry, TransferStage.COMPLETE, offer.size)
                scope.launch(Dispatchers.IO) { discard(entry) }
            }
            MessageType.FILE_CANCEL -> cancelEntry(entry, null)
            MessageType.FILE_REJECT -> cancelEntry(entry, data.optString("reason").takeIf { it in REASONS } ?: "INVALID")
            else -> Unit
        }
    }

    private suspend fun incoming(peer: TransferConnection, id: UUID, data: JSONObject) {
        val offer = runCatching {
            val size = data.getLong("sizeBytes")
            val hash = data.getString("sha256")
            require(size >= 0 && data.getLong("chunkSize") == TransferRules.CHUNK && hash.matches(Regex("[0-9a-f]{64}")))
            Offer(id, TransferRules.name(data.getString("fileName")), size, hash)
        }.getOrElse { reject(peer,id,"INVALID"); return }
        if (connection?.id != peer.id) return
        var entry = entries[id]
        if (entry != null) {
            if (entry.owner != peer.fingerprint || entry.offer != offer || entry.part == null) { reject(peer,id,"INVALID"); return }
            if (entry.committed) {
                peer.send(MessageType.FILE_ACCEPT, id(id).put("resumeOffset", offer.size))
                peer.send(MessageType.FILE_COMPLETE, id(id))
                return
            }
            if (entry.terminal() || entry.row.stage == TransferStage.ACTIVE) return
        }
        val stored = entry?.row?.bytes ?: 0
        if (!runCatching { TransferRules.fits(storage.free(), offer.size, stored) }.getOrDefault(false)) {
            reject(peer,id,"INSUFFICIENT_STORAGE"); return
        }
        if (entry == null) {
            if (entries.size >= LIMIT) { reject(peer,id,"BUSY"); return }
            val part = runCatching { storage.part(id) }.getOrElse { reject(peer,id,"IO_ERROR"); return }
            val fresh = Entry(peer.fingerprint,id,null,part,TransferRow(id,offer.name,offer.size,0,false,TransferStage.WAITING))
            fresh.offer = offer
            if (entries.putIfAbsent(id, fresh) != null) { part.remove(); return }
            entry = fresh
        }
        val chosen = entry
        if (!peer.send(MessageType.FILE_ACCEPT, id(id).put("resumeOffset", stored))) {
            state(chosen, TransferStage.PAUSED); return
        }
        start(peer, chosen, stored) { download(peer, chosen, offer, stored) }
    }

    private fun start(peer: TransferConnection, entry: Entry, offset: Long, work: suspend () -> Unit) {
        entry.started = SystemClock.elapsedRealtime()
        entry.base = offset
        state(entry, TransferStage.ACTIVE, offset)
        val old = entry.job
        entry.job = scope.launch(Dispatchers.IO) {
            old?.join()
            try {
                if (connection?.id != peer.id || entry.terminal()) return@launch
                work()
            } catch (error: Exception) {
                if (error is CancellationException) throw error
                if (!entry.terminal() && connection?.id == peer.id) {
                    if (error is TransportInterrupted) {
                        retry(peer, entry)
                        return@launch
                    }
                    val reason = if (error is IntegrityError) "INTEGRITY" else "IO_ERROR"
                    state(entry, TransferStage.FAILED, error = reason)
                    discard(entry)
                    reject(peer,entry.id,reason)
                }
            }
        }
    }

    private fun retry(peer: TransferConnection, entry: Entry) {
        state(entry, TransferStage.PAUSED)
        val offer = entry.offer ?: return
        if (++entry.retries > 3) return
        scope.launch(Dispatchers.IO) {
            delay(1_000L * entry.retries)
            if (connection?.id != peer.id || entry.row.stage != TransferStage.PAUSED) return@launch
            if (entry.file != null) {
                state(entry, TransferStage.WAITING)
                if (!peer.send(MessageType.FILE_OFFER, offer.json())) state(entry, TransferStage.PAUSED)
            } else {
                val offset = entry.row.bytes
                start(peer, entry, offset) { download(peer, entry, offer, offset) }
            }
        }
    }

    private suspend fun upload(peer: TransferConnection, entry: Entry, offer: Offer, resume: Long) {
        RandomAccessFile(checkNotNull(entry.file),"r").use { input ->
            var offset = resume
            while (offset < offer.size) {
                currentCoroutineContext().ensureActive()
                val count = checkNotNull(TransferRules.count(offset,offer.size))
                val chunk = ByteArray(count)
                input.seek(offset)
                input.readFully(chunk)
                val end = offset + count - 1
                val request = Request.Builder().put(chunk.toRequestBody()).header("Content-Range","bytes $offset-$end/${offer.size}")
                val next = execute(peer,entry,request) { response ->
                    check(response.code == 204)
                    checkNotNull(response.header("VaultLAN-Offset")?.toLongOrNull()).also {
                        check(it >= end + 1 && TransferRules.validOffset(it,offer.size))
                    }
                }
                offset = next
                if (!entry.terminal()) state(entry, TransferStage.ACTIVE, offset)
            }
        }
    }

    private suspend fun download(peer: TransferConnection, entry: Entry, offer: Offer, resume: Long) {
        val part = checkNotNull(entry.part)
        var offset = resume
        while (offset < offer.size) {
            currentCoroutineContext().ensureActive()
            val count = checkNotNull(TransferRules.count(offset, offer.size))
            val end = offset + count - 1
            var chunk: ByteArray? = null
            repeat(30) {
                if (chunk == null) {
                    val request = Request.Builder().header("Range","bytes=$offset-$end")
                    chunk = execute(peer,entry,request) { response ->
                        if (response.code == 403) return@execute null
                        check(response.code == 206 && response.header("Content-Range") == "bytes $offset-$end/${offer.size}")
                        val body = checkNotNull(response.body)
                        check(body.contentLength() == count.toLong())
                        val source = body.source()
                        source.readByteArray(count.toLong()).also { check(source.exhausted()) }
                    }
                    if (chunk == null) delay(100)
                }
            }
            currentCoroutineContext().ensureActive()
            part.write(offset,checkNotNull(chunk))
            offset += count
            state(entry,TransferStage.ACTIVE,offset)
            peer.send(MessageType.FILE_PROGRESS,id(entry.id).put("bytesTransferred",offset))
        }
        val digest = MessageDigest.getInstance("SHA-256")
        part.read().use { input -> stream(input,digest) { _,_ -> } }
        if (PairingCrypto.hex(digest.digest()) != offer.hash) throw IntegrityError()
        currentCoroutineContext().ensureActive()
        val published = part.publish(offer.name)
        entry.committed = true
        entry.row = entry.row.copy(
            name = published.displayName,
            publishedUri = published.uri,
            mimeType = published.mimeType,
        )
        state(entry, TransferStage.COMPLETE, offer.size)
        peer.send(MessageType.FILE_COMPLETE, id(entry.id))
        TransferNotifications.notifyReceived(context, published.displayName, published.uri, published.mimeType)
    }

    private inline fun <T> execute(peer: TransferConnection, entry: Entry, request: Request.Builder, block: (okhttp3.Response) -> T): T {
        val call = peer.http(entry.id,request)
        entry.call = call
        try {
            if (connection?.id != peer.id || entry.terminal()) throw CancellationException()
            return call.execute().use(block)
        } catch (error: IOException) {
            throw TransportInterrupted(error)
        } finally { if (entry.call === call) entry.call = null }
    }

    fun cancel(id: UUID) {
        val entry = entries[id] ?: return
        if (entry.terminal()) return
        connection?.takeIf { it.fingerprint == entry.owner }?.send(MessageType.FILE_CANCEL,id(id))
        cancelEntry(entry,null)
    }

    fun clearFinished() {
        var changed = false
        entries.values.filter { it.terminal() }.forEach { entry ->
            if (entries.remove(entry.id, entry)) {
                changed = true
            }
        }
        if (changed) publish()
    }

    private fun cancelEntry(entry: Entry, error: String?) {
        state(entry,if (error == null) TransferStage.CANCELLED else TransferStage.FAILED,error = error)
        entry.stopIo()
        scope.launch(Dispatchers.IO) { entry.job?.join(); discard(entry) }
    }

    private fun discard(entry: Entry) {
        runCatching { entry.file?.delete() }
        if (!entry.committed) runCatching { entry.part?.remove() }
    }

    private fun reject(peer: TransferConnection, id: UUID, reason: String) {
        peer.send(MessageType.FILE_REJECT,id(id).put("reason",reason))
    }

    private suspend inline fun stream(input: InputStream, digest: MessageDigest, block: (ByteArray,Int)->Unit) {
        val bytes = ByteArray(128 * 1024)
        while (true) {
            currentCoroutineContext().ensureActive()
            val count = input.read(bytes)
            if (count <= 0) return
            digest.update(bytes,0,count)
            block(bytes,count)
        }
    }

    private class IntegrityError : Exception()
    private class TransportInterrupted(cause: IOException) : Exception(cause)
    private companion object {
        const val LIMIT = 12
        const val KEEP = 600_000L
        val REASONS = setOf("INSUFFICIENT_STORAGE","INVALID","BUSY","IO_ERROR","INTEGRITY")
        fun id(value: UUID) = JSONObject().put("transferId",value.toString())
    }
}
