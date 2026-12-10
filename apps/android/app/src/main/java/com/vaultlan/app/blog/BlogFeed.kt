package com.vaultlan.app.blog

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URI
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.time.Instant

internal const val FEED_LIMIT = 256 * 1024
internal val feedLanguages = setOf("en", "pt", "es")

internal fun siteUrl(raw: String): URI? = runCatching {
    require(raw.length <= 2048 && '\\' !in raw && raw.none(Char::isISOControl))
    URI(raw).takeIf {
        it.scheme.equals("https", true) && it.host.equals("vaultlan.com", true) &&
            it.rawUserInfo == null && it.port in listOf(-1, 443)
    }
}.getOrNull()

internal data class BlogPost(
    val id: String,
    val title: String,
    val excerpt: String,
    val category: String,
    val publishedAt: Instant,
    val url: String,
) {
    fun json() = JSONObject().put("id", id).put("title", title).put("excerpt", excerpt)
        .put("category", category).put("publishedAt", publishedAt.toString()).put("url", url)
}

internal data class BlogFeed(val updatedAt: Instant, val latestPostId: String?, val posts: List<BlogPost>) {
    fun json() = JSONObject().put("updatedAt", updatedAt.toString())
        .put("latestPostId", latestPostId ?: JSONObject.NULL).put("posts", JSONArray(posts.map(BlogPost::json)))

    companion object {
        fun parse(data: JSONObject): BlogFeed? = runCatching {
            val updated = Instant.parse(data.getString("updatedAt"))
            val latest = if (data.isNull("latestPostId")) null else data.getString("latestPostId")
            val array = data.getJSONArray("posts")
            require(array.length() <= 100)
            val posts = List(array.length()) { index ->
                val item = array.getJSONObject(index)
                val id = item.getString("id").also { require(it.isNotBlank() && it.length <= 160) }
                val title = item.getString("title").also { require(it.isNotBlank() && it.length <= 400) }
                val excerpt = item.getString("excerpt").also { require(it.length <= 2000) }
                val category = item.getString("category").also { require(it.length <= 120) }
                val date = Instant.parse(item.getString("publishedAt"))
                val link = requireNotNull(siteUrl(item.getString("url")))
                BlogPost(id, title, excerpt, category, date, link.toString())
            }.sortedByDescending(BlogPost::publishedAt)
            require(posts.distinctBy(BlogPost::id).size == posts.size)
            require(if (latest == null) posts.isEmpty() else posts.any { it.id == latest })
            BlogFeed(updated, latest, posts)
        }.getOrNull()
    }
}

internal data class Issue(
    val feed: BlogFeed? = null,
    val lastSeenPostId: String? = null,
    val offline: Boolean = true,
) {
    val unread get() = feed?.latestPostId?.let { it != lastSeenPostId } ?: false
    fun refreshed(response: BlogFeed?) = if (response == null) copy(offline = true)
        else copy(feed = response, offline = false)

    fun notice(response: BlogFeed?) = response?.latestPostId
        ?.takeIf { it != feed?.latestPostId && it != lastSeenPostId }
        ?.let { id -> response.posts.firstOrNull { it.id == id } }
}

internal data class FeedCache(
    val attemptedAt: Long? = null,
    val notify: Boolean = false,
    val issues: Map<String, Issue> = emptyMap(),
) {
    fun due(now: Long) = attemptedAt?.let { now >= it && now - it >= 86_400 } ?: true
    fun issue(language: String) = issues[language] ?: Issue()
    fun withIssue(language: String, issue: Issue) = copy(issues = issues + (language to issue))

    fun json() = JSONObject().put("attemptedAt", attemptedAt ?: JSONObject.NULL).put("notify", notify)
        .put("issues", JSONObject(issues.mapValues { (_, value) ->
            JSONObject().put("feed", value.feed?.json() ?: JSONObject.NULL)
                .put("lastSeenPostId", value.lastSeenPostId ?: JSONObject.NULL).put("offline", value.offline)
        }))

    companion object {
        fun parse(data: JSONObject): FeedCache {
            val issues = data.optJSONObject("issues")
            val entries = feedLanguages.mapNotNull { language ->
                val value = issues?.optJSONObject(language) ?: return@mapNotNull null
                val feed = value.optJSONObject("feed")?.let(BlogFeed::parse)
                val seen = value.optString("lastSeenPostId", "").takeIf { !value.isNull("lastSeenPostId") }
                language to Issue(feed, seen, feed == null || value.optBoolean("offline", true))
            }.toMap()
            return FeedCache(data.optLong("attemptedAt", -1).takeIf { it >= 0 }, data.optBoolean("notify"), entries)
        }
    }
}

internal class FeedFile(private val file: File) {
    fun load(): FeedCache = runCatching {
        require(file.length() <= FEED_LIMIT * 4L)
        FeedCache.parse(JSONObject(file.readText()))
    }.getOrDefault(FeedCache())

    fun save(cache: FeedCache) {
        val temporary = File.createTempFile("feed-", ".tmp", file.parentFile)
        try {
            temporary.outputStream().use { stream ->
                stream.write(cache.json().toString().encodeToByteArray())
                stream.fd.sync()
            }
            Files.move(temporary.toPath(), file.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            temporary.delete()
        }
    }
}
