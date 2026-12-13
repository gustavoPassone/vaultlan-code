package com.vaultlan.app.network

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Base64
import android.util.LruCache
import androidx.core.app.NotificationCompat
import com.vaultlan.app.security.TwoFaPrivacyFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

class VaultLanNotificationListenerService : NotificationListenerService() {
    private data class CachedAction(
        val session: UUID,
        val packageName: String,
        val input: RemoteInput?,
        val intent: PendingIntent?,
    )

    private data class ExtractedMessage(
        val sender: String,
        val text: String,
        val ts: Long,
    )

    private val actions = LruCache<String, CachedAction>(64)
    private val preferences by lazy { ExchangePreferences(applicationContext) }
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onListenerConnected() {
        listener = this
    }

    override fun onListenerDisconnected() {
        if (listener === this) listener = null
        actions.evictAll()
        resetSession()
    }

    override fun onDestroy() {
        onListenerDisconnected()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification, rankingMap: RankingMap) {
        actions.remove(sbn.key)
        val session = ExchangePort.session ?: return
        val pkg = sbn.packageName
        if (pkg == packageName || pkg in SYSTEM_NOISE_PACKAGES || preferences.isMuted(pkg)) return
        if (sbn.key.length > 256) return

        val notification = sbn.notification
        if (notification.flags and Notification.FLAG_ONGOING_EVENT != 0) return
        if (notification.flags and Notification.FLAG_FOREGROUND_SERVICE != 0) return
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val extras = notification.extras
        val fallbackTitle = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val fallbackBody = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()

        val (title, body, messages) = extractConversation(notification, extras, fallbackTitle, fallbackBody, sbn.postTime)
        if (title.isBlank() && body.isBlank() && messages.isEmpty()) return

        val appName = runCatching {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        }.getOrDefault(pkg).take(128)

        // Intercept likely 2FA codes: never mirror raw SMS/alert text into general history;
        // send only structured code + sender metadata for manual one-click Copy on Desktop.
        val combinedBody = messages.lastOrNull()?.text?.ifBlank { body } ?: body
        val extractedCode = TwoFaPrivacyFilter.extractCode(title, combinedBody)
        if (extractedCode != null) {
            val senderName = title.ifBlank { appName }.take(128)
            val twoFaPayload = JSONObject()
                .put("code", extractedCode)
                .put("sender", senderName)
                .put("appName", appName)
                .put("appPackage", pkg)
                .put("expiresAt", System.currentTimeMillis() + TWO_FA_LIFETIME_MS)
            ExchangePort.send(MessageType.TWO_FA_DETECTED, twoFaPayload)
            return
        }

        val reply = notification.actions?.firstNotNullOfOrNull { action ->
            val input = action.remoteInputs?.firstOrNull { it.allowFreeFormInput }
            val intent = action.actionIntent
            if (input != null && intent != null) input to intent else null
        }

        val ranking = Ranking()
        val silent = rankingMap.getRanking(sbn.key, ranking) && ranking.importance <= NotificationManager.IMPORTANCE_LOW
        val latest = messages.lastOrNull() ?: ExtractedMessage(title, body, sbn.postTime)
        val messageId = deterministicMessageId(sbn.key, latest.sender, latest.text, latest.ts)

        val messagesJson = JSONArray()
        messages.takeLast(MAX_WIRE_MESSAGES).forEach { msg ->
            messagesJson.put(
                JSONObject()
                    .put("sender", msg.sender.take(128))
                    .put("text", msg.text.take(600))
                    .put("ts", msg.ts),
            )
        }

        val notifKey = sbn.key
        val cleanTitle = title.take(240)
        val cleanBody = body.take(950)
        val canReply = reply != null

        serviceScope.launch {
            if (ExchangePort.session != session) return@launch
            ensureIconSession(session)

            var includedIcon = false
            val iconBase64 = if (sentIconPackages.add(pkg)) {
                includedIcon = true
                extractAppIconBase64(pkg)
            } else {
                null
            }

            fun buildPayload(withIcon: Boolean): JSONObject = JSONObject()
                .put("notifId", notifKey)
                .put("messageId", messageId)
                .put("appPackage", pkg)
                .put("appName", appName)
                .put("title", cleanTitle)
                .put("body", cleanBody)
                .put("messages", messagesJson)
                .put("isSilent", silent)
                .put("canReply", canReply)
                .apply {
                    if (withIcon && iconBase64 != null) {
                        put("appIconBase64", iconBase64)
                        put("appIconMime", "image/webp")
                    }
                }

            var sent = ExchangePort.send(MessageType.NOTIFICATION_POST, buildPayload(withIcon = true))
            if (!sent && includedIcon && iconBase64 != null) {
                // Retry without icon if envelope exceeded 16 KiB wire cap; allow next message to send icon.
                sentIconPackages.remove(pkg)
                sent = ExchangePort.send(MessageType.NOTIFICATION_POST, buildPayload(withIcon = false))
            } else if (!sent && includedIcon) {
                sentIconPackages.remove(pkg)
            }

            if (sent && ExchangePort.session == session) {
                actions.put(notifKey, CachedAction(session, pkg, reply?.first, reply?.second))
            }
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        actions.remove(sbn.key)
    }

    private fun extractConversation(
        notification: Notification,
        extras: Bundle,
        fallbackTitle: String,
        fallbackBody: String,
        postTime: Long,
    ): Triple<String, String, List<ExtractedMessage>> {
        val style = runCatching {
            NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification)
        }.getOrNull()

        if (style != null && style.messages.isNotEmpty()) {
            val extracted = style.messages.mapNotNull { msg ->
                val text = msg.text?.toString()?.trim().orEmpty()
                if (text.isBlank()) return@mapNotNull null
                val sender = msg.person?.name?.toString()?.trim()?.takeIf { it.isNotBlank() }
                    ?: fallbackTitle
                val ts = msg.timestamp.takeIf { it > 0L } ?: postTime
                ExtractedMessage(sender = sender, text = text, ts = ts)
            }
            if (extracted.isNotEmpty()) {
                val convTitle = style.conversationTitle?.toString()?.trim()?.takeIf { it.isNotBlank() }
                    ?: fallbackTitle.ifBlank { extracted.last().sender }
                return Triple(convTitle, extracted.last().text, extracted)
            }
        }

        val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.trim()?.takeIf { line -> line.isNotBlank() } }
            .orEmpty()
        if (lines.isNotEmpty()) {
            val extracted = lines.takeLast(MAX_WIRE_MESSAGES).map { line ->
                ExtractedMessage(sender = fallbackTitle, text = line, ts = postTime)
            }
            return Triple(fallbackTitle, extracted.last().text, extracted)
        }

