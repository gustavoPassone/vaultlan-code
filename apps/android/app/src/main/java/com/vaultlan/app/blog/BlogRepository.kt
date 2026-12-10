package com.vaultlan.app.blog

import android.content.Context
import com.vaultlan.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.Proxy
import java.time.Instant
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

internal data class BlogSnapshot(val issue: Issue, val notify: Boolean)
internal data class BlogUpdate(val snapshot: BlogSnapshot, val notice: BlogPost?)

internal class BlogRepository(context: Context) {
    private val file = FeedFile(File(context.filesDir, "blog_feed_cache.json"))
    private val stateLock = Mutex()
    private val requestLock = Mutex()
    private var cache: FeedCache? = null
    private val client = OkHttpClient.Builder()
        .proxy(Proxy.NO_PROXY)
        .followRedirects(false)
        .followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .callTimeout(8, TimeUnit.SECONDS)
        .addNetworkInterceptor { chain ->
            val attempt = chain.request().tag(AtomicBoolean::class.java)
            if (attempt?.compareAndSet(false, true) != true) throw IOException("Repeated feed request")
            chain.proceed(chain.request())
        }.build()

    private fun cached() = cache ?: file.load().also { cache = it }
    private fun FeedCache.snapshot(language: String) = BlogSnapshot(issue(language), notify)

    private suspend fun <T> access(block: () -> T): T =
        withContext(Dispatchers.IO) { stateLock.withLock { block() } }

    private fun save(next: FeedCache) {
        file.save(next)
        cache = next
    }

    suspend fun view(language: String) = access { cached().snapshot(language) }

    suspend fun refresh(language: String, manual: Boolean): BlogUpdate = requestLock.withLock {
        val skipped = access {
            val current = cached()
            val now = Instant.now().epochSecond
            if (!manual && !current.due(now)) current.snapshot(language)
            else { save(current.copy(attemptedAt = now)); null }
        }
        if (skipped != null) return@withLock BlogUpdate(skipped, null)
        val response = withContext(Dispatchers.IO) { fetch(language) }
        access {
            val current = cached()
            val previous = current.issue(language)
            val next = current.withIssue(language, previous.refreshed(response))
            save(next)
            BlogUpdate(next.snapshot(language), if (next.notify) previous.notice(response) else null)
        }
    }

    suspend fun markRead(language: String, id: String) = access {
        val current = cached()
        val issue = current.issue(language)
        if (issue.unread && issue.feed?.latestPostId == id) {
            save(current.withIssue(language, issue.copy(lastSeenPostId = id)))
        }
        cached().snapshot(language)
    }

    suspend fun setNotify(language: String, enabled: Boolean) = access {
        save(cached().copy(notify = enabled))
        cached().snapshot(language)
    }

    private fun fetch(language: String): BlogFeed? = try {
        val base = BuildConfig.DEV_FEED_URL.toHttpUrlOrNull().takeIf { BuildConfig.DEBUG && it != null &&
            it.host in setOf("localhost", "127.0.0.1", "10.0.2.2") &&
            it.username.isEmpty() && it.password.isEmpty()
        } ?: ENDPOINT.toHttpUrl()
        val url = base.newBuilder().query(null).fragment(null).addQueryParameter("lang", language).build()
        val request = Request.Builder().url(url).header("Accept", "application/json")
            .tag(AtomicBoolean::class.java, AtomicBoolean()).build()
        client.newCall(request).execute().use { response ->
            val body = response.body ?: return null
            if (!response.isSuccessful || body.contentLength() > FEED_LIMIT) return null
            val source = body.source()
            if (source.request(FEED_LIMIT + 1L)) return null
            BlogFeed.parse(JSONObject(source.readUtf8()))
        }
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        null
    }

    private companion object {
        const val ENDPOINT = "https://vaultlan.com/api/feed.json"
    }
}
