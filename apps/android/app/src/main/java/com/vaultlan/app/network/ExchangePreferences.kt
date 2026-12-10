package com.vaultlan.app.network

import android.content.Context

internal class ExchangePreferences(context: Context) {
    private val store = context.getSharedPreferences("local_exchange", Context.MODE_PRIVATE)
    var clipboardAuto: Boolean
        get() = store.getBoolean("clipboard_auto", false)
        set(value) { store.edit().putBoolean("clipboard_auto", value).apply() }

    fun enabled(packageName: String) = store.getBoolean("mirror:$packageName", false)

    fun enable(packageName: String, value: Boolean) {
        store.edit().putBoolean("mirror:$packageName", value).apply()
    }
}
