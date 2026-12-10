package com.vaultlan.app.network

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

data class PcMedia(val title: String, val artist: String, val playing: Boolean, val volume: Int, val muted: Boolean) {
    companion object {
        internal fun parse(json: JSONObject) = PcMedia(json.optString("title").take(512),
            json.optString("artist").take(512), json.optBoolean("isPlaying"),
            json.optInt("volumePercent").coerceIn(0, 100), json.optBoolean("isMuted"))
    }
}

internal class PhoneAlarm(private val context: Context, private val scope: CoroutineScope, private val expired: () -> Unit) {
    private var player: MediaPlayer? = null
    private var timer: Job? = null

    fun set(active: Boolean): Boolean {
        if (active && player != null) return true
        timer?.cancel()
        timer = null
        player?.release()
        player = null
        if (!active) return false
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: return false
        val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        val candidate = MediaPlayer()
        if (runCatching {
                candidate.setAudioAttributes(attributes)
                candidate.setDataSource(context, uri)
                candidate.isLooping = true
                candidate.prepare()
                candidate.start()
            }.isFailure) {
            candidate.release()
            return false
        }
        player = candidate
        timer = scope.launch { delay(45_000); expired() }
        return true
    }
}
