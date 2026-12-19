package org.familyguard.app

import android.content.Context

/**
 * Per-category consent for the optional collectors.
 *
 * Every category starts switched off. The phone user turns each one on from the
 * FamilyGuard screen and can turn it off again at any time; the collectors read
 * this flag before they touch a system provider, so switching a category off stops
 * collection immediately rather than at the next sync.
 */
object CollectorConsent {
    private const val PREFS = "familyguard_collectors_v1"
    const val NOTIFICATIONS = "notifications"
    const val CALLS = "calls"
    const val SMS = "sms"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isEnabled(context: Context, category: String): Boolean = prefs(context).getBoolean(category, false)

    fun setEnabled(context: Context, category: String, enabled: Boolean) {
        prefs(context).edit().putBoolean(category, enabled).apply()
    }

    fun enabledList(context: Context): List<String> =
        listOf(NOTIFICATIONS, CALLS, SMS).filter { isEnabled(context, it) }

    fun anyEnabled(context: Context): Boolean =
        isEnabled(context, NOTIFICATIONS) || isEnabled(context, CALLS) || isEnabled(context, SMS)
}