        val single = if (fallbackBody.isNotBlank()) {
            listOf(ExtractedMessage(sender = fallbackTitle, text = fallbackBody, ts = postTime))
        } else {
            emptyList()
        }
        return Triple(fallbackTitle, fallbackBody, single)
    }

    private fun extractAppIconBase64(appPackage: String): String? = runCatching {
        val drawable = packageManager.getApplicationIcon(appPackage)
        val bitmap = Bitmap.createBitmap(ICON_SIZE_PX, ICON_SIZE_PX, Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(bitmap)
            drawable.setBounds(0, 0, ICON_SIZE_PX, ICON_SIZE_PX)
            drawable.draw(canvas)

            val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }

            for (quality in intArrayOf(76, 56)) {
                val out = ByteArrayOutputStream()
                if (bitmap.compress(format, quality, out)) {
                    val bytes = out.toByteArray()
                    if (bytes.isNotEmpty() && bytes.size <= MAX_ICON_BYTES) {
                        return@runCatching Base64.encodeToString(bytes, Base64.NO_WRAP)
                    }
                }
            }
            null
        } finally {
            bitmap.recycle()
        }
    }.getOrNull()

    private fun deterministicMessageId(
        notifKey: String,
        sender: String,
        text: String,
        ts: Long,
    ): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$notifKey\n$sender\n$text\n$ts".toByteArray(Charsets.UTF_8))
        return digest.take(12).joinToString("") { "%02x".format(it) }
    }

    private fun perform(session: UUID, payload: JSONObject) {
        val action = payload.optString("action")
        when (action) {
            "MUTE_APP", "UNMUTE_APP" -> {
                val pkg = payload.optString("appPackage").trim()
                if (pkg.isNotEmpty() && pkg.length <= 255) {
                    preferences.setMuted(pkg, action == "MUTE_APP")
                }
                return
            }
        }
        val key = payload.optString("notifId")
        val entry = actions.get(key) ?: return
        if (entry.session != session || preferences.isMuted(entry.packageName)) return
        when (action) {
            "DISMISS" -> runCatching { cancelNotification(key) }.onSuccess { actions.remove(key) }
            "REPLY" -> {
                val input = entry.input ?: return
                val pending = entry.intent ?: return
                val reply = payload.optString("replyText")
                if (reply.isBlank() || reply.toByteArray(Charsets.UTF_8).size > 1024) return
                runCatching {
                    val fill = Intent()
                    RemoteInput.addResultsToIntent(arrayOf(input), fill, Bundle().apply {
                        putCharSequence(input.resultKey, reply)
                    })
                    pending.send(this, 0, fill)
                }.onSuccess { actions.remove(key) }
            }
        }
    }

    companion object {
        private const val ICON_SIZE_PX = 48
        private const val MAX_ICON_BYTES = 5_500
        private const val MAX_WIRE_MESSAGES = 12
        private const val TWO_FA_LIFETIME_MS = 90_000L
        private val SYSTEM_NOISE_PACKAGES = setOf("android", "com.android.systemui")

        @Volatile
        private var listener: VaultLanNotificationListenerService? = null

        @Volatile
        private var iconCacheSession: UUID? = null
        private val sentIconPackages = ConcurrentHashMap.newKeySet<String>()

        @Synchronized
        private fun ensureIconSession(session: UUID) {
            if (iconCacheSession != session) {
                iconCacheSession = session
                sentIconPackages.clear()
            }
        }

        @Synchronized
        internal fun resetSession() {
            iconCacheSession = null
            sentIconPackages.clear()
        }

        internal fun act(session: UUID, payload: JSONObject) {
            listener?.perform(session, payload)
        }
    }
}
