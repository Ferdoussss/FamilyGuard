package org.familyguard.app

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Receives notifications only after the device owner explicitly enables
 * FamilyGuard in Android Notification Access settings.
 *
 * This service does not open apps, inspect conversations, or bypass encryption.
 * It can only receive notification data Android makes available to listeners.
 */
class FamilyGuardNotificationListener : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.packageName == packageName) return

        val notification = sbn.notification ?: return
        val extras = notification.extras

        val title = extras?.getCharSequence(android.app.Notification.EXTRA_TITLE)
            ?.toString()
            .orEmpty()
        val text = (
            extras?.getCharSequence(android.app.Notification.EXTRA_BIG_TEXT)
                ?: extras?.getCharSequence(android.app.Notification.EXTRA_TEXT)
            )?.toString().orEmpty()

        NotificationHistoryStore.save(
            context = applicationContext,
            packageName = sbn.packageName,
            timestamp = sbn.postTime,
            title = title,
            text = text
        )
    }
}
