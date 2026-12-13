package com.vaultlan.app.network

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import com.vaultlan.app.security.PairingCrypto
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID

internal enum class TextTransfer { SENT, UNAVAILABLE, SENSITIVE, INVALID, NO_CONNECTION }

internal data class ClipboardHistoryEntry(
    val id: String,
    val text: String,
    val fromPc: Boolean,
    val timestamp: Long,
)

internal object AndroidClipboard {
    private const val MAX_TEXT = 2048
    private const val MAX_HISTORY = 10
    private const val LEGACY_SENSITIVE = "android.content.extra.IS_SENSITIVE"
    private val BARE_TWO_FA = Regex("^\\d{4,8}$")

    private var lastReceivedHash: String? = null
    private val historyFlow = MutableStateFlow<List<ClipboardHistoryEntry>>(emptyList())
    val history: StateFlow<List<ClipboardHistoryEntry>> = historyFlow.asStateFlow()

    private fun hash(text: String) =
        PairingCrypto.hex(MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8)))

    private fun valid(text: String) = text.isNotEmpty() && !text.contains('\u0000') &&
        text.toByteArray(Charsets.UTF_8).size <= MAX_TEXT

    private fun sensitive(description: ClipDescription?): Boolean {
        val key = if (Build.VERSION.SDK_INT >= 33) ClipDescription.EXTRA_IS_SENSITIVE else LEGACY_SENSITIVE
        return description?.extras?.getBoolean(key, false) == true
    }

    /** RAM-only session history (max 10 items). Never persists to disk and excludes bare 2FA codes. */
    private fun record(text: String, fromPc: Boolean) {
        val trimmed = text.trim()
        if (trimmed.isEmpty() || BARE_TWO_FA.matches(trimmed)) return
        synchronized(historyFlow) {
            val filtered = historyFlow.value.filterNot { it.text == text }
            val next = listOf(
                ClipboardHistoryEntry(
                    id = UUID.randomUUID().toString(),
                    text = text,
                    fromPc = fromPc,
                    timestamp = System.currentTimeMillis(),
                ),
            ) + filtered
            historyFlow.value = next.take(MAX_HISTORY)
        }
    }

    fun copyFromHistory(context: Context, entry: ClipboardHistoryEntry): Boolean {
        return runCatching {
            val clipboard = checkNotNull(context.getSystemService(ClipboardManager::class.java))
            val clip = ClipData.newPlainText(context.getString(com.vaultlan.app.R.string.app_name), entry.text)
            clipboard.setPrimaryClip(clip)
            true
        }.getOrDefault(false)
    }

    fun clearHistory() {
        synchronized(historyFlow) {
            historyFlow.value = emptyList()
        }
    }

    fun sendCopied(context: Context, automatic: Boolean = false): TextTransfer {
        if (ExchangePort.session == null) return TextTransfer.NO_CONNECTION
        return try {
            val clipboard = context.getSystemService(ClipboardManager::class.java) ?: return TextTransfer.UNAVAILABLE
            if (sensitive(clipboard.primaryClipDescription)) return TextTransfer.SENSITIVE
            val clip = clipboard.primaryClip ?: return TextTransfer.UNAVAILABLE
            if (sensitive(clip.description)) return TextTransfer.SENSITIVE
            if (clip.itemCount != 1 || !clip.description.hasMimeType(ClipDescription.MIMETYPE_TEXT_PLAIN)) {
                return TextTransfer.UNAVAILABLE
            }
            val text = clip.getItemAt(0).text?.toString() ?: return TextTransfer.UNAVAILABLE
            sendText(text, automatic)
        } catch (_: RuntimeException) {
            TextTransfer.UNAVAILABLE
        }
    }

    fun sendText(text: String, automatic: Boolean = false): TextTransfer {
        if (!valid(text)) return TextTransfer.INVALID
        val hash = hash(text)
        if (automatic && lastReceivedHash == hash) return TextTransfer.UNAVAILABLE
        val data = JSONObject().put("mimeType", "text/plain").put("content", text).put("sha256", hash)
        return if (ExchangePort.send(MessageType.CLIPBOARD_SYNC, data)) {
            record(text, fromPc = false)
            TextTransfer.SENT
        } else {
            TextTransfer.NO_CONNECTION
        }
    }

    fun receive(context: Context, data: JSONObject) {
        val text = data.opt("content") as? String ?: return
        if (data.optString("mimeType") != "text/plain" || !valid(text)) return
        val hash = hash(text)
        if (hash != data.optString("sha256") || hash == lastReceivedHash) return
        val old = lastReceivedHash
        lastReceivedHash = hash
        try {
            val clipboard = checkNotNull(context.getSystemService(ClipboardManager::class.java))
            val clip = ClipData.newPlainText(context.getString(com.vaultlan.app.R.string.app_name), text)
            clip.description.extras = PersistableBundle().apply { putBoolean(LEGACY_SENSITIVE, true) }
            clipboard.setPrimaryClip(clip)
            record(text, fromPc = true)
        } catch (_: RuntimeException) {
            lastReceivedHash = old
        }
    }
}
