package com.vaultlan.app.network

import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.util.UUID

internal object ExchangePort {
    val features = setOf("notifications", "clipboard", "links")
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var engine: LanEngine? = null
    val session get() = engine?.session

    fun attach(owner: LanEngine) { engine = owner }
    fun detach(owner: LanEngine) { if (engine === owner) engine = null }
    fun send(type: MessageType, payload: JSONObject): Boolean = engine?.offer(type, payload) == true

    fun deliver(session: UUID, action: (UUID) -> Unit) {
        main.post { if (this.session == session) action(session) }
    }
}
