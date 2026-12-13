package com.vaultlan.app.network

import android.content.Context

internal class ExchangePreferences(context: Context) {
    private val store = context.getSharedPreferences("local_exchange", Context.MODE_PRIVATE)
    var clipboardAuto: Boolean
        get() = store.getBoolean("clipboard_auto", false)
        set(value) { store.edit().putBoolean("clipboard_auto", value).apply() }

    /**
     * Blacklist model: all installed apps mirror notifications by default unless
     * explicitly muted in [muted_packages].
     */
    fun mutedPackages(): Set<String> =
        store.getStringSet("muted_packages", emptySet()).orEmpty().toSet()

    fun isMuted(packageName: String): Boolean = packageName in mutedPackages()

    fun enabled(packageName: String): Boolean = !isMuted(packageName)

    fun setMuted(packageName: String, muted: Boolean) {
        val next = mutedPackages().toMutableSet()
        if (muted) next.add(packageName) else next.remove(packageName)
        store.edit().putStringSet("muted_packages", next).apply()
    }

    fun enable(packageName: String, value: Boolean) = setMuted(packageName, !value)
}
