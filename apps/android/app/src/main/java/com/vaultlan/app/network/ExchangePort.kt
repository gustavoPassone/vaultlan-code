package com.vaultlan.app.network

import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.util.UUID

internal object ExchangePort {
    val features = setOf("notifications", "clipboard", "links", "transfer", "input", "media", "ring")
    val fileTypes = setOf(MessageType.FILE_OFFER, MessageType.FILE_ACCEPT, MessageType.FILE_REJECT,
        MessageType.FILE_PROGRESS, MessageType.FILE_COMPLETE, MessageType.FILE_CANCEL)
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var engine: LanEngine? = null
    val session get() = engine?.session

    fun attach(owner: LanEngine) { engine = owner }
    fun detach(owner: LanEngine) { if (engine === owner) engine = null }
    fun send(type: MessageType, payload: JSONObject): Boolean = engine?.offer(type, payload) == true
    fun sendFiles(uris: List<android.net.Uri>, finished: () -> Unit = {}): Boolean = engine?.transfers?.enqueue(uris, finished) == true
    fun sendScanFile(file: java.io.File, displayName: String, purpose: String, onQueued: (Boolean) -> Unit = {}): Boolean =
        engine?.transfers?.enqueueScanFile(file, displayName, purpose, onQueued) == true

    fun deliver(session: UUID, action: (UUID) -> Unit) {
        main.post { if (this.session == session) action(session) }
    }
}
