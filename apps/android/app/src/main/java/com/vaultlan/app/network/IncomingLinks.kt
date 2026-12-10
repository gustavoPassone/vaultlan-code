package com.vaultlan.app.network

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.vaultlan.app.R
import org.json.JSONObject
import java.net.URI

internal object WebLinks {
    private val inText = Regex("""https?://[^\s<>"“”]+""", RegexOption.IGNORE_CASE)

    fun parse(value: String): String? {
        if (value.length !in 1..2048 || value.any { it.isWhitespace() || it.isISOControl() || it == '\\' }) return null
        val uri = runCatching { URI(value) }.getOrNull() ?: return null
        if (!("http".equals(uri.scheme, true) || "https".equals(uri.scheme, true))) return null
        if (uri.host.isNullOrEmpty() || uri.rawUserInfo != null || uri.port !in -1..65535) return null
        return uri.toASCIIString().takeIf { it.length <= 2048 }
    }

    fun find(text: String) = inText.findAll(text).firstNotNullOfOrNull {
        parse(it.value.trimEnd('.', ',', ';', ')', ']', '}')) ?: parse(it.value)
    }

    fun send(url: String): Boolean {
        val safe = parse(url) ?: return false
        return ExchangePort.send(MessageType.OPEN_URL, JSONObject().put("url", safe))
    }
}

internal object IncomingLinks {
    var foreground = false
    private const val CHANNEL = "vaultlan-links"
    private const val NOTIFICATION = 1102

    fun deliver(context: Context, value: String) {
        val url = WebLinks.parse(value)
        if (url == null) {
            Log.w("VaultLAN", "invalid_incoming_url")
            return
        }
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (foreground && runCatching { context.startActivity(open) }.isSuccess) return
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
        runCatching {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, context.getString(R.string.exchange_links_channel), NotificationManager.IMPORTANCE_DEFAULT),
            )
            val launch = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val notification = NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_link)
                .setContentTitle(context.getString(R.string.exchange_open_link))
                .setContentText(Uri.parse(url).host)
                .setContentIntent(launch)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setTimeoutAfter(90_000)
                .setAutoCancel(true)
                .build()
            manager.notify(NOTIFICATION, notification)
        }
    }
}
