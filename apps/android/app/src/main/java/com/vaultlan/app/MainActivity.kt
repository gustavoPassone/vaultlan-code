package com.vaultlan.app

import android.content.ClipboardManager
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.vaultlan.app.network.AndroidClipboard
import com.vaultlan.app.network.ExchangePreferences
import com.vaultlan.app.network.IncomingLinks
import com.vaultlan.app.ui.VaultLanApp
import com.vaultlan.app.ui.ProductTheme
import com.vaultlan.app.ui.theme.VaultLanTheme

class MainActivity : AppCompatActivity() {
    private val clipboard by lazy { getSystemService(ClipboardManager::class.java) }
    private val privacy by lazy { ExchangePreferences(this) }
    private var watchingClipboard = false
    private val clipboardListener = ClipboardManager.OnPrimaryClipChangedListener {
        if (hasWindowFocus() && privacy.clipboardAuto) AndroidClipboard.sendCopied(this, automatic = true)
    }

    override fun onResume() {
        super.onResume()
        IncomingLinks.foreground = true
    }

    override fun onPause() {
        IncomingLinks.foreground = false
        watchClipboard(false)
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        watchClipboard(hasFocus)
    }

    private fun watchClipboard(watch: Boolean) {
        if (watch == watchingClipboard) return
        runCatching {
            if (watch) clipboard?.addPrimaryClipChangedListener(clipboardListener)
            else clipboard?.removePrimaryClipChangedListener(clipboardListener)
            watchingClipboard = watch
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val settings = getSharedPreferences("product_preferences", MODE_PRIVATE)
        setContent {
            var theme by remember { mutableStateOf(ProductTheme.read(settings.getString("theme", null))) }
            val systemDark = isSystemInDarkTheme()
            val dark = theme == ProductTheme.Dark || (theme == ProductTheme.System && systemDark)
            LaunchedEffect(dark) {
                val clear = android.graphics.Color.TRANSPARENT
                val bar = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear)
                enableEdgeToEdge(statusBarStyle = bar, navigationBarStyle = bar)
            }
            VaultLanTheme(dark) {
                VaultLanApp(theme = theme, onTheme = {
                    theme = it
                    settings.edit().putString("theme", it.name).apply()
                })
            }
        }
    }
}
