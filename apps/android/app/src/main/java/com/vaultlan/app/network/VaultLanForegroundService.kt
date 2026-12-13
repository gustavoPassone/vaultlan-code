package com.vaultlan.app.network

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Binder
import android.os.Build
import androidx.core.app.NotificationCompat
import com.vaultlan.app.MainActivity
import com.vaultlan.app.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import java.util.UUID

class VaultLanForegroundService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var engine: LanEngine
    private val binder = LocalBinder()

    inner class LocalBinder : Binder() {
        val state get() = engine.view
        internal val transfers get() = engine.transfers.view
        internal fun cancelTransfer(id: UUID) = engine.transfers.cancel(id)
        internal fun clearFinishedTransfers() = engine.transfers.clearFinished()
        internal fun stopAlarm() = engine.stopAlarm()
        internal fun clearPendingScanRequest() = engine.clearPendingScanRequest()
        internal fun clearPendingBarcodeRequest() = engine.clearPendingBarcodeRequest()
        fun scan(text: String) = engine.scan(text)
        fun manual(ip: String, port: String, pin: String) = engine.manual(ip, port, pin)
        fun confirm(id: UUID, accept: Boolean) = engine.confirm(id, accept)
        fun approve(request: NetworkApproval, accept: Boolean) = engine.approve(request, accept)
        fun select(id: UUID) = engine.select(id)
        fun revoke(id: UUID) = engine.revoke(id)
        fun disconnect() = engine.disconnect()
    }

    override fun onCreate() {
        super.onCreate()
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.lan_notification_channel), NotificationManager.IMPORTANCE_LOW))
        val initial = notification(getString(R.string.lan_starting))
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION, initial, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
        } else {
            startForeground(NOTIFICATION, initial)
        }
        engine = LanEngine(applicationContext, scope)
        ExchangePort.attach(engine)
        scope.launch {
            engine.view.map { view ->
                if (view.ringing) getString(R.string.phase3_ring_title) to true else when (view.phase) {
                    LanPhase.CONNECTED -> getString(R.string.lan_connected_to, view.name.orEmpty())
                    LanPhase.AWAITING_NETWORK_TRUST -> getString(R.string.lan_network_waiting)
                    LanPhase.OFFLINE -> getString(R.string.lan_offline)
                    LanPhase.ERROR -> getString(R.string.lan_issue_unavailable)
                    else -> getString(R.string.lan_searching)
                } to false
            }.distinctUntilChanged().collect { (message, ringing) ->
                runCatching { manager.notify(NOTIFICATION, notification(message, ringing)) }
            }
        }
    }

    override fun onBind(intent: Intent?): Binder = binder

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP_ALARM && ::engine.isInitialized) engine.stopAlarm()
        return START_STICKY
    }

    override fun onDestroy() {
        if (::engine.isInitialized) {
            ExchangePort.detach(engine)
            engine.stop()
        }
        scope.cancel()
        super.onDestroy()
    }

    private fun notification(message: String, ringing: Boolean = false): Notification {
        val launch = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_link)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(message)
            .setContentIntent(launch)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .apply {
                if (ringing) {
                    val intent = Intent(this@VaultLanForegroundService, VaultLanForegroundService::class.java).setAction(STOP_ALARM)
                    val stop = PendingIntent.getService(this@VaultLanForegroundService, 1, intent, PendingIntent.FLAG_IMMUTABLE)
                    addAction(R.drawable.ic_link, getString(R.string.phase3_ring_stop), stop)
                }
            }
            .build()
    }

    private companion object {
        const val CHANNEL = "vaultlan-connection"
        const val NOTIFICATION = 1101
        const val STOP_ALARM = "com.vaultlan.app.stop_alarm"
    }
}
