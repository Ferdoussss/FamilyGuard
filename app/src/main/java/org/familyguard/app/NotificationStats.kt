package org.familyguard.app

import android.content.Context

/**
 * Counts what the listener saw against what it queued.
 *
 * Without this, "notifications are missing" is indistinguishable from "the listener
 * never ran". Both numbers are shown on the phone screen, so the answer is visible
 * without a log file.
 */
object NotificationStats {
    private const val PREFS = "familyguard_notif_stats_v1"

    private fun store(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun today(): String =
        java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
            .format(java.util.Date())

    private fun bump(context: Context, key: String) {
        val prefs = store(context)
        prefs.edit().putInt(key, prefs.getInt(key, 0) + 1).apply()
    }

    fun seen(context: Context, packageName: String) {
        val day = today()
        val prefs = store(context)
        if (prefs.getInt("seen:$day", 0) == 0) dropOtherDays(context, day)
        bump(context, "seen:$day")
        if (packageName.isNotBlank()) bump(context, "pkg:$day:$packageName")
    }

    fun saved(context: Context, count: Int) {
        repeat(count) { bump(context, "saved:${today()}") }
    }

    fun skipped(context: Context) = bump(context, "skipped:${today()}")

    private fun dropOtherDays(context: Context, day: String) {
        val prefs = store(context)
        val stale = prefs.all.keys.filter { it.contains(":") && !it.endsWith(":$day") }
        if (stale.isEmpty()) return
        prefs.edit().apply { stale.forEach { remove(it) } }.apply()
    }

    /** One line for the phone screen. */
    fun summary(context: Context): String {
        val day = today()
        val prefs = store(context)
        val seen = prefs.getInt("seen:$day", 0)
        if (seen == 0) {
            return "Today: no notifications seen yet. If the phone is getting notifications, " +
                "notification access is not reaching FamilyGuard."
        }
        val saved = prefs.getInt("saved:$day", 0)
        val skipped = prefs.getInt("skipped:$day", 0)
        val text = StringBuilder("Today: $seen seen, $saved saved")
        if (skipped > 0) text.append(", $skipped skipped (this app, sensitive apps, group summaries)")
        val top = prefs.all.entries
            .filter { it.key.startsWith("pkg:$day:") }
            .map { it.key.removePrefix("pkg:$day:") to (it.value as? Int ?: 0) }
            .sortedByDescending { it.second }
            .take(4)
            .joinToString(", ") { "${label(context, it.first)} ${it.second}" }
        if (top.isNotEmpty()) text.append("\nMost active: $top")
        return text.toString()
    }

    private fun label(context: Context, packageName: String): String = try {
        val info = context.packageManager.getApplicationInfo(packageName, 0)
        context.packageManager.getApplicationLabel(info).toString().take(40)
    } catch (_: Exception) {
        packageName.substringAfterLast('.')
    }
}
