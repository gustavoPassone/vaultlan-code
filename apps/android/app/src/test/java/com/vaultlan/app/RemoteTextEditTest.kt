package com.vaultlan.app

import com.vaultlan.app.ui.remoteTextEdit
import org.junit.Assert.assertEquals
import org.junit.Test

class RemoteTextEditTest {
    @Test fun mirrorsCompositionAndReplacesOnlyTheChangedSuffix() {
        assertEquals("cafe", remoteTextEdit("", "cafe", false))
        assertEquals("\bé", remoteTextEdit("cafe", "café", false))
        assertEquals("", remoteTextEdit("café", "café", false))
        assertEquals("\b\b\bção", remoteTextEdit("café acao", "café ação", false))
        assertEquals("\b\bño", remoteTextEdit("nino", "niño", false))
    }

    @Test fun backspaceHandlesEmptyFieldsAndSupplementaryCharacters() {
        val supplementary = String(Character.toChars(0x10400))
        assertEquals("\b", remoteTextEdit(supplementary, "", false))
        assertEquals("\b", remoteTextEdit("", "", true))
        assertEquals("a", remoteTextEdit("", "a", true))
    }
}
