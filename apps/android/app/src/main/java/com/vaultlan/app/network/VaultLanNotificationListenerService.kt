package com.vaultlan.app.network

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.LruCache
import com.vaultlan.app.security.TwoFaPrivacyFilter
import org.json.JSONObject
import java.util.UUID

class VaultLanNotificationListenerService : NotificationListenerService() {
    private data class CachedAction(
        val session: UUID,
        val packageName: String,
        val input: RemoteInput?,
        val intent: PendingIntent?,
    )
    private val actions = LruCache<String, CachedAction>(50)
    private val preferences by lazy { ExchangePreferences(applicationContext) }

    override fun onListenerConnected() { listener = this }

    override fun onListenerDisconnected() {
        if (listener === this) listener = null
        actions.evictAll()
    }

    override fun onDestroy() {
        onListenerDisconnected()
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification, rankingMap: RankingMap) {
        actions.remove(sbn.key)
        val session = ExchangePort.session ?: return
        if (sbn.packageName == packageName || !preferences.enabled(sbn.packageName)) return
        val notification = sbn.notification
        if (notification.flags and Notification.FLAG_ONGOING_EVENT != 0) return

        val extras = notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val body = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        if (title.isBlank() && body.isBlank()) return
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0 && body.isBlank()) return
        if (TwoFaPrivacyFilter.isPrivate(title, body)) return

        val reply = notification.actions?.firstNotNullOfOrNull { action ->
            val input = action.remoteInputs?.firstOrNull { it.allowFreeFormInput }
            val intent = action.actionIntent
            if (input != null && intent != null) input to intent else null
        }
        val app = runCatching {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(sbn.packageName, 0)).toString()
        }.getOrDefault(sbn.packageName)
        val ranking = Ranking()
        val silent = rankingMap.getRanking(sbn.key, ranking) && ranking.importance <= NotificationManager.IMPORTANCE_LOW
        val payload = JSONObject().put("notifId", sbn.key).put("appPackage", sbn.packageName)
            .put("appName", app.take(128)).put("title", title.take(240)).put("body", body.take(950))
            .put("isSilent", silent).put("canReply", reply != null)
        if (sbn.key.length <= 256 && ExchangePort.send(MessageType.NOTIFICATION_POST, payload)) {
            actions.put(sbn.key, CachedAction(session, sbn.packageName, reply?.first, reply?.second))
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) { actions.remove(sbn.key) }

    private fun perform(session: UUID, payload: JSONObject) {
        val key = payload.optString("notifId")
        val entry = actions.get(key) ?: return
        if (entry.session != session || !preferences.enabled(entry.packageName)) return
        when (payload.optString("action")) {
            "DISMISS" -> runCatching { cancelNotification(key) }.onSuccess { actions.remove(key) }
            "REPLY" -> {
                val input = entry.input ?: return
                val pending = entry.intent ?: return
                val reply = payload.optString("replyText")
                if (reply.isBlank() || reply.toByteArray(Charsets.UTF_8).size > 1024) return
                runCatching {
                    val fill = Intent()
                    RemoteInput.addResultsToIntent(arrayOf(input), fill, Bundle().apply {
                        putCharSequence(input.resultKey, reply)
                    })
                    pending.send(this, 0, fill)
                }.onSuccess { actions.remove(key) }
            }
        }
    }

    companion object {
        private var listener: VaultLanNotificationListenerService? = null
        internal fun act(session: UUID, payload: JSONObject) { listener?.perform(session, payload) }
    }
}
