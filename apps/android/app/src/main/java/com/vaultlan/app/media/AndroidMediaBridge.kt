package com.vaultlan.app.media

import android.content.ComponentName
import android.content.Context
import android.database.ContentObserver
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.KeyEvent
import com.vaultlan.app.network.VaultLanNotificationListenerService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

internal data class SessionCandidate(
    val packageName: String,
    val isPlaying: Boolean,
    val hasMetadata: Boolean,
    val index: Int,
)

/**
 * Pure anti-loop guard: Android executes MEDIA_COMMAND ONLY when target == "ANDROID".
 */
internal fun shouldExecuteAndroidMediaCommand(target: String?): Boolean = target == "ANDROID"

/**
 * Pure anti-loop guard: Android updates PC media card ONLY from source == "DESKTOP" (or omitted legacy).
 */
internal fun shouldAcceptDesktopMediaState(source: String?): Boolean =
    source.isNullOrBlank() || source == "DESKTOP"

/**
 * Prioritizes actively playing sessions, then the most recent session with valid metadata,
 * always excluding VaultLAN itself.
 */
internal fun selectBestSessionIndex(candidates: List<SessionCandidate>, selfPackage: String): Int {
    val eligible = candidates.filter { it.packageName != selfPackage }
    eligible.firstOrNull { it.isPlaying }?.let { return it.index }
    eligible.firstOrNull { it.hasMetadata }?.let { return it.index }
    return -1
}

internal fun volumeIndexToPercent(index: Int, minIndex: Int, maxIndex: Int): Int {
    val span = (maxIndex - minIndex).coerceAtLeast(1)
    return (((index - minIndex).coerceIn(0, span).toFloat() / span.toFloat()) * 100f)
        .roundToInt()
        .coerceIn(0, 100)
}

internal fun percentToVolumeIndex(percent: Int, minIndex: Int, maxIndex: Int): Int {
    val span = (maxIndex - minIndex).coerceAtLeast(1)
    val clamped = percent.coerceIn(0, 100)
    return (minIndex + ((clamped / 100f) * span).roundToInt()).coerceIn(minIndex, maxIndex)
}

