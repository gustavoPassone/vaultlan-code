package com.vaultlan.app

import android.content.ClipboardManager
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.fragment.app.FragmentActivity
import com.vaultlan.app.network.AndroidClipboard
import com.vaultlan.app.network.ExchangePreferences
import com.vaultlan.app.network.IncomingLinks
import com.vaultlan.app.ui.VaultLanApp
import com.vaultlan.app.ui.theme.VaultLanTheme

class MainActivity : FragmentActivity() {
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
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        setContent {
            VaultLanTheme {
                VaultLanApp()
            }
        }
    }
}
