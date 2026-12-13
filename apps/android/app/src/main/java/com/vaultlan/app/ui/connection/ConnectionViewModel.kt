package com.vaultlan.app.ui.connection

import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.IBinder
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vaultlan.app.network.LanIssue
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.network.LanView
import com.vaultlan.app.network.NetworkApproval
import com.vaultlan.app.network.VaultLanForegroundService
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.UUID

class ConnectionViewModel(private val app: Application) : AndroidViewModel(app) {
    private val current = MutableStateFlow(LanView())
    val state = current.asStateFlow()
    private val transferRows = MutableStateFlow<List<com.vaultlan.app.transfer.TransferRow>>(emptyList())
    internal val transfers = transferRows.asStateFlow()
    private var service: VaultLanForegroundService.LocalBinder? = null
    private var subscription: Job? = null
    private var bound = false
    private var request: NetworkApproval? = null

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder) {
            val remote = binder as VaultLanForegroundService.LocalBinder
            service = remote
            subscription?.cancel()
            subscription = viewModelScope.launch {
                launch { remote.state.collect { current.value = it } }
                remote.transfers.collect { transferRows.value = it }
            }
        }

        override fun onServiceDisconnected(name: ComponentName) {
            subscription?.cancel()
            service = null
            current.value = LanView(LanPhase.ERROR, LanIssue.UNAVAILABLE)
        }
    }

    init { start() }

    fun start() {
        if (bound) return
        try {
            val intent = Intent(app, VaultLanForegroundService::class.java)
            ContextCompat.startForegroundService(app, intent)
            bound = app.bindService(intent, connection, Context.BIND_AUTO_CREATE)
            if (!bound) unavailable()
        } catch (_: RuntimeException) {
            unavailable()
        }
    }

    private fun unavailable() { current.value = LanView(LanPhase.ERROR, LanIssue.UNAVAILABLE) }

    fun scan(text: String) { service?.scan(text) }
    fun manual(ip: String, port: String, pin: String) { service?.manual(ip, port, pin) }
    fun confirm(id: UUID, accept: Boolean) { service?.confirm(id, accept) }
    fun select(id: UUID) { service?.select(id) }
    fun revoke(id: UUID) { service?.revoke(id) }
    fun disconnect() { service?.disconnect() }
    internal fun cancelTransfer(id: UUID) { service?.cancelTransfer(id) }
    internal fun clearFinishedTransfers() { service?.clearFinishedTransfers() }
    internal fun stopAlarm() { service?.stopAlarm() }
    internal fun clearPendingScanRequest() { service?.clearPendingScanRequest() }
    internal fun clearPendingBarcodeRequest() { service?.clearPendingBarcodeRequest() }
    fun setApproval(approval: NetworkApproval) { request = approval }
    fun cancelApproval() { request = null }
    fun authResult(accepted: Boolean) {
        val approval = request ?: return
        request = null
        if (accepted) service?.approve(approval, true)
    }
    fun declineNetwork(approval: NetworkApproval) { service?.approve(approval, false) }

    override fun onCleared() {
        if (bound) app.unbindService(connection)
        super.onCleared()
    }
}
