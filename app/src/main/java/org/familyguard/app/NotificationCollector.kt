package org.familyguard.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.util.UUID

/**
 * Captures notifications only while the phone user has switched the category on.
 *
 * What is stored: app, title, text, the messaging sender when the app provides one,
 * category, and whether the notification looked like a new sign-in. What is not
 * stored: notification action buttons, remote-input replies, inline images, or
 * anything from the sensitive apps listed in [EventFilters]. One-time codes are
 * replaced before the row reaches the queue.
 *
 * Dismissals are recorded too, which is what makes the "deleted on phone" view work.
 */
class NotificationCollector : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        try {
            if (CollectorConsent.isEnabled(this, CollectorConsent.NOTIFICATIONS)) {
                showStatusNotification()
                reconcileDismissals()
            }
        } catch (_: Exception) {
            // Never let a bookkeeping failure kill the listener binding.
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn ?: return
        try {
            if (!shouldCapture(notification)) return
            EventOutbox.enqueue(this, buildEvent(notification))
            EventScheduler.enqueueSoon(this)
        } catch (_: Exception) {
            // A malformed notification must not crash the listener.
        }
    }

    override fun onNotificationRemoved(
        sbn: StatusBarNotification?,
        rankingMap: RankingMap?,
        reason: Int
    ) {
        val notification = sbn ?: return
        try {
            if (!shouldCapture(notification)) return
            EventOutbox.enqueue(this, dismissalEvent(notification))
            EventScheduler.enqueueSoon(this)
        } catch (_: Exception) {
            // Ignore.
        }
    }

    private fun shouldCapture(sbn: StatusBarNotification): Boolean {
        if (!CollectorConsent.isEnabled(this, CollectorConsent.NOTIFICATIONS)) return false
        if (sbn.packageName == packageName) return false
        return !EventFilters.isSensitive(sbn.packageName)
    }

    private fun buildEvent(sbn: StatusBarNotification): PendingEvent {
        val notification = sbn.notification
        val extras = notification?.extras ?: Bundle()
        val title = text(extras, Notification.EXTRA_TITLE)
        val body = text(extras, Notification.EXTRA_TEXT)
        val bigText = text(extras, Notification.EXTRA_BIG_TEXT)
        val subText = text(extras, Notification.EXTRA_SUB_TEXT)
        val category = notification?.category.orEmpty()
        val isMessage = category == Notification.CATEGORY_MESSAGE ||
            category == "msg" ||
            extras.containsKey(Notification.EXTRA_MESSAGES)
        val loginAlert = EventFilters.looksLikeLoginAlert(
            listOf(title, body, bigText, subText).joinToString(" ")
        )

        val payload = JSONObject()
            .put("pkg", sbn.packageName)
            .put("app", appLabel(sbn.packageName))
            .put("kind", if (isMessage) "message" else "system")
            .put("title", EventFilters.redactOtp(title))
            .put("text", EventFilters.redactOtp(body))
            .put("bigText", EventFilters.redactOtp(bigText))
            .put("sender", senderOf(extras, title))
            .put("category", category)
            .put("channel", channelId(notification))
            .put("loginAlert", loginAlert)
            .put(
                "ongoing",
                notification != null &&
                    (notification.flags and Notification.FLAG_ONGOING_EVENT) != 0
            )

        return PendingEvent(
            id = UUID.randomUUID().toString(),
            type = "notification",
            ts = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis(),
            ref = sbn.key,
            dedupe = "notif:" + sbn.key,
            payload = payload
        )
    }

    private fun dismissalEvent(sbn: StatusBarNotification): PendingEvent {
        val extras = sbn.notification?.extras ?: Bundle()
        val payload = JSONObject()
            .put("pkg", sbn.packageName)
            .put("app", appLabel(sbn.packageName))
            .put("title", EventFilters.redactOtp(text(extras, Notification.EXTRA_TITLE)))
            .put("text", EventFilters.redactOtp(text(extras, Notification.EXTRA_TEXT)))
        return PendingEvent(
            id = UUID.randomUUID().toString(),
            type = "notification_dismissed",
            ts = System.currentTimeMillis(),
            ref = sbn.key,
            dedupe = "notifdismissed:" + sbn.key,
            payload = payload
        )
    }

    /**
     * Notifications removed while the listener was not running produce no callback.
     * On reconnect, compare what is still active with what we stored.
     */
    private fun reconcileDismissals() {
        val active = try {
            activeNotifications
        } catch (_: Exception) {
            null
        } ?: return
        val activeKeys = active.map { it.key }.toSet()
        val since = System.currentTimeMillis() - 48L * 3600_000L
        for (key in EventOutbox.recentNotificationRefs(this, since)) {
            if (key in activeKeys) continue
            val original = EventOutbox.payloadForRef(this, key)
            val payload = try {
                if (original != null) JSONObject(original) else JSONObject()
            } catch (_: Exception) {
                JSONObject()
            }
            EventOutbox.enqueue(
                this,
                PendingEvent(
                    id = UUID.randomUUID().toString(),
                    type = "notification_dismissed",
                    ts = System.currentTimeMillis(),
                    ref = key,
                    dedupe = "notifdismissed:" + key,
                    payload = payload
                )
            )
        }
    }

    private fun text(extras: Bundle, key: String): String =
        extras.getCharSequence(key)?.toString()?.trim().orEmpty()

    private fun channelId(notification: Notification?): String =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) notification?.channelId.orEmpty() else ""

    private fun senderOf(extras: Bundle, title: String): String {
        try {
            val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
            if (messages != null) {
                for (item in messages.reversed()) {
                    val sender = (item as? Bundle)?.getCharSequence("sender")?.toString()?.trim()
                    if (!sender.isNullOrEmpty()) return sender.take(120)
                }
            }
        } catch (_: Exception) {
            // Some apps put unexpected parcelables here.
        }
        try {
            val people = extras.getCharSequenceArray(Notification.EXTRA_PEOPLE)
            val first = people?.firstOrNull()?.toString()?.trim()
            if (!first.isNullOrEmpty()) return first.take(120)
        } catch (_: Exception) {
            // Ignore.
        }
        val conversation = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)
            ?.toString()?.trim()
        if (!conversation.isNullOrEmpty()) return conversation.take(120)
        return title.take(120)
    }

    private fun appLabel(pkg: String): String = try {
        val info = packageManager.getApplicationInfo(pkg, 0)
        packageManager.getApplicationLabel(info).toString().take(80)
    } catch (_: Exception) {
        pkg
    }

    /** Visible, ongoing reminder that notification access is in use. */
    private fun showStatusNotification() = showStatus(this)

    companion object {
        const val CHANNEL_ID = "familyguard_status"
        const val NOTICE_ID = 4101

        /**
         * Posted when the listener connects and again when the phone user switches the
         * category on, so the reminder never depends on the listener rebinding first.
         */
        fun showStatus(context: android.content.Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                return
            }
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                manager.createNotificationChannel(
                    NotificationChannel(
                        CHANNEL_ID,
                        "FamilyGuard status",
                        NotificationManager.IMPORTANCE_LOW
                    ).apply {
                        description =
                            "Shows while FamilyGuard is sharing activity with the parent dashboard."
                    }
                )
            }
            val open = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val notification = Notification.Builder(context, CHANNEL_ID)
                .setContentTitle("FamilyGuard is sharing activity")
                .setContentText("Notification access is on. Tap to review or turn it off.")
                .setSmallIcon(android.R.drawable.ic_menu_info_details)
                .setOngoing(true)
                .setContentIntent(open)
                .build()
            manager.notify(NOTICE_ID, notification)
        }

        fun cancelStatusNotification(context: android.content.Context) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.cancel(NOTICE_ID)
        }
    }
}
