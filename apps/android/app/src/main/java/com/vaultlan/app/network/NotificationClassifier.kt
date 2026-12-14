package com.vaultlan.app.network

import java.security.MessageDigest

internal object NotificationClassifier {
    private val UNREAD_COUNT_SUFFIX = Regex(
        """\s*\(\d+\s*(?:new\s+|novas?\s+|nuevos?\s+)?(?:messages?|mensagens?|mensajes?|msgs?)?\)\s*$""",
        RegexOption.IGNORE_CASE,
    )

    private val WHITESPACE = Regex("""\s+""")

    private val MESSAGING_PACKAGES = setOf(
        "com.whatsapp",
        "com.whatsapp.w4b",
        "org.telegram.messenger",
        "org.telegram.messenger.web",
        "org.thunderdog.challegram",
        "nekox.messenger",
        "tw.nekomimi.nekogram",
        "org.thoughtcrime.securesms",
        "com.discord",
        "com.facebook.orca",
        "com.facebook.mlite",
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.android.mms",
        "com.android.messaging",
        "com.viber.voip",
        "jp.naver.line.android",
        "com.Slack",
        "com.microsoft.teams",
        "com.skype.raider",
        "com.google.android.apps.dynamite",
    )

    fun isMessagingNotification(
        appPackage: String,
        hasMessagingStyle: Boolean,
        canReply: Boolean,
        category: String?,
    ): Boolean {
        if (hasMessagingStyle || canReply) return true
        if (category == "msg") return true
        return appPackage in MESSAGING_PACKAGES
    }

    fun normalizeConversationTitle(title: String): String {
        val stripped = UNREAD_COUNT_SUFFIX.replace(title.trim(), "")
        return WHITESPACE.replace(stripped.trim(), " ").lowercase()
    }

    fun buildConversationKey(
        notifKey: String,
        title: String,
        body: String,
        isMessaging: Boolean,
    ): String {
        return if (isMessaging) {
            val normalizedTitle = normalizeConversationTitle(title).take(96)
            "msg:${shortSha256(notifKey)}::$normalizedTitle"
        } else {
            val normTitle = WHITESPACE.replace(title.trim(), " ").lowercase()
            val normBody = WHITESPACE.replace(body.trim(), " ").lowercase()
            "alert:${shortSha256("$notifKey\n$normTitle\n$normBody")}"
        }
    }

    fun splitInboxLine(
        line: String,
        fallbackSender: String,
        isMessaging: Boolean,
    ): Pair<String, String> {
        val trimmed = line.trim()
        if (!isMessaging) return fallbackSender to trimmed
        val colonIdx = trimmed.indexOf(": ")
        if (colonIdx in 1..40) {
            val prefix = trimmed.substring(0, colonIdx).trim()
            val rest = trimmed.substring(colonIdx + 2).trim()
            val looksLikeScheme = prefix.endsWith("http", ignoreCase = true) ||
                prefix.endsWith("https", ignoreCase = true) ||
                prefix.contains('/') ||
                prefix.contains('\n')
            if (prefix.isNotEmpty() && rest.isNotEmpty() && !looksLikeScheme) {
                return prefix to rest
            }
        }
        return fallbackSender to trimmed
    }

    private fun shortSha256(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray(Charsets.UTF_8))
        return digest.take(12).joinToString("") { "%02x".format(it) }
    }
}
