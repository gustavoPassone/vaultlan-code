package com.vaultlan.app.ui

import android.content.Context
import android.content.ContextWrapper
import androidx.activity.ComponentActivity

internal fun Context.findActivity(): ComponentActivity? {
    var context = this
    while (context is ContextWrapper) {
        if (context is ComponentActivity) return context
        val base = context.baseContext
        if (base === context) break
        context = base
    }
    return null
}
