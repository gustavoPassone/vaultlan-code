package com.vaultlan.app.network

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address
import java.util.UUID
import java.util.concurrent.Executor
import kotlin.coroutines.resume

internal data class DiscoveredComputer(val id: UUID, val fingerprintPrefix: String, val ip: Inet4Address, val port: Int)

internal class Discovery(context: Context, private val scope: CoroutineScope) {
    private val manager = context.getSystemService(NsdManager::class.java)
    private val wifi = context.applicationContext.getSystemService(WifiManager::class.java)
    private var listener: NsdManager.DiscoveryListener? = null
    private var scan: Job? = null
    private var multicast: WifiManager.MulticastLock? = null
    val running: Boolean get() = scan?.isActive == true

    fun start(local: LocalNetwork, onFound: (DiscoveredComputer) -> Unit, onLost: (UUID) -> Unit): Boolean {
        stop()
        val resolutions = Channel<NsdServiceInfo>(16)
        val discovered = java.util.concurrent.ConcurrentHashMap<String, UUID>()
        val callback = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(type: String) = Unit
            override fun onDiscoveryStopped(type: String) { resolutions.close() }
            override fun onStartDiscoveryFailed(type: String, error: Int) { resolutions.close() }
            override fun onStopDiscoveryFailed(type: String, error: Int) { resolutions.close() }
            override fun onServiceFound(service: NsdServiceInfo) { resolutions.trySend(service) }
            override fun onServiceLost(service: NsdServiceInfo) {
                discovered.remove(service.serviceName)?.let(onLost)
            }
        }
        try {
            multicast = wifi.createMulticastLock("VaultLAN:discovery").apply {
                setReferenceCounted(false)
                acquire()
            }
            if (Build.VERSION.SDK_INT >= 33) {
                manager.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, local.network, Executor { it.run() }, callback)
            } else {
                manager.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, callback)
            }
            listener = callback
            scan = scope.launch {
                for (service in resolutions) {
                    val found = withTimeoutOrNull(5_000) { resolve(service) }?.let { parse(it, local) } ?: continue
                    discovered[service.serviceName] = found.id
                    onFound(found)
                }
            }
            return true
        } catch (_: RuntimeException) {
            resolutions.close()
            stop()
            return false
        }
    }

    @Suppress("DEPRECATION")
    private suspend fun resolve(service: NsdServiceInfo): NsdServiceInfo? =
        suspendCancellableCoroutine { result ->
            try {
                manager.resolveService(service, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(service: NsdServiceInfo, error: Int) {
                        if (result.isActive) result.resume(null)
                    }

                    override fun onServiceResolved(service: NsdServiceInfo) {
                        if (result.isActive) result.resume(service)
                    }
                })
            } catch (_: RuntimeException) {
                if (result.isActive) result.resume(null)
            }
        }

    @Suppress("DEPRECATION")
    private fun parse(info: NsdServiceInfo, local: LocalNetwork): DiscoveredComputer? {
        val address = if (Build.VERSION.SDK_INT >= 34) {
            info.hostAddresses.filterIsInstance<Inet4Address>().firstOrNull(local::contains)
        } else {
            (info.host as? Inet4Address)?.takeIf(local::contains)
        } ?: return null
        if (info.port !in 1..65535 || info.attributes["ver"]?.toString(Charsets.UTF_8) != "1") return null
        val prefix = info.attributes["fp"]?.toString(Charsets.UTF_8)
            ?.takeIf { it.length == 16 && it.all { digit -> digit in "0123456789abcdef" } } ?: return null
        return runCatching {
            val id = parseUuid(info.attributes.getValue("id").toString(Charsets.UTF_8))
            DiscoveredComputer(id, prefix, address, info.port)
        }.getOrNull()
    }

    fun stop() {
        scan?.cancel()
        scan = null
        listener?.let { runCatching { manager.stopServiceDiscovery(it) } }
        listener = null
        multicast?.let { runCatching { if (it.isHeld) it.release() } }
        multicast = null
    }

    private companion object { const val TYPE = "_vaultlan._tcp." }
}
