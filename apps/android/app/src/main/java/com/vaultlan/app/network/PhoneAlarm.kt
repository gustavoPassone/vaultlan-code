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

enum class ActiveWindowCategory { PRESENTATION, MEETING, MEDIA_VIDEO, BROWSER, EDITOR_CODE, GENERAL }

data class ActiveWindowState(
    val category: ActiveWindowCategory = ActiveWindowCategory.GENERAL,
    val appLabel: String = "",
    val isMicMuted: Boolean = false,
    val sleepTimerRemainingSec: Int? = null,
) {
    companion object {
        internal fun parse(json: JSONObject): ActiveWindowState {
            val rawCat = json.optString("category", "GENERAL")
            val category = when (rawCat) {
                "MEDIA" -> ActiveWindowCategory.MEDIA_VIDEO
                else -> runCatching { ActiveWindowCategory.valueOf(rawCat) }
                    .getOrDefault(ActiveWindowCategory.GENERAL)
            }
            val label = json.optString("appLabel").filterNot(Char::isISOControl).trim().take(48)
            val remaining = if (json.has("sleepTimerRemainingSec") && !json.isNull("sleepTimerRemainingSec")) {
                json.optInt("sleepTimerRemainingSec", -1).takeIf { it >= 0 }
            } else {
                null
            }
            return ActiveWindowState(
                category = category,
                appLabel = label,
                isMicMuted = json.optBoolean("isMicMuted", false),
                sleepTimerRemainingSec = remaining,
            )
        }
    }
}

data class PcMedia(
    val title: String,
    val artist: String,
    val playing: Boolean,
    val volume: Int,
    val muted: Boolean,
    val source: String = "DESKTOP",
    val appName: String = "",
    val unavailableReason: String? = null,
) {
    companion object {
        internal fun parse(json: JSONObject) = PcMedia(
            title = json.optString("title").take(512),
            artist = json.optString("artist").take(512),
            playing = json.optBoolean("isPlaying"),
            volume = json.optInt("volumePercent").coerceIn(0, 100),
            muted = json.optBoolean("isMuted"),
            source = json.optString("source", "DESKTOP").ifBlank { "DESKTOP" },
            appName = json.optString("appName").filterNot(Char::isISOControl).trim().take(64),
            unavailableReason = if (json.isNull("unavailableReason")) null else json.optString("unavailableReason").ifBlank { null },
        )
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
