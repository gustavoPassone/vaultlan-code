package com.vaultlan.app.security

import java.text.Normalizer
import java.util.Locale

internal object TwoFaPrivacyFilter {
    private val accents = Regex("\\p{M}+")
    private val context = Regex(
        """\b(?:codigo|verificacao|verificacion|token|otp|pin|senha temporaria|security code|verification|passcode|confirm(?:ation)?|autenticacao|autenticacion|2fa|login code|clave)\b""",
    )
    private val unrelatedNumbers = Regex(
        """(?:r\$|\$|€)\s*\d[\d.,]*|\b\d[\d.,]*\s*(?:brl|usd|eur|reais)\b|\b\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\b|(?:\+\d{1,3}[\s-]*(?:(?:\(\d{2,3}\)|\d{2,3})[\s-]*)?|\(\d{2,3}\)[\s-]*)\d{3,5}[\s-]?\d{4}(?!\d)|\b\d{5}-\d{3}\b""",
    )
    private val candidate = Regex("""(?<![\p{L}\d])(?:[0-9]{2,4}[- ][0-9]{2,4}|[0-9]{4,8})(?![\p{L}\d])""")

    fun isPrivate(title: String, body: String): Boolean = extractCode(title, body) != null

    fun extractCode(title: String, body: String): String? {
        val text = accents.replace(Normalizer.normalize("$title $body", Normalizer.Form.NFD), "")
            .lowercase(Locale.ROOT)
        if (!context.containsMatchIn(text)) return null
        val cleaned = unrelatedNumbers.replace(text, " ")
        val match = candidate.find(cleaned) ?: return null
        val digits = match.value.filter(Char::isDigit)
        return digits.takeIf { it.length in 4..8 }
    }
}
