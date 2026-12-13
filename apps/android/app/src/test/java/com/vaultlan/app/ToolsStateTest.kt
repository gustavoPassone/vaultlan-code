package com.vaultlan.app

import com.vaultlan.app.tools.formatUptime
import com.vaultlan.app.tools.normalizeBarcodeFormat
import com.vaultlan.app.tools.parseCustomMacros
import com.vaultlan.app.tools.parseScanCaptureRequest
import com.vaultlan.app.tools.parseSystemStats
import com.vaultlan.app.tools.parseTeleprompter
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ToolsStateTest {
    @Test
    fun normalizesBarcodeFormatsIncludingBoletoItf() {
        assertEquals("QR_CODE", normalizeBarcodeFormat("QR_CODE"))
        assertEquals("ITF", normalizeBarcodeFormat("ITF"))
        assertEquals("EAN_13", normalizeBarcodeFormat("EAN_13"))
        assertEquals("CODE_128", normalizeBarcodeFormat("CODE_128"))
        assertEquals("OTHER", normalizeBarcodeFormat("PDF_417"))
        assertEquals("OTHER", normalizeBarcodeFormat("EAN_8"))
    }

    @Test
    fun parsesScanTeleprompterStatsAndCapsCustomMacrosAtEight() {
        val scan = parseScanCaptureRequest(
            JSONObject().put("requestId", "req-1").put("mode", "DOCUMENT").put("copyToClipboard", true),
        )
        assertNotNull(scan)
        assertEquals("DOCUMENT", scan?.mode)
        assertNull(parseScanCaptureRequest(JSONObject()))

        val tp = parseTeleprompter(
            JSONObject().put("title", "Demo").put("script", "Line 1").put("fontSizeSp", 99).put("autoScrollSpeed", 0),
        )
        assertEquals(36, tp.fontSizeSp)
        assertEquals(1, tp.autoScrollSpeed)

        val stats = parseSystemStats(
            JSONObject()
                .put("cpuPercent", 142.0)
                .put("ramUsedBytes", 8_000_000_000L)
                .put("ramTotalBytes", 16_000_000_000L)
                .put("uptimeSec", 90061L)
                .put("hostname", "Workstation"),
        )
        assertEquals(100f, stats.cpuPercent, 0.01f)
        assertEquals("1d 1h 1m", formatUptime(stats.uptimeSec))

        val array = JSONArray()
        for (i in 0..10) {
            array.put(
                JSONObject()
                    .put("id", "id-$i")
                    .put("label", "Macro $i")
                    .put("icon", "record")
                    .put("modifiers", JSONArray(listOf("CTRL", "ALT")))
                    .put("key", "R"),
            )
        }
        val parsed = parseCustomMacros(JSONObject().put("macros", array))
        assertEquals(8, parsed.size)
        assertEquals("Ctrl + Alt + R", parsed.first().comboLabel())
    }
}
