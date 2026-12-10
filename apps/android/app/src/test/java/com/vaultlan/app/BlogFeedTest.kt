package com.vaultlan.app

import com.vaultlan.app.blog.BlogFeed
import com.vaultlan.app.blog.FeedCache
import com.vaultlan.app.blog.FeedFile
import com.vaultlan.app.blog.Issue
import com.vaultlan.app.blog.siteUrl
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class BlogFeedTest {
    @get:Rule val folder = TemporaryFolder()

    @Test fun parsesFeedAndRequiresAValidLatestPost() {
        val feed = BlogFeed.parse(fixture())
        assertEquals("wifi", feed?.latestPostId)
        assertEquals("https://vaultlan.com/en/blog/wifi", feed?.posts?.single()?.url)
        assertNull(BlogFeed.parse(fixture().put("latestPostId", "missing")))
        assertNull(BlogFeed.parse(fixture().put("updatedAt", "invalid")))
        assertNotNull(BlogFeed.parse(JSONObject("""{"updatedAt":"2026-12-08T17:00:00Z","latestPostId":null,"posts":[]}""")))
    }

    @Test fun offlineRefreshPersistsTheValidFeedAndUnreadState() {
        val file = FeedFile(File(folder.root, "feed.json"))
        val issue = Issue().refreshed(BlogFeed.parse(fixture()))
        assertTrue(issue.unread)
        val cache = FeedCache(attemptedAt = 100L).withIssue("en", issue.copy(lastSeenPostId = "wifi").refreshed(null))
        file.save(cache)
        val restored = file.load()
        assertTrue(restored.issue("en").offline)
        assertEquals("wifi", restored.issue("en").feed?.latestPostId)
        assertFalse(restored.issue("en").unread)
        assertNull(restored.issue("es").feed)
        assertFalse(restored.due(86_499))
        assertTrue(restored.due(86_500))
    }

    @Test fun opensOnlyHttpsOnTheVaultLanHost() {
        assertNotNull(siteUrl("https://vaultlan.com/pt/docs/getting-started"))
        for (url in listOf("http://vaultlan.com", "https://vaultlan.com.evil.test", "https://user@vaultlan.com",
            "https://vaultlan.com:9999", "https://evil.test/vaultlan.com")) {
            assertNull(url, siteUrl(url))
        }
    }

    private fun fixture() = JSONObject(
        """{"updatedAt":"2026-12-08T17:00:00Z","latestPostId":"wifi","posts":[{"id":"wifi","title":"Editorial fixture","excerpt":"Fixture for tests","category":"Security","publishedAt":"2026-12-08T12:00:00Z","url":"https://vaultlan.com/en/blog/wifi","coverUrl":"https://cdn.vaultlan.com/posts/wifi.webp"}]}"""
    )
}
