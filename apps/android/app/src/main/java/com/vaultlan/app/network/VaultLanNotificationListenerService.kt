package com.vaultlan.app.network

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.graphics.drawable.Icon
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
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.roundToInt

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

    private data class ConversationExtraction(
        val title: String,
        val body: String,
        val messages: List<ExtractedMessage>,
        val hasMessagingStyle: Boolean,
    )

    private val actions = LruCache<String, CachedAction>(64)
    private val appIconFingerprints = LruCache<String, String>(64)
    private val preferences by lazy { ExchangePreferences(applicationContext) }
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onListenerConnected() {
        listener = this
    }

    override fun onListenerDisconnected() {
        if (listener === this) listener = null
        actions.evictAll()
        appIconFingerprints.evictAll()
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

        val reply = notification.actions?.firstNotNullOfOrNull { action ->
            val input = action.remoteInputs?.firstOrNull { it.allowFreeFormInput }
            val intent = action.actionIntent
            if (input != null && intent != null) input to intent else null
        }
        val canReply = reply != null

        val extraction = extractConversation(
            notification = notification,
            extras = extras,
            appPackage = pkg,
            canReply = canReply,
            fallbackTitle = fallbackTitle,
            fallbackBody = fallbackBody,
            postTime = sbn.postTime,
        )
        val title = extraction.title
        val body = extraction.body
        val messages = extraction.messages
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

        val isMessaging = NotificationClassifier.isMessagingNotification(
            appPackage = pkg,
            hasMessagingStyle = extraction.hasMessagingStyle,
            canReply = canReply,
            category = notification.category,
        )

        val ranking = Ranking()
        val silent = rankingMap.getRanking(sbn.key, ranking) && ranking.importance <= NotificationManager.IMPORTANCE_LOW
        val latest = messages.lastOrNull() ?: ExtractedMessage(title, body, sbn.postTime)
        val messageId = deterministicMessageId(sbn.key, latest.sender, latest.text, latest.ts)

        val messagesJson = JSONArray()
        messages.takeLast(MAX_WIRE_MESSAGES).forEach { msg ->
            messagesJson.put(
                JSONObject()
                    .put("sender", msg.sender.take(128))
                    .put("text", msg.text.take(800))
                    .put("ts", msg.ts),
            )
        }

        val notifKey = sbn.key
        val cleanTitle = title.take(240)
        val cleanBody = body.take(1200)
        val conversationKey = NotificationClassifier.buildConversationKey(
            notifKey = notifKey,
            title = cleanTitle,
            body = cleanBody,
            isMessaging = isMessaging,
        )

        val pictureBitmap = extractPictureBitmap(extras)
        val pictureIcon = extractPictureIcon(extras)
        val largeIcon = notification.getLargeIcon()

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

            val thumbnailBase64 = extractThumbnailBase64(
                appPackage = pkg,
                pictureBitmap = pictureBitmap,
                pictureIcon = pictureIcon,
                largeIcon = largeIcon,
            )

            fun buildPayload(withIcon: Boolean, withThumbnail: Boolean): JSONObject = JSONObject()
                .put("notifId", notifKey)
                .put("messageId", messageId)
                .put("conversationKey", conversationKey)
                .put("isMessaging", isMessaging)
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
                    if (withThumbnail && thumbnailBase64 != null) {
                        put("thumbnailBase64", thumbnailBase64)
                        put("thumbnailMime", "image/webp")
                    }
                }

            var sent = ExchangePort.send(
                MessageType.NOTIFICATION_POST,
                buildPayload(withIcon = true, withThumbnail = true),
            )
            if (!sent && thumbnailBase64 != null) {
                sent = ExchangePort.send(
                    MessageType.NOTIFICATION_POST,
                    buildPayload(withIcon = true, withThumbnail = false),
                )
            }
            if (!sent && includedIcon && iconBase64 != null) {
                sentIconPackages.remove(pkg)
                sent = ExchangePort.send(
                    MessageType.NOTIFICATION_POST,
                    buildPayload(withIcon = false, withThumbnail = false),
                )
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
        appPackage: String,
        canReply: Boolean,
        fallbackTitle: String,
        fallbackBody: String,
        postTime: Long,
    ): ConversationExtraction {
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
                return ConversationExtraction(
                    title = convTitle,
                    body = extracted.last().text,
                    messages = extracted,
                    hasMessagingStyle = true,
                )
            }
        }

        val likelyMessaging = NotificationClassifier.isMessagingNotification(
            appPackage = appPackage,
            hasMessagingStyle = false,
            canReply = canReply,
            category = notification.category,
        )

        val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.trim()?.takeIf { line -> line.isNotBlank() } }
            .orEmpty()
        if (lines.isNotEmpty()) {
            val extracted = lines.takeLast(MAX_WIRE_MESSAGES).map { line ->
                val (sender, text) = NotificationClassifier.splitInboxLine(line, fallbackTitle, likelyMessaging)
                ExtractedMessage(sender = sender, text = text, ts = postTime)
            }
            return ConversationExtraction(
                title = fallbackTitle,
                body = extracted.last().text,
                messages = extracted,
                hasMessagingStyle = false,
            )
        }

        val single = if (fallbackBody.isNotBlank()) {
            listOf(ExtractedMessage(sender = fallbackTitle, text = fallbackBody, ts = postTime))
        } else {
            emptyList()
        }
        return ConversationExtraction(
            title = fallbackTitle,
            body = fallbackBody,
            messages = single,
            hasMessagingStyle = false,
        )
    }

    private fun extractPictureBitmap(extras: Bundle): Bitmap? = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            extras.getParcelable(Notification.EXTRA_PICTURE, Bitmap::class.java)
        } else {
            @Suppress("DEPRECATION")
            extras.getParcelable(Notification.EXTRA_PICTURE) as? Bitmap
        }
    }.getOrNull()

    private fun extractPictureIcon(extras: Bundle): Icon? = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            extras.getParcelable(Notification.EXTRA_PICTURE_ICON, Icon::class.java)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            @Suppress("DEPRECATION")
            extras.getParcelable(Notification.EXTRA_PICTURE_ICON) as? Icon
        } else {
            null
        }
    }.getOrNull()

    private fun extractThumbnailBase64(
        appPackage: String,
        pictureBitmap: Bitmap?,
        pictureIcon: Icon?,
        largeIcon: Icon?,
    ): String? = runCatching {
        val candidate: Pair<Bitmap, Boolean>? = when {
            pictureBitmap != null && !pictureBitmap.isRecycled && pictureBitmap.width > 0 && pictureBitmap.height > 0 -> {
                scaleProportionally(pictureBitmap, MAX_THUMBNAIL_PX)
            }
            pictureIcon != null -> {
                pictureIcon.loadDrawable(applicationContext)?.let { drawableToScaledBitmap(it, MAX_THUMBNAIL_PX) }
            }
            largeIcon != null -> {
                largeIcon.loadDrawable(applicationContext)?.let { drawableToScaledBitmap(it, MAX_THUMBNAIL_PX) }
            }
            else -> null
        }

        val (bitmap, ownsBitmap) = candidate ?: return@runCatching null
        try {
            if (bitmap.isRecycled || bitmap.width <= 0 || bitmap.height <= 0) return@runCatching null
            // Skip thumbnails that are visually identical to the app's own launcher icon.
            val appFp = getAppIconFingerprint(appPackage)
            if (appFp != null && bitmapFingerprint(bitmap) == appFp) {
                return@runCatching null
            }
            compressWebpBase64(bitmap, intArrayOf(70, 55), MAX_THUMBNAIL_BYTES)
        } finally {
            if (ownsBitmap && !bitmap.isRecycled) {
                bitmap.recycle()
            }
        }
    }.getOrNull()

    private fun scaleProportionally(source: Bitmap, maxEdge: Int): Pair<Bitmap, Boolean> {
        val w = source.width
        val h = source.height
        val longest = max(w, h)
        if (longest <= maxEdge) {
            return source to false
        }
        val ratio = maxEdge.toFloat() / longest.toFloat()
        val targetW = max(1, (w * ratio).roundToInt())
        val targetH = max(1, (h * ratio).roundToInt())
        return Bitmap.createScaledBitmap(source, targetW, targetH, true) to true
    }

    private fun drawableToScaledBitmap(drawable: Drawable, maxEdge: Int): Pair<Bitmap, Boolean>? {
        val intrinsicW = drawable.intrinsicWidth
        val intrinsicH = drawable.intrinsicHeight
        val (targetW, targetH) = if (intrinsicW > 0 && intrinsicH > 0) {
            val longest = max(intrinsicW, intrinsicH)
            if (longest <= maxEdge) {
                intrinsicW to intrinsicH
            } else {
                val ratio = maxEdge.toFloat() / longest.toFloat()
                max(1, (intrinsicW * ratio).roundToInt()) to max(1, (intrinsicH * ratio).roundToInt())
            }
        } else {
            96 to 96
        }
        val bitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        drawable.setBounds(0, 0, targetW, targetH)
        drawable.draw(canvas)
        return bitmap to true
    }

    private fun getAppIconFingerprint(appPackage: String): String? {
        appIconFingerprints.get(appPackage)?.let { return it }
        return runCatching {
            val drawable = packageManager.getApplicationIcon(appPackage)
            val bitmap = Bitmap.createBitmap(FINGERPRINT_SIZE_PX, FINGERPRINT_SIZE_PX, Bitmap.Config.ARGB_8888)
            try {
                val canvas = Canvas(bitmap)
                drawable.setBounds(0, 0, FINGERPRINT_SIZE_PX, FINGERPRINT_SIZE_PX)
                drawable.draw(canvas)
                val fp = rawBitmapDigest(bitmap)
                appIconFingerprints.put(appPackage, fp)
                fp
            } finally {
                bitmap.recycle()
            }
        }.getOrNull()
    }

    private fun bitmapFingerprint(bitmap: Bitmap): String {
        val small = Bitmap.createScaledBitmap(bitmap, FINGERPRINT_SIZE_PX, FINGERPRINT_SIZE_PX, true)
        return try {
            rawBitmapDigest(small)
        } finally {
            if (small !== bitmap) {
                small.recycle()
            }
        }
    }

    private fun rawBitmapDigest(bitmap: Bitmap): String {
        val pixels = IntArray(bitmap.width * bitmap.height)
        bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
        val buffer = ByteBuffer.allocate(pixels.size * 4)
        for (px in pixels) {
            // Quantize slightly (top 4 bits per channel) so minor scaling differences still match.
            buffer.putInt(px and 0xF0F0F0F0.toInt())
        }
        val digest = MessageDigest.getInstance("SHA-256").digest(buffer.array())
        return digest.take(12).joinToString("") { "%02x".format(it) }
    }

    private fun extractAppIconBase64(appPackage: String): String? = runCatching {
        val drawable = packageManager.getApplicationIcon(appPackage)
        val bitmap = Bitmap.createBitmap(ICON_SIZE_PX, ICON_SIZE_PX, Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(bitmap)
            drawable.setBounds(0, 0, ICON_SIZE_PX, ICON_SIZE_PX)
            drawable.draw(canvas)
            appIconFingerprints.put(appPackage, bitmapFingerprint(bitmap))
            compressWebpBase64(bitmap, intArrayOf(76, 56), MAX_ICON_BYTES)
        } finally {
            bitmap.recycle()
        }
    }.getOrNull()

    private fun compressWebpBase64(bitmap: Bitmap, qualities: IntArray, maxBytes: Int): String? {
        val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            @Suppress("DEPRECATION")
            Bitmap.CompressFormat.WEBP
        }
        for (quality in qualities) {
            val out = ByteArrayOutputStream()
            if (bitmap.compress(format, quality, out)) {
                val bytes = out.toByteArray()
                if (bytes.isNotEmpty() && bytes.size <= maxBytes) {
                    return Base64.encodeToString(bytes, Base64.NO_WRAP)
                }
            }
        }
        return null
    }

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
        private const val MAX_THUMBNAIL_PX = 160
        private const val MAX_THUMBNAIL_BYTES = 18_432
        private const val FINGERPRINT_SIZE_PX = 16
        private const val MAX_WIRE_MESSAGES = 20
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
