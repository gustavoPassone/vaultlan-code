package com.vaultlan.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import com.vaultlan.app.network.AndroidClipboard
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.TextTransfer
import com.vaultlan.app.network.WebLinks

class ShareReceiverActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val files = collectFiles()
        if (files.isNotEmpty()) {
            shareFiles(files)
            return
        }
        val text = runCatching {
            intent.takeIf { it.action == Intent.ACTION_SEND && it.type == "text/plain" }
                ?.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        }.getOrNull()
        val session = ExchangePort.session
        if (session == null) { close(TextTransfer.NO_CONNECTION); return }
        if (text.isNullOrBlank() || text.length > 16_384) { close(TextTransfer.INVALID); return }
        val url = WebLinks.find(text)
        // ACTION_SEND is exported. Require a user gesture before relaying data from another app.
        val message = if (url == null) getString(R.string.exchange_share_text)
            else getString(R.string.exchange_share_link, Uri.parse(url).host)
        AlertDialog.Builder(this)
            .setTitle(R.string.exchange_share_title)
            .setMessage(message)
            .setPositiveButton(R.string.exchange_share_send) { _, _ ->
                val result = when {
                    ExchangePort.session != session -> TextTransfer.NO_CONNECTION
                    url == null -> AndroidClipboard.sendText(text)
                    WebLinks.send(url) -> TextTransfer.SENT
                    else -> TextTransfer.NO_CONNECTION
                }
                close(result)
            }
            .setNegativeButton(R.string.lan_cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    @Suppress("DEPRECATION")
    private fun collectFiles(): List<Uri> = runCatching {
        if (intent.action !in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) return emptyList()
        val streams = if (intent.action == Intent.ACTION_SEND_MULTIPLE)
            intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
        else listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        val clips = intent.clipData?.let { data -> (0 until minOf(data.itemCount, 13)).mapNotNull { data.getItemAt(it).uri } }.orEmpty()
        (streams + clips).distinct().take(13)
    }.getOrDefault(emptyList())

    private fun shareFiles(files: List<Uri>) {
        val session = ExchangePort.session ?: run { close(TextTransfer.NO_CONNECTION); return }
        if (files.size > 12 || files.any { it.scheme != "content" }) {
            Toast.makeText(this, R.string.phase3_file_error, Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.exchange_share_title)
            .setMessage(R.string.phase3_confirm_files)
            .setPositiveButton(R.string.exchange_share_send) { _, _ ->
                if (ExchangePort.session != session || !ExchangePort.sendFiles(files) { finish() }) {
                    close(TextTransfer.NO_CONNECTION)
                } else {
                    Toast.makeText(this, R.string.phase3_preparing, Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton(R.string.lan_cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    private fun close(result: TextTransfer) {
        Toast.makeText(this, transferMessage(result), Toast.LENGTH_SHORT).show()
        finish()
    }
}

internal fun transferMessage(result: TextTransfer): Int = when (result) {
    TextTransfer.SENT -> R.string.exchange_sent
    TextTransfer.UNAVAILABLE -> R.string.exchange_clip_empty
    TextTransfer.SENSITIVE -> R.string.exchange_clip_private
    TextTransfer.INVALID -> R.string.exchange_text_invalid
    TextTransfer.NO_CONNECTION -> R.string.exchange_connect_first
}
