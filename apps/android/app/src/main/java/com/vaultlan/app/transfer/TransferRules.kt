package com.vaultlan.app.transfer

import java.util.Locale
import kotlin.math.min

internal object TransferRules {
    const val CHUNK = 1_048_576L

    fun name(raw: String): String {
        val leaf = raw.substringAfterLast('/').substringAfterLast('\\')
        val clean = leaf.filterNot { it.isISOControl() || it in "<>:\"|?*/\\" }
            .take(120).trimEnd { it.isHighSurrogate() }.trim(' ', '.')
            .split('.').filter { it.isNotEmpty() }.joinToString(".")
        val stem = clean.substringBefore('.').trimEnd().uppercase(Locale.ROOT)
        val reserved = stem in setOf("CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$") ||
            listOf("COM", "LPT").any { stem.startsWith(it) && stem.drop(it.length) in listOf("1","2","3","4","5","6","7","8","9","¹","²","³") }
        return when { clean.isEmpty() -> "file"; reserved -> "_$clean"; else -> clean }
    }

    fun collision(name: String, index: Int): String {
        if (index == 0) return name
        val dot = name.lastIndexOf('.')
        return if (dot > 0) "${name.substring(0, dot)} ($index)${name.substring(dot)}" else "$name ($index)"
    }

    fun count(offset: Long, total: Long): Int? =
        if (offset in 0 until total && offset % CHUNK == 0L) min(CHUNK, total - offset).toInt() else null

    fun validOffset(offset: Long, total: Long) = offset == total || count(offset, total) != null

    fun progress(offset: Long, total: Long) = if (total <= 0) 1f else
        (offset.coerceIn(0L, total).toDouble() / total.toDouble()).toFloat()

    fun fits(free: Long, size: Long, stored: Long = 0): Boolean {
        val remaining = (size - stored).coerceAtLeast(0)
        val margin = size / 20
        return free > remaining && free - remaining > margin
    }
}
