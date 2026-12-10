package com.vaultlan.app

import com.vaultlan.app.network.WebLinks
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WebLinksTest {
    @Test fun requiresAnHttpAuthority() {
        listOf("file:///etc/passwd", "javascript:alert(1)", "cmd://shell", "data:text/html,a",
            "https:example.org", "https:///example.org", "https://user@example.org", "https://bad host",
        ).forEach { assertNull(it, WebLinks.parse(it)) }
        assertEquals("https://example.org/a?q=1", WebLinks.parse("https://example.org/a?q=1"))
        assertEquals("https://example.org/watch?v=123", WebLinks.find("Watch (https://example.org/watch?v=123)."))
    }
}
