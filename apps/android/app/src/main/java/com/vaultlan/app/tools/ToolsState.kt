package com.vaultlan.app.tools

import org.json.JSONObject

data class ScanCaptureRequest(
    val requestId: String,
    val mode: String,
    val copyToClipboard: Boolean,
)

data class BarcodeScanRequest(
    val requestId: String,
)

data class TeleprompterData(
    val title: String,
    val script: String,
    val fontSizeSp: Int,
    val autoScrollSpeed: Int,
)

data class SystemStatsSample(
    val cpuPercent: Float,
    val ramUsedBytes: Long,
    val ramTotalBytes: Long,
    val uptimeSec: Long,
    val hostname: String,
)

data class CustomMacroItem(
    val id: String,
    val label: String,
    val icon: String,
    val modifiers: List<String>,
    val key: String,
) {
    fun comboLabel(): String {
        val formattedMods = modifiers.map { mod ->
            when (mod.uppercase()) {
                "CTRL" -> "Ctrl"
                "SHIFT" -> "Shift"
                "ALT" -> "Alt"
                "WIN" -> "Win"
                else -> mod
            }
        }
        return (formattedMods + key.replace("_", " ")).joinToString(" + ")
    }
}

internal fun parseScanCaptureRequest(json: JSONObject): ScanCaptureRequest? {
    val requestId = json.optString("requestId").trim()
    if (requestId.isEmpty()) return null
    val rawMode = json.optString("mode", "DOCUMENT").uppercase()
    val mode = if (rawMode == "PHOTO") "PHOTO" else "DOCUMENT"
    val copy = json.optBoolean("copyToClipboard", true)
    return ScanCaptureRequest(requestId, mode, copy)
}

internal fun parseBarcodeScanRequest(json: JSONObject): BarcodeScanRequest? {
    val requestId = json.optString("requestId").trim()
    if (requestId.isEmpty()) return null
    return BarcodeScanRequest(requestId)
}

internal fun parseTeleprompter(json: JSONObject): TeleprompterData {
    val title = json.optString("title", "").trim().take(120)
    val script = json.optString("script", "").take(12_000)
    val fontSizeSp = json.optInt("fontSizeSp", 24).coerceIn(18, 36)
    val speed = json.optInt("autoScrollSpeed", 2).coerceIn(1, 5)
    return TeleprompterData(title, script, fontSizeSp, speed)
}

internal fun parseSystemStats(json: JSONObject): SystemStatsSample {
    val cpu = json.optDouble("cpuPercent", 0.0).toFloat().coerceIn(0f, 100f)
    val ramUsed = json.optLong("ramUsedBytes", 0L).coerceAtLeast(0L)
    val ramTotal = json.optLong("ramTotalBytes", 0L).coerceAtLeast(0L)
    val uptime = json.optLong("uptimeSec", 0L).coerceAtLeast(0L)
    val host = json.optString("hostname", "").trim().take(96)
    return SystemStatsSample(cpu, ramUsed, ramTotal, uptime, host)
}

internal fun parseCustomMacros(json: JSONObject): List<CustomMacroItem> {
    val arr = json.optJSONArray("macros") ?: return emptyList()
    return buildList {
        val count = arr.length().coerceAtMost(8)
        for (i in 0 until count) {
            val item = arr.optJSONObject(i) ?: continue
            val id = item.optString("id").trim()
            val label = item.optString("label").trim()
            val key = item.optString("key").trim()
            if (id.isEmpty() || label.isEmpty() || key.isEmpty()) continue
            val icon = item.optString("icon", "spark").trim().lowercase()
            val modArray = item.optJSONArray("modifiers")
            val modifiers = buildList {
                if (modArray != null) {
                    for (m in 0 until modArray.length().coerceAtMost(4)) {
                        val value = modArray.optString(m).trim()
                        if (value.isNotEmpty()) add(value)
                    }
                }
            }
            add(CustomMacroItem(id, label, icon, modifiers, key))
        }
    }
}

internal fun normalizeBarcodeFormat(zxingName: String): String = when (zxingName.uppercase()) {
    "QR_CODE" -> "QR_CODE"
    "ITF" -> "ITF"
    "EAN_13" -> "EAN_13"
    "CODE_128" -> "CODE_128"
    else -> "OTHER"
}

internal fun formatUptime(seconds: Long): String {
    val safe = seconds.coerceAtLeast(0L)
    val days = safe / 86_400L
    val hours = (safe % 86_400L) / 3_600L
    val minutes = (safe % 3_600L) / 60L
    return when {
        days > 0 -> "${days}d ${hours}h ${minutes}m"
        hours > 0 -> "${hours}h ${minutes}m"
        else -> "${minutes}m"
    }
}