internal class AndroidMediaBridge(
    private val context: Context,
    private val scope: CoroutineScope,
    private val emitState: (JSONObject) -> Boolean,
) {
    private val main = Handler(Looper.getMainLooper())
    private val audio = context.getSystemService(AudioManager::class.java)
    private val sessionManager = context.getSystemService(MediaSessionManager::class.java)
    private val listenerComponent = ComponentName(context, VaultLanNotificationListenerService::class.java)
    private val appLabelCache = ConcurrentHashMap<String, String>()

    @Volatile private var running = false
    @Volatile private var activeController: MediaController? = null
    @Volatile private var lastSentJson: String? = null
    private var volumeDebounceJob: Job? = null
    private var sessionsListener: MediaSessionManager.OnActiveSessionsChangedListener? = null
    private var volumeObserver: ContentObserver? = null

    private val controllerCallback = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = publishNow()
        override fun onMetadataChanged(metadata: MediaMetadata?) = publishNow()
        override fun onSessionDestroyed() {
            main.post { if (running) refreshSessions() }
        }
    }

    fun start() {
        if (running) return
        running = true
        lastSentJson = null
        main.post {
            if (!running) return@post
            registerVolumeObserver()
            registerSessionsListener()
            refreshSessions()
        }
    }

    fun stop() {
        if (!running) return
        running = false
        volumeDebounceJob?.cancel()
        volumeDebounceJob = null
        lastSentJson = null
        main.post {
            detachController()
            sessionsListener?.let { listener ->
                runCatching { sessionManager?.removeOnActiveSessionsChangedListener(listener) }
            }
            sessionsListener = null
            volumeObserver?.let { observer ->
                runCatching { context.contentResolver.unregisterContentObserver(observer) }
            }
            volumeObserver = null
        }
    }

    fun applyCommand(payload: JSONObject) {
        if (!running) return
        if (!shouldExecuteAndroidMediaCommand(payload.optString("target"))) return
        val command = payload.optString("command")
        main.post {
            if (!running) return@post
            when (command) {
                "PLAY_PAUSE" -> {
                    val controller = activeController
                    if (controller != null) {
                        val playing = controller.playbackState?.state == PlaybackState.STATE_PLAYING
                        runCatching {
                            if (playing) controller.transportControls.pause()
                            else controller.transportControls.play()
                        }
                    } else {
                        dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                    }
                    schedulePublish(140L)
                }
                "NEXT" -> {
                    val controller = activeController
                    if (controller != null) {
                        runCatching { controller.transportControls.skipToNext() }
                    } else {
                        dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_NEXT)
                    }
                    schedulePublish(180L)
                }
                "PREV" -> {
                    val controller = activeController
                    if (controller != null) {
                        runCatching { controller.transportControls.skipToPrevious() }
                    } else {
                        dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PREVIOUS)
                    }
                    schedulePublish(180L)
                }
                "VOLUME_SET" -> {
                    val percent = payload.optInt("volumePercent", -1)
                    if (percent in 0..100 && audio != null) {
                        val (minIdx, maxIdx) = volumeBounds()
                        val targetIdx = percentToVolumeIndex(percent, minIdx, maxIdx)
                        runCatching { audio.setStreamVolume(AudioManager.STREAM_MUSIC, targetIdx, 0) }
                        publishNow(force = true)
                    }
                }
                "MUTE_TOGGLE" -> {
                    if (audio != null) {
                        runCatching {
                            audio.adjustStreamVolume(
                                AudioManager.STREAM_MUSIC,
                                AudioManager.ADJUST_TOGGLE_MUTE,
                                0,
                            )
                        }
                        publishNow(force = true)
                    }
                }
            }
        }
    }

    private fun registerVolumeObserver() {
        val observer = object : ContentObserver(main) {
            override fun onChange(selfChange: Boolean) {
                schedulePublish(120L)
            }
        }
        volumeObserver = observer
        runCatching {
            context.contentResolver.registerContentObserver(Settings.System.CONTENT_URI, true, observer)
        }
    }

    private fun registerSessionsListener() {
        val manager = sessionManager ?: return
        val listener = MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
            if (!running) return@OnActiveSessionsChangedListener
            selectController(controllers.orEmpty())
            publishNow()
        }
        try {
            manager.addOnActiveSessionsChangedListener(listener, listenerComponent, main)
            sessionsListener = listener
        } catch (_: SecurityException) {
            sessionsListener = null
            publishUnavailable()
        } catch (_: RuntimeException) {
            sessionsListener = null
        }
    }

    private fun refreshSessions() {
        val manager = sessionManager
        if (manager == null) {
            publishNow()
            return
        }
        try {
            val controllers = manager.getActiveSessions(listenerComponent)
            if (sessionsListener == null) {
                registerSessionsListener()
            }
            selectController(controllers)
            publishNow(force = true)
        } catch (_: SecurityException) {
            detachController()
            publishUnavailable()
        } catch (_: RuntimeException) {
            detachController()
            publishNow()
        }
    }

    private fun selectController(controllers: List<MediaController>) {
        val candidates = controllers.mapIndexed { idx, ctrl ->
            val playing = ctrl.playbackState?.state == PlaybackState.STATE_PLAYING
            val title = ctrl.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: ctrl.metadata?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
            SessionCandidate(
                packageName = ctrl.packageName.orEmpty(),
                isPlaying = playing,
                hasMetadata = !title.isNullOrBlank(),
                index = idx,
            )
        }
        val bestIdx = selectBestSessionIndex(candidates, context.packageName)
        val chosen = controllers.getOrNull(bestIdx)
        if (chosen?.sessionToken == activeController?.sessionToken) return
        detachController()
        activeController = chosen
        chosen?.let { runCatching { it.registerCallback(controllerCallback, main) } }
    }

    private fun detachController() {
        activeController?.let { runCatching { it.unregisterCallback(controllerCallback) } }
        activeController = null
    }

    private fun schedulePublish(delayMs: Long) {
        volumeDebounceJob?.cancel()
        volumeDebounceJob = scope.launch {
            delay(delayMs)
            main.post { if (running) publishNow() }
        }
    }

    private fun publishUnavailable() {
        val (percent, muted) = currentVolume()
        val payload = JSONObject()
            .put("source", "ANDROID")
            .put("appName", "")
            .put("title", "")
            .put("artist", "")
            .put("isPlaying", false)
            .put("volumePercent", percent)
            .put("isMuted", muted)
            .put("unavailableReason", "PERMISSION_REQUIRED")
        sendIfChanged(payload, force = false)
    }

    private fun publishNow(force: Boolean = false) {
        if (!running) return
        val manager = sessionManager
        if (manager != null && sessionsListener == null) {
            try {
                val controllers = manager.getActiveSessions(listenerComponent)
                registerSessionsListener()
                selectController(controllers)
            } catch (_: SecurityException) {
                detachController()
                publishUnavailable()
                return
            } catch (_: RuntimeException) {
                // Keep volume-only state on transient failure.
            }
        }

        val controller = activeController
        val meta = controller?.metadata
        val title = (meta?.getString(MediaMetadata.METADATA_KEY_TITLE)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
            ?: "").filterNot(Char::isISOControl).trim().take(256)
        val artist = (meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
            ?: "").filterNot(Char::isISOControl).trim().take(256)
        val playing = controller?.playbackState?.state == PlaybackState.STATE_PLAYING
        val appName = controller?.packageName?.let(::friendlyAppName).orEmpty()
        val (percent, muted) = currentVolume()

        val payload = JSONObject()
            .put("source", "ANDROID")
            .put("appName", appName)
            .put("title", title)
            .put("artist", artist)
            .put("isPlaying", playing)
            .put("volumePercent", percent)
            .put("isMuted", muted)
            .put("unavailableReason", JSONObject.NULL)
        sendIfChanged(payload, force = force)
    }

    private fun sendIfChanged(payload: JSONObject, force: Boolean) {
        val encoded = payload.toString()
        if (!force && encoded == lastSentJson) return
        if (emitState(payload)) {
            lastSentJson = encoded
        }
    }

    private fun volumeBounds(): Pair<Int, Int> {
        val manager = audio ?: return 0 to 15
        val minIdx = if (Build.VERSION.SDK_INT >= 28) {
            runCatching { manager.getStreamMinVolume(AudioManager.STREAM_MUSIC) }.getOrDefault(0)
        } else {
            0
        }
        val maxIdx = runCatching { manager.getStreamMaxVolume(AudioManager.STREAM_MUSIC) }
            .getOrDefault(15)
            .coerceAtLeast(minIdx + 1)
        return minIdx to maxIdx
    }

    private fun currentVolume(): Pair<Int, Boolean> {
        val manager = audio ?: return 0 to false
        val (minIdx, maxIdx) = volumeBounds()
        val current = runCatching { manager.getStreamVolume(AudioManager.STREAM_MUSIC) }.getOrDefault(minIdx)
        val percent = volumeIndexToPercent(current, minIdx, maxIdx)
        val muted = runCatching { manager.isStreamMute(AudioManager.STREAM_MUSIC) }.getOrDefault(false) || current <= minIdx
        return percent to muted
    }

    private fun dispatchMediaKey(keyCode: Int) {
        val manager = audio ?: return
        runCatching {
            manager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
            manager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
        }
    }

    private fun friendlyAppName(packageName: String): String =
        appLabelCache.getOrPut(packageName) {
            runCatching {
                val info = context.packageManager.getApplicationInfo(packageName, 0)
                context.packageManager.getApplicationLabel(info).toString()
            }.getOrDefault(packageName.substringAfterLast('.'))
                .filterNot(Char::isISOControl)
                .trim()
                .take(48)
        }
}
