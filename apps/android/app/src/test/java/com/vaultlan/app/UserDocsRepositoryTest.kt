package com.vaultlan.app

import com.vaultlan.app.docs.UserDocsRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class UserDocsRepositoryTest {
    @Test
    fun parsesAllMasterGuidesAcrossLocales() {
        val candidates = listOf(
            File("../../../docs/USER_DOCS.json"),
            File("../../docs/USER_DOCS.json"),
            File("../docs/USER_DOCS.json"),
            File("docs/USER_DOCS.json"),
        )
        val masterFile = candidates.firstOrNull { it.exists() }
            ?: error("Could not locate master docs/USER_DOCS.json from ${File(".").absolutePath}")
        val raw = masterFile.readText(Charsets.UTF_8)

        for (lang in listOf("en", "pt", "es")) {
            val guides = UserDocsRepository.parseGuides(raw, lang)
            assertEquals("Expected 8 guides for $lang", 8, guides.size)
            assertTrue("Expected specialist-tools guide for $lang", guides.any { it.slug == "specialist-tools" })
            guides.forEach { guide ->
                assertTrue("Title blank for ${guide.slug}/$lang", guide.title.isNotBlank())
                assertTrue("Description blank for ${guide.slug}/$lang", guide.description.isNotBlank())
                assertTrue("Sections empty for ${guide.slug}/$lang", guide.sections.isNotEmpty())
                assertTrue("Tip blank for ${guide.slug}/$lang", guide.tip.isNotBlank())
            }
        }
    }
}
