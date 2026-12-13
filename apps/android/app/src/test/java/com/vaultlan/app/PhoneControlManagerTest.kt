package com.vaultlan.app

import com.vaultlan.app.phone.brightnessRawToPercent
import com.vaultlan.app.phone.isAllowedPhoneAppKey
import com.vaultlan.app.phone.isValidDialNumber
import com.vaultlan.app.phone.percentToBrightnessRaw
import com.vaultlan.app.phone.sanitizeDialNumber
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneControlManagerTest {
    @Test
    fun dialNumberRejectsMaliciousAndInvalidInputs() {
        assertTrue(isValidDialNumber("+55 11 99999-8888"))
        assertTrue(isValidDialNumber("(11) 3000-1234"))
        assertTrue(isValidDialNumber("190"))
        assertEquals("+5511999998888", sanitizeDialNumber("+55 11 99999-8888"))

        assertFalse(isValidDialNumber("12"))
        assertFalse(isValidDialNumber("tel:190"))
        assertFalse(isValidDialNumber("190;DROP"))
        assertFalse(isValidDialNumber("+++---"))
        assertFalse(isValidDialNumber("1234567890123456789012345"))
    }

    @Test
    fun appLauncherEnforcesStrictAllowlist() {
        for (key in listOf("CAMERA", "WHATSAPP", "SPOTIFY", "BROWSER", "SETTINGS")) {
            assertTrue("Expected $key allowed", isAllowedPhoneAppKey(key))
        }
        for (bad in listOf("com.android.shell", "TERMUX", "SHELL", "")) {
            assertFalse("Expected $bad rejected", isAllowedPhoneAppKey(bad))
        }
    }

    @Test
    fun brightnessConversionsStayWithinSafeBounds() {
        assertEquals(5, brightnessRawToPercent(0))
        assertEquals(100, brightnessRawToPercent(255))
        assertEquals(13, percentToBrightnessRaw(5))
        assertEquals(255, percentToBrightnessRaw(100))
    }
}
