package com.vaultlan.app

import com.vaultlan.app.media.SessionCandidate
import com.vaultlan.app.media.percentToVolumeIndex
import com.vaultlan.app.media.selectBestSessionIndex
import com.vaultlan.app.media.shouldAcceptDesktopMediaState
import com.vaultlan.app.media.shouldExecuteAndroidMediaCommand
import com.vaultlan.app.media.volumeIndexToPercent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AndroidMediaBridgeTest {
    @Test
    fun mediaCommandAntiLoopOnlyExecutesAndroidTarget() {
        assertTrue(shouldExecuteAndroidMediaCommand("ANDROID"))
        assertFalse(shouldExecuteAndroidMediaCommand("DESKTOP"))
        assertFalse(shouldExecuteAndroidMediaCommand(""))
        assertFalse(shouldExecuteAndroidMediaCommand(null))
    }

    @Test
    fun mediaStateAntiLoopOnlyAcceptsDesktopSource() {
        assertTrue(shouldAcceptDesktopMediaState("DESKTOP"))
        assertTrue(shouldAcceptDesktopMediaState(""))
        assertTrue(shouldAcceptDesktopMediaState(null))
        assertFalse(shouldAcceptDesktopMediaState("ANDROID"))
    }

    @Test
    fun selectsPlayingSessionOverPausedAndIgnoresSelf() {
        val self = "com.vaultlan.app"
        val playing = listOf(
            SessionCandidate(self, isPlaying = true, hasMetadata = true, index = 0),
            SessionCandidate("com.youtube", isPlaying = false, hasMetadata = true, index = 1),
            SessionCandidate("com.spotify.music", isPlaying = true, hasMetadata = true, index = 2),
        )
        assertEquals(2, selectBestSessionIndex(playing, self))

        val fallback = listOf(
            SessionCandidate(self, isPlaying = true, hasMetadata = true, index = 0),
            SessionCandidate("com.idle.app", isPlaying = false, hasMetadata = false, index = 1),
            SessionCandidate("com.spotify.music", isPlaying = false, hasMetadata = true, index = 2),
        )
        assertEquals(2, selectBestSessionIndex(fallback, self))
    }

    @Test
    fun volumeStepConversionHandlesBoundsCleanly() {
        assertEquals(0, volumeIndexToPercent(0, 0, 15))
        assertEquals(100, volumeIndexToPercent(15, 0, 15))
        assertEquals(53, volumeIndexToPercent(8, 0, 15))
        assertEquals(0, percentToVolumeIndex(0, 0, 15))
        assertEquals(15, percentToVolumeIndex(100, 0, 15))
        assertEquals(8, percentToVolumeIndex(53, 0, 15))
        // Non-zero minimum index (e.g. min=1, max=15)
        assertEquals(1, percentToVolumeIndex(0, 1, 15))
        assertEquals(15, percentToVolumeIndex(100, 1, 15))
        assertEquals(0, volumeIndexToPercent(1, 1, 15))
    }
}
