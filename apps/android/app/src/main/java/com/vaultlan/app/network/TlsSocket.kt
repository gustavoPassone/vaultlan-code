package com.vaultlan.app.network

import android.os.Build
import com.vaultlan.app.security.Identity
import com.vaultlan.app.security.PairingCrypto
import okhttp3.ConnectionSpec
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.TlsVersion
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.conscrypt.Conscrypt
import java.math.BigInteger
import java.net.Inet4Address
import java.net.Proxy
import java.net.Socket
import java.security.MessageDigest
import java.security.Principal
import java.security.PrivateKey
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.security.interfaces.ECPublicKey
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import javax.net.ssl.X509ExtendedKeyManager
import javax.net.ssl.X509ExtendedTrustManager

internal class TlsSocket(identity: Identity, private val network: LocalNetwork, expected: ByteArray?) {
    private val pins = CertificatePin(expected)
    private val client: OkHttpClient

    init {
        val context = if (Build.VERSION.SDK_INT >= 29) {
            SSLContext.getInstance("TLSv1.3")
        } else {
            SSLContext.getInstance("TLSv1.3", Conscrypt.newProvider())
        }
        context.init(arrayOf(ClientIdentity(identity)), arrayOf(pins), null)
        client = OkHttpClient.Builder()
            .sslSocketFactory(context.socketFactory, pins)
            .connectionSpecs(listOf(ConnectionSpec.Builder(ConnectionSpec.MODERN_TLS).tlsVersions(TlsVersion.TLS_1_3).build()))
            .hostnameVerifier { host, session ->
                session.protocol == "TLSv1.3" && runCatching {
                    val address = ipv4(host)
                    val certificate = session.peerCertificates.firstOrNull() as? X509Certificate
                    certificate != null && network.contains(address) && pins.matches(certificate)
                }.getOrDefault(false)
            }
            .socketFactory(network.network.socketFactory)
            .proxy(Proxy.NO_PROXY)
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .connectTimeout(8, TimeUnit.SECONDS)
            .writeTimeout(5, TimeUnit.SECONDS)
            .build()
    }

    fun open(address: Inet4Address, port: Int, listener: WebSocketListener): WebSocket {
        require(network.contains(address) && port in 1..65535)
        val request = Request.Builder().url("wss://" + address.hostAddress + ":" + port + "/ws/v1").build()
        return client.newWebSocket(request, listener)
    }

    fun transfer(address: Inet4Address, port: Int, id: java.util.UUID, request: Request.Builder): okhttp3.Call {
        require(network.contains(address) && port in 1..65535 && id.version() == 4)
        val url = okhttp3.HttpUrl.Builder().scheme("https").host(checkNotNull(address.hostAddress))
            .port(port).addPathSegment("transfer").addPathSegment(id.toString()).build()
        return client.newCall(request.url(url).build())
    }

    fun fingerprint(): ByteArray = pins.fingerprint()

    fun dispose() {
        client.dispatcher.cancelAll()
        client.connectionPool.evictAll()
        client.dispatcher.executorService.shutdown()
    }
}

internal class CertificatePin(expected: ByteArray?) : X509ExtendedTrustManager() {
    private val accepted = AtomicReference(expected?.copyOf())

    fun fingerprint(): ByteArray = checkNotNull(accepted.get()).copyOf()

    fun matches(cert: X509Certificate): Boolean =
        accepted.get()?.let { MessageDigest.isEqual(it, PairingCrypto.fingerprint(cert.encoded)) } == true

    private fun verify(chain: Array<out X509Certificate>) {
        val cert = chain.singleOrNull() ?: throw CertificateException("Expected one certificate")
        val publicKey = cert.publicKey as? ECPublicKey ?: throw CertificateException("Expected an EC certificate")
        if (publicKey.params.order != P256_ORDER || cert.subjectX500Principal != cert.issuerX500Principal ||
            cert.sigAlgOID != "1.2.840.10045.4.3.2") throw CertificateException("Invalid local certificate")
        cert.checkValidity()
        runCatching { cert.verify(publicKey) }.getOrElse { throw CertificateException("Invalid certificate signature", it) }
        val actual = PairingCrypto.fingerprint(cert.encoded)
        accepted.compareAndSet(null, actual)
        if (!MessageDigest.isEqual(accepted.get(), actual)) throw CertificateException("Certificate pin mismatch")
    }

    override fun checkServerTrusted(chain: Array<out X509Certificate>, authType: String) = verify(chain)
    override fun checkServerTrusted(chain: Array<out X509Certificate>, authType: String, socket: Socket) = verify(chain)
    override fun checkServerTrusted(chain: Array<out X509Certificate>, authType: String, engine: SSLEngine) = verify(chain)
    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    override fun checkClientTrusted(chain: Array<out X509Certificate>, authType: String): Unit = throw CertificateException()
    override fun checkClientTrusted(chain: Array<out X509Certificate>, authType: String, socket: Socket): Unit = throw CertificateException()
    override fun checkClientTrusted(chain: Array<out X509Certificate>, authType: String, engine: SSLEngine): Unit = throw CertificateException()

    private companion object {
        val P256_ORDER = BigInteger("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551", 16)
    }
}

internal class ClientIdentity(private val identity: Identity) : X509ExtendedKeyManager() {
    private fun supports(keyType: String?) = keyType?.substringBefore('_') == "EC"
    override fun getClientAliases(keyType: String?, issuers: Array<out Principal>?) =
        if (supports(keyType)) arrayOf(ALIAS) else null
    override fun chooseClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?) =
        if (keyType?.any(::supports) == true) ALIAS else null
    override fun chooseEngineClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, engine: SSLEngine?) =
        chooseClientAlias(keyType, issuers, null)
    override fun getCertificateChain(alias: String?) = if (alias == ALIAS) arrayOf(identity.certificate) else null
    override fun getPrivateKey(alias: String?) = if (alias == ALIAS) identity.key else null
    override fun getServerAliases(keyType: String?, issuers: Array<out Principal>?): Array<String>? = null
    override fun chooseServerAlias(keyType: String?, issuers: Array<out Principal>?, socket: Socket?): String? = null

    private companion object { const val ALIAS = "vaultlan-client" }
}
