package com.vaultlan.app.blog

import android.Manifest
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vaultlan.app.R
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.IOException

internal data class BlogView(
    val issue: Issue = Issue(),
    val notify: Boolean = false,
    val refreshing: Boolean = true,
    val failed: Boolean = false,
    val online: Boolean = true,
)

internal class BlogViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = BlogRepository(application)
    private val state = MutableStateFlow(BlogView())
    val view = state.asStateFlow()
    private var language = "en"
    private var reading = false
    private val running = mutableSetOf<String>()
    private val connectivity = application.getSystemService(ConnectivityManager::class.java)
    private val networkObserver = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            state.update { it.copy(online = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) }
        }
        override fun onLost(network: Network) {
            state.update { it.copy(online = false) }
        }
    }

    init {
        runCatching {
            val online = connectivity?.getNetworkCapabilities(connectivity.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) ?: false
            state.update { it.copy(online = online) }
            connectivity?.registerDefaultNetworkCallback(networkObserver)
        }
    }

    override fun onCleared() {
        runCatching { connectivity?.unregisterNetworkCallback(networkObserver) }
        super.onCleared()
    }

    fun select(language: String) {
        val next = language.takeIf(feedLanguages::contains) ?: "en"
        if (this.language != next) {
            this.language = next
            state.value = BlogView(notify = state.value.notify, online = state.value.online)
        }
        refresh()
    }

    fun setReading(open: Boolean) {
        reading = open
        if (open) {
            markVisible()
            refresh()
        }
    }

    fun refresh(manual: Boolean = false) {
        val selected = language
        if (!running.add(selected)) return
        state.update { it.copy(refreshing = true, failed = false) }
        viewModelScope.launch {
            try {
                publish(selected, repository.view(selected))
                val update = repository.refresh(selected, manual)
                publish(selected, update.snapshot)
                if ((!reading || selected != language) && update.notice != null) showNotice(update.notice)
            } catch (error: IOException) {
                if (selected == language) state.update { it.copy(failed = true) }
            } finally {
                running.remove(selected)
                if (selected == language) state.update { it.copy(refreshing = false) }
            }
        }
    }

    fun setNotify(enabled: Boolean) {
        val selected = language
        viewModelScope.launch {
            try {
                publish(selected, repository.setNotify(selected, enabled))
            } catch (error: IOException) {
                if (language == selected) state.update { it.copy(failed = true) }
            }
        }
    }

    private fun publish(selected: String, snapshot: BlogSnapshot) {
        if (selected != language) return
        state.update { it.copy(issue = snapshot.issue, notify = snapshot.notify) }
        if (reading) markVisible()
    }

    private fun markVisible() {
        val selected = language
        val issue = state.value.issue
        val id = issue.feed?.latestPostId?.takeIf { issue.unread } ?: return
        viewModelScope.launch {
            try {
                if (!reading || selected != language) return@launch
                val snapshot = repository.markRead(selected, id)
                if (selected == language && state.value.issue.feed?.latestPostId == id) {
                    state.update { it.copy(issue = snapshot.issue) }
                }
            } catch (error: IOException) {
                if (selected == language) state.update { it.copy(failed = true) }
            } catch (error: CancellationException) {
                throw error
            }
        }
    }

    private fun showNotice(post: BlogPost) {
        val app: Application = getApplication()
        val url = siteUrl(post.url) ?: return
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val notifications = NotificationManagerCompat.from(app)
        if (!notifications.areNotificationsEnabled()) return
        val context = ContextCompat.getContextForLanguage(app)
        val title = context.getString(R.string.phase4_notice)
        runCatching {
            app.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
                NotificationChannel(CHANNEL, title, NotificationManager.IMPORTANCE_LOW)
            )
            val open = PendingIntent.getActivity(
                app, 0, Intent(Intent.ACTION_VIEW, Uri.parse(url.toString())),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            notifications.notify(NOTICE, NotificationCompat.Builder(app, CHANNEL)
                .setSmallIcon(R.drawable.ic_book_open).setContentTitle(title).setContentText(post.title)
                .setContentIntent(open).setAutoCancel(true).build())
        }
    }

    private companion object {
        const val CHANNEL = "vaultlan-blog"
        const val NOTICE = 4100
    }
}
