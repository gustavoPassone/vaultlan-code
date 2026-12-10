package com.vaultlan.app

import com.vaultlan.app.transfer.TransferRules as Rules
import org.junit.Assert.*
import org.junit.Test

class TransferRulesTest {
    @Test fun namesStayInsideDownloads() {
        assertEquals("evil.exe", Rules.name("../../evil.exe"))
        assertEquals("_CON.txt", Rules.name("..\\..\\CON.txt"))
        assertEquals("_LPT²", Rules.name("LPT². "))
        assertEquals("file", Rules.name(" /.."))
        assertEquals("arquivo (1).ext", Rules.collision("arquivo.ext", 1))
        assertEquals("clean.txt", Rules.name("clean:\u0000.txt"))
    }

    @Test fun chunksAndProgressUseCommittedBytes() {
        assertEquals(19, Rules.count(Rules.CHUNK, Rules.CHUNK + 19))
        assertNull(Rules.count(Rules.CHUNK + 1, Rules.CHUNK + 19))
        assertTrue(Rules.validOffset(0, 0))
        assertEquals(.5f, Rules.progress(50, 100))
        assertEquals(1f, Rules.progress(101, 100))
        assertFalse(Rules.fits(1050, 1000))
        assertTrue(Rules.fits(651, 1000, 400))
    }
}
