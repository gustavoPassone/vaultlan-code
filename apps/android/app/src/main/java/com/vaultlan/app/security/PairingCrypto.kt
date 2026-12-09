package com.vaultlan.app.security

import java.security.MessageDigest
import java.util.Locale
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

internal object PairingCrypto {
    fun fingerprint(der: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(der)

    fun hex(bytes: ByteArray): String = bytes.joinToString("") { String.format(Locale.ROOT, "%02x", it.toInt() and 0xff) }

    fun parseFingerprint(text: String): ByteArray {
        require(text.length == 64 && text.all { it in '0'..'9' || it in 'a'..'f' })
        return ByteArray(32) { offset -> text.substring(offset * 2, offset * 2 + 2).toInt(16).toByte() }
    }

    fun sas(token: ByteArray, desktop: ByteArray, android: ByteArray): String {
        require(token.isNotEmpty() && desktop.size == 32 && android.size == 32)
        val hmac = Mac.getInstance("HmacSHA256")
        hmac.init(SecretKeySpec(ByteArray(32), "HmacSHA256"))
        val pseudorandomKey = hmac.doFinal(token)
        hmac.init(SecretKeySpec(pseudorandomKey, "HmacSHA256"))
        hmac.update(desktop)
        hmac.update(android)
        val expanded = hmac.doFinal(byteArrayOf(1))
        val code = expanded.take(4).fold(0L) { number, byte ->
            (number shl 8) or (byte.toLong() and 0xffL)
        } % 1_000_000
        return String.format(Locale.ROOT, "%03d-%03d", code / 1_000, code % 1_000)
    }
}
