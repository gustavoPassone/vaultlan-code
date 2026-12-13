package com.vaultlan.app.transfer

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.vaultlan.app.MainActivity
import com.vaultlan.app.R
import java.util.concurrent.atomic.AtomicInteger

internal object TransferNotifications {
    private const val CHANNEL_ID = "vaultlan_transfers"
    private val nextId = AtomicInteger(2100)

    fun notifyReceived(context: Context, fileName: String, uri: Uri?, mimeType: String?) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.transfer_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT,
        )
        runCatching { manager.createNotificationChannel(channel) }

        val openIntent = buildOpenIntent(context, uri, mimeType)
        val notificationId = nextId.incrementAndGet()
        val pending = PendingIntent.getActivity(
            context,
            notificationId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_phase4_file)
            .setContentTitle(context.getString(R.string.transfer_received_title))
            .setContentText(context.getString(R.string.transfer_received_body, fileName))
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .bigText(context.getString(R.string.transfer_received_body, fileName)),
            )
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .build()

        runCatching { manager.notify(notificationId, notification) }
    }

    fun openFile(context: Context, uri: Uri?, mimeType: String?): Boolean {
        if (uri == null) return false
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, mimeType ?: "*/*")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { context.startActivity(intent) }.isSuccess
    }

    private fun buildOpenIntent(context: Context, uri: Uri?, mimeType: String?): Intent {
        if (uri != null) {
            val viewIntent = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, mimeType ?: "*/*")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            if (viewIntent.resolveActivity(context.packageManager) != null) {
                return viewIntent
            }
        }
        return Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
}
