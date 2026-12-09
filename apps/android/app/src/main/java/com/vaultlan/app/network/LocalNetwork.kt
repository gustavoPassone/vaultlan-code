package com.vaultlan.app.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkAddress
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import com.vaultlan.app.security.PairingCrypto
import java.net.Inet4Address
import java.net.InetAddress

internal data class LocalNetwork(val network: Network, val address: LinkAddress, val signature: String) {
    fun contains(ip: Inet4Address): Boolean {
        val prefix = address.prefixLength
        val masked = networkBits(ip, prefix)
        if (masked != networkBits(address.address, prefix)) return false
        val host = ipv4Bits(ip)
        val broadcast = masked or (-1 ushr prefix)
        return prefix >= 31 || (host != masked && host != broadcast)
    }
}

private fun ipv4Bits(address: InetAddress): Int =
    address.address.fold(0) { value, part -> (value shl 8) or (part.toInt() and 0xff) }

private fun networkBits(address: InetAddress, prefix: Int): Int = ipv4Bits(address) and (-1 shl (32 - prefix))

internal class NetworkSignatureProvider(context: Context) {
    private val manager = context.getSystemService(ConnectivityManager::class.java)

    @Suppress("DEPRECATION")
    fun current(): LocalNetwork? {
        val candidates = (listOfNotNull(manager.activeNetwork) + manager.allNetworks).distinct()
        for (network in candidates) {
            val caps = manager.getNetworkCapabilities(network) ?: continue
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ||
                !(caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))) continue
            val properties = manager.getLinkProperties(network) ?: continue
            val gateway = properties.routes.firstOrNull { it.isDefaultRoute && it.gateway is Inet4Address }?.gateway ?: continue
            val address = properties.linkAddresses.firstOrNull {
                it.address is Inet4Address && it.prefixLength in 1..32 &&
                    networkBits(it.address, it.prefixLength) == networkBits(gateway, it.prefixLength)
            } ?: continue
            val bits = networkBits(address.address, address.prefixLength)
            val subnet = (3 downTo 0).joinToString(".") { (bits ushr (it * 8) and 0xff).toString() }
            val dns = properties.dnsServers.mapNotNull { it.hostAddress?.substringBefore('%') }.distinct().sorted()
            val material = listOf(gateway.hostAddress, subnet + "/" + address.prefixLength, dns.joinToString(",")).joinToString("\n")
            return LocalNetwork(network, address, PairingCrypto.hex(PairingCrypto.fingerprint(material.toByteArray(Charsets.UTF_8))))
        }
        return null
    }

    fun observe(change: () -> Unit): ConnectivityManager.NetworkCallback {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = change()
            override fun onLost(network: Network) = change()
            override fun onLinkPropertiesChanged(network: Network, linkProperties: android.net.LinkProperties) = change()
            override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) = change()
        }
        manager.registerNetworkCallback(
            NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET).build(), callback,
        )
        return callback
    }

    fun stop(callback: ConnectivityManager.NetworkCallback) {
        runCatching { manager.unregisterNetworkCallback(callback) }
    }
}
