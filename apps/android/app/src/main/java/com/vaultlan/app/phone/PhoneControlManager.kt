package com.vaultlan.app.phone

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.database.ContentObserver
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import kotlin.math.roundToInt

private val DIAL_REGEX = Regex("^[0-9+\\-() ]{3,24}$")
private val ALLOWED_APP_KEYS = setOf("CAMERA", "WHATSAPP", "SPOTIFY", "BROWSER", "SETTINGS")

internal fun isValidDialNumber(raw: String): Boolean {
    val trimmed = raw.trim()
    if (!DIAL_REGEX.matches(trimmed)) return false
    return trimmed.count { it in '0'..'9' } >= 3
}

internal fun sanitizeDialNumber(raw: String): String =
    raw.trim().filter { it in '0'..'9' || it == '+' }

internal fun isAllowedPhoneAppKey(key: String): Boolean = key in ALLOWED_APP_KEYS

internal fun brightnessRawToPercent(raw: Int): Int =
    ((raw.coerceIn(0, 255) / 255f) * 100f).roundToInt().coerceIn(5, 100)

internal fun percentToBrightnessRaw(percent: Int): Int =
    ((percent.coerceIn(5, 100) / 100f) * 255f).roundToInt().coerceIn(13, 255)

internal class PhoneControlManager(
    private val context: Context,
    private val scope: CoroutineScope,
    private val emitState: (JSONObject) -> Boolean,
) {
    private val main = Handler(Looper.getMainLooper())
    private val audio = context.getSystemService(AudioManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val cameras = context.getSystemService(CameraManager::class.java)
    private val power = context.getSystemService(PowerManager::class.java)

    @Volatile private var running = false
    @Volatile private var flashlightOn = false
    @Volatile private var keepScreenOn = false
    @Volatile private var ringing = false
    @Volatile private var torchCameraId: String? = null
    @Volatile private var lastSentJson: String? = null

    private var wakeLock: PowerManager.WakeLock? = null
    private var brightnessObserver: ContentObserver? = null
    private var receiverRegistered = false
    private var publishDebounce: Job? = null

    private val torchCallback = object : CameraManager.TorchCallback() {
        override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
            if (torchCameraId == null || cameraId == torchCameraId) {
                flashlightOn = enabled
                publishNow()
            }
        }

        override fun onTorchModeUnavailable(cameraId: String) {
            if (cameraId == torchCameraId && flashlightOn) {
                flashlightOn = false
                publishNow()
            }
        }
    }

    private val systemReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (running) publishNow()
        }
    }

    fun start(isRinging: Boolean) {
        if (running) return
        running = true
        ringing = isRinging
        lastSentJson = null
        main.post {
            if (!running) return@post
            torchCameraId = findFlashCameraId()
            runCatching { cameras?.registerTorchCallback(torchCallback, main) }
            registerReceivers()
            registerBrightnessObserver()
            publishNow(force = true)
        }
    }

    fun stop() {
        if (!running) return
        running = false
        publishDebounce?.cancel()
        publishDebounce = null
        lastSentJson = null
        main.post {
            releaseKeepScreenOn()
            runCatching { cameras?.unregisterTorchCallback(torchCallback) }
            if (receiverRegistered) {
                runCatching { context.unregisterReceiver(systemReceiver) }
                receiverRegistered = false
            }
            brightnessObserver?.let { observer ->
                runCatching { context.contentResolver.unregisterContentObserver(observer) }
            }
            brightnessObserver = null
        }
    }

    fun setRinging(active: Boolean) {
        if (ringing != active) {
            ringing = active
            if (running) main.post { publishNow() }
        }
    }

    fun applyCommand(payload: JSONObject) {
        if (!running) return
        val action = payload.optString("action")
        main.post {
            if (!running) return@post
            when (action) {
                "SET_RINGER_MODE" -> applyRingerMode(payload.optString("ringerMode"))
                "SET_DND" -> applyDnd(payload.optBoolean("enabled", false))
                "TOGGLE_FLASHLIGHT" -> applyFlashlight(payload.optBoolean("enabled", false))
                "SET_BRIGHTNESS" -> applyBrightness(payload.optInt("percent", -1))
                "SET_KEEP_SCREEN_ON" -> applyKeepScreenOn(payload.optBoolean("enabled", false))
                "DIAL_NUMBER" -> applyDialNumber(payload.optString("phoneNumber"))
                "OPEN_PHONE_APP" -> applyOpenPhoneApp(payload.optString("appKey"))
            }
        }
    }

    private fun applyRingerMode(mode: String) {
        val manager = audio ?: return
        val target = when (mode) {
            "NORMAL" -> AudioManager.RINGER_MODE_NORMAL
            "VIBRATE" -> AudioManager.RINGER_MODE_VIBRATE
            "SILENT" -> AudioManager.RINGER_MODE_SILENT
            else -> return
        }
        if (target == AudioManager.RINGER_MODE_SILENT && !canModifyDnd()) {
            publishNow(force = true)
            return
        }
        runCatching { manager.ringerMode = target }
        publishNow(force = true)
    }

    private fun applyDnd(enabled: Boolean) {
        val manager = notifications ?: return
        if (!canModifyDnd()) {
            publishNow(force = true)
            return
        }
        val filter = if (enabled) {
            NotificationManager.INTERRUPTION_FILTER_PRIORITY
        } else {
            NotificationManager.INTERRUPTION_FILTER_ALL
        }
        runCatching { manager.setInterruptionFilter(filter) }
        publishNow(force = true)
    }

    private fun applyFlashlight(enabled: Boolean) {
        val manager = cameras ?: return
        val id = torchCameraId ?: findFlashCameraId().also { torchCameraId = it } ?: return
        if (runCatching { manager.setTorchMode(id, enabled) }.isSuccess) {
            flashlightOn = enabled
        }
        publishNow(force = true)
    }

    private fun applyBrightness(percent: Int) {
        if (percent !in 5..100) return
        if (!canModifyBrightness()) {
            publishNow(force = true)
            return
        }
        val raw = percentToBrightnessRaw(percent)
        runCatching {
            Settings.System.putInt(
                context.contentResolver,
                Settings.System.SCREEN_BRIGHTNESS_MODE,
                Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL,
            )
            Settings.System.putInt(
                context.contentResolver,
                Settings.System.SCREEN_BRIGHTNESS,
                raw,
            )
        }
        publishNow(force = true)
    }

    @Suppress("DEPRECATION")
    private fun applyKeepScreenOn(enabled: Boolean) {
        if (enabled) {
            releaseKeepScreenOn()
            val lock = runCatching {
                power?.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ON_AFTER_RELEASE,
                    "vaultlan:keep_screen_on",
                )
            }.getOrNull()
            if (lock != null && runCatching {
                    lock.setReferenceCounted(false)
                    lock.acquire(30 * 60 * 1000L) // Auto-releases after 30m max safety cap
                }.isSuccess
            ) {
                wakeLock = lock
                keepScreenOn = true
            }
        } else {
            releaseKeepScreenOn()
        }
        publishNow(force = true)
    }

    private fun releaseKeepScreenOn() {
        wakeLock?.let { lock ->
            if (lock.isHeld) runCatching { lock.release() }
        }
        wakeLock = null
        keepScreenOn = false
    }

    private fun applyDialNumber(rawNumber: String) {
        if (!isValidDialNumber(rawNumber)) return
        val sanitized = sanitizeDialNumber(rawNumber)
        if (sanitized.length < 3) return
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$sanitized"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }

    private fun applyOpenPhoneApp(appKey: String) {
        if (!isAllowedPhoneAppKey(appKey)) return
        if (appKey == "BROWSER") {
            val selector = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (runCatching { context.startActivity(selector) }.isSuccess) return
            val fallback = Intent(Intent.ACTION_VIEW, Uri.parse("https://vaultlan.com"))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { context.startActivity(fallback) }
            return
        }
        val intent: Intent? = when (appKey) {
            "CAMERA" -> Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
            "WHATSAPP" -> context.packageManager.getLaunchIntentForPackage("com.whatsapp")
                ?: context.packageManager.getLaunchIntentForPackage("com.whatsapp.w4b")
            "SPOTIFY" -> context.packageManager.getLaunchIntentForPackage("com.spotify.music")
            "SETTINGS" -> Intent(Settings.ACTION_SETTINGS)
            else -> null
        }
        intent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let { launch ->
            runCatching { context.startActivity(launch) }
        }
    }

    private fun findFlashCameraId(): String? {
        val manager = cameras ?: return null
        return runCatching {
            manager.cameraIdList.firstOrNull { id ->
                val chars = manager.getCameraCharacteristics(id)
                val hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
                val backFacing = chars.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
                hasFlash && backFacing
            } ?: manager.cameraIdList.firstOrNull { id ->
                manager.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            }
        }.getOrNull()
    }

    private fun registerReceivers() {
        val filter = IntentFilter().apply {
            addAction(AudioManager.RINGER_MODE_CHANGED_ACTION)
            addAction(NotificationManager.ACTION_INTERRUPTION_FILTER_CHANGED)
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= 33) {
                context.registerReceiver(systemReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                context.registerReceiver(systemReceiver, filter)
            }
            receiverRegistered = true
        }
    }

    private fun registerBrightnessObserver() {
        val observer = object : ContentObserver(main) {
            override fun onChange(selfChange: Boolean) {
                publishDebounce?.cancel()
                publishDebounce = scope.launch {
                    delay(150L)
                    main.post { if (running) publishNow() }
                }
            }
        }
        brightnessObserver = observer
        runCatching {
            context.contentResolver.registerContentObserver(
                Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS),
                false,
                observer,
            )
        }
    }

    private fun canModifyDnd(): Boolean =
        runCatching { notifications?.isNotificationPolicyAccessGranted == true }.getOrDefault(false)

    private fun canModifyBrightness(): Boolean =
        runCatching { Settings.System.canWrite(context) }.getOrDefault(false)

    private fun currentRingerMode(): String = when (audio?.ringerMode) {
        AudioManager.RINGER_MODE_VIBRATE -> "VIBRATE"
        AudioManager.RINGER_MODE_SILENT -> "SILENT"
        else -> "NORMAL"
    }

    private fun currentDndEnabled(): Boolean {
        val filter = runCatching { notifications?.currentInterruptionFilter }
            .getOrDefault(NotificationManager.INTERRUPTION_FILTER_ALL)
        return filter != null &&
            filter != NotificationManager.INTERRUPTION_FILTER_ALL &&
            filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
    }

    private fun currentBrightnessPercent(): Int {
        val raw = runCatching {
            Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 153)
        }.getOrDefault(153)
        return brightnessRawToPercent(raw)
    }

    private fun publishNow(force: Boolean = false) {
        if (!running) return
        val payload = JSONObject()
            .put("ringerMode", currentRingerMode())
            .put("dndEnabled", currentDndEnabled())
            .put("flashlightOn", flashlightOn)
            .put("brightnessPercent", currentBrightnessPercent())
            .put("keepScreenOn", keepScreenOn)
            .put("canModifyDnd", canModifyDnd())
            .put("canModifyBrightness", canModifyBrightness())
            .put("isRinging", ringing)
        val encoded = payload.toString()
        if (!force && encoded == lastSentJson) return
        if (emitState(payload)) {
            lastSentJson = encoded
        }
    }
}
