package com.vaultlan.app.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.vaultlan.app.network.cleanName
import com.vaultlan.app.network.parseUuid
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.util.Calendar
import java.util.Date
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.security.auth.x500.X500Principal

data class TrustedComputer(val id: UUID, val name: String, val fingerprint: String, val networks: Set<String>)

internal data class Stored(val id: UUID, val peers: List<TrustedComputer>)

internal data class Identity(val id: UUID, val key: PrivateKey, val certificate: X509Certificate) {
    val fingerprint: ByteArray get() = PairingCrypto.fingerprint(certificate.encoded)
}

internal class VaultStorage(context: Context) {
    private val preferences = context.getSharedPreferences("vaultlan.secure", Context.MODE_PRIVATE)
    private val keystore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun encryptionKey(): SecretKey {
        (keystore.getKey(ENCRYPTION_ALIAS, null) as? SecretKey)?.let { return it }
        check(!preferences.contains(RECORD)) { "Missing storage key" }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(ENCRYPTION_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }

    fun read(): Stored {
        val record = preferences.getString(RECORD, null)
            ?: return Stored(UUID.randomUUID(), emptyList()).also(::write)
        val sealed = Base64.decode(record, Base64.NO_WRAP)
        require(sealed.size >= IV_SIZE + 16)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, encryptionKey(), GCMParameterSpec(128, sealed, 0, IV_SIZE))
        val json = JSONObject(cipher.doFinal(sealed, IV_SIZE, sealed.size - IV_SIZE).toString(Charsets.UTF_8))
        val peers = json.getJSONArray("peers")
        return Stored(parseUuid(json.getString("id")), List(peers.length()) { index ->
            val peer = peers.getJSONObject(index)
            val fingerprint = peer.getString("fp").also { PairingCrypto.parseFingerprint(it) }
            val networks = peer.getJSONArray("networks")
            TrustedComputer(parseUuid(peer.getString("id")), cleanName(peer.getString("name")), fingerprint,
                List(networks.length()) { networks.getString(it) }.toSet())
        })
    }

    fun write(stored: Stored) {
        val peers = JSONArray()
        for (peer in stored.peers) {
            peers.put(JSONObject().put("id", peer.id.toString()).put("name", peer.name)
                .put("fp", peer.fingerprint).put("networks", JSONArray(peer.networks.toList())))
        }
        val json = JSONObject().put("id", stored.id.toString()).put("peers", peers).toString()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, encryptionKey())
        check(cipher.iv.size == IV_SIZE)
        val sealed = cipher.iv + cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        check(preferences.edit().putString(RECORD, Base64.encodeToString(sealed, Base64.NO_WRAP)).commit())
    }

    fun identity(stored: Stored): Identity {
        if (!keystore.containsAlias(IDENTITY_ALIAS)) {
            val expiry = Calendar.getInstance().apply { add(Calendar.YEAR, 10) }.time
            KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").apply {
                initialize(KeyGenParameterSpec.Builder(IDENTITY_ALIAS, KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY)
                    .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                    // TLS providers can delegate an already hashed ECDSA signature to the Keystore.
                    .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_NONE)
                    .setCertificateSubject(X500Principal("CN=" + stored.id))
                    .setCertificateNotBefore(Date(System.currentTimeMillis() - 300_000))
                    .setCertificateNotAfter(expiry)
                    .build())
            }.generateKeyPair()
        }
        val entry = keystore.getEntry(IDENTITY_ALIAS, null) as KeyStore.PrivateKeyEntry
        val certificate = entry.certificate as X509Certificate
        certificate.checkValidity()
        certificate.verify(certificate.publicKey)
        return Identity(stored.id, entry.privateKey, certificate)
    }

    private companion object {
        const val IV_SIZE = 12
        const val ENCRYPTION_ALIAS = "vaultlan-storage-v1"
        const val IDENTITY_ALIAS = "vaultlan-identity-v1"
        const val RECORD = "record"
    }
}
