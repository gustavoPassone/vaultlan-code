package com.vaultlan.app.ui

internal fun remoteTextEdit(previous: String, next: String, removedAnchor: Boolean): String {
    val prefixLength = previous.commonPrefixWith(next).length
    val deleted = previous.codePointCount(prefixLength, previous.length)
    val deleteBeforeField = if (previous.isEmpty() && next.isEmpty() && removedAnchor) 1 else 0
    return "\b".repeat(deleted + deleteBeforeField) + next.substring(prefixLength)
}
