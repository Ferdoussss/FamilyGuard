package org.familyguard.app

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class SavedNotification(
    val packageName: String,
    val timestamp: Long,
    val title: String,
    val text: String
)

object NotificationHistoryStore {
    private const val PREFS = "familyguard_notification_history"
    private const val KEY_RECORDS = "records"
    private const val KEY_SAVE_CONTENT = "save_content"
    private const val MAX_RECORDS = 200

    fun isContentEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SAVE_CONTENT, false)

    fun setContentEnabled(context: Context, enabled: Boolean) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val editor = prefs.edit().putBoolean(KEY_SAVE_CONTENT, enabled)
        if (!enabled) {
            // Turning content storage off also removes text already collected.
            val existing = try {
                JSONArray(prefs.getString(KEY_RECORDS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            val sanitized = JSONArray()
            for (index in 0 until existing.length()) {
                val item = existing.optJSONObject(index) ?: continue
                sanitized.put(JSONObject().apply {
                    put("package", item.optString("package"))
                    put("time", item.optLong("time"))
                    put("title", "")
                    put("text", "")
                })
            }
            editor.putString(KEY_RECORDS, sanitized.toString())
        }
        editor.apply()
    }

    fun add(context: Context, packageName: String, timestamp: Long, title: String, text: String) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val records = try {
            JSONArray(prefs.getString(KEY_RECORDS, "[]") ?: "[]")
        } catch (_: Exception) {
            JSONArray()
        }
        val record = JSONObject().apply {
            put("package", packageName)
            put("time", timestamp)
            put("title", title.take(160))
            put("text", text.take(500))
        }
        records.put(record)
        val trimmed = JSONArray()
        val start = (records.length() - MAX_RECORDS).coerceAtLeast(0)
        for (index in start until records.length()) trimmed.put(records.getJSONObject(index))
        prefs.edit().putString(KEY_RECORDS, trimmed.toString()).apply()
    }

    fun getAll(context: Context): List<SavedNotification> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_RECORDS, "[]") ?: "[]"
        return try {
            val records = JSONArray(raw)
            (0 until records.length()).mapNotNull { index ->
                val item = records.optJSONObject(index) ?: return@mapNotNull null
                SavedNotification(
                    packageName = item.optString("package"),
                    timestamp = item.optLong("time"),
                    title = item.optString("title"),
                    text = item.optString("text")
                )
            }.asReversed()
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().remove(KEY_RECORDS).apply()
    }
}

class FamilyGuardNotificationListener : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return

        val saveContent = NotificationHistoryStore.isContentEnabled(this)
        val extras = sbn.notification.extras
        val title = if (saveContent) {
            extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        } else ""
        val text = if (saveContent) {
            (
                extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
                    ?: extras.getCharSequence(Notification.EXTRA_TEXT)
                )?.toString().orEmpty()
        } else ""

        NotificationHistoryStore.add(this, sbn.packageName, sbn.postTime, title, text)
    }
}
