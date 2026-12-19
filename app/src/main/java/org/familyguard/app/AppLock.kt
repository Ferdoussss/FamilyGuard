package org.familyguard.app

import android.content.Context
import java.security.MessageDigest

/**
 * Optional passcode in front of this screen.
 *
 * It guards the app's contents, not the monitoring. The phone user can still see the
 * sharing notification and can still stop collection in Android Settings, which the
 * lock screen says in plain words.
 */
object AppLock {
    private const val PREFS = "familyguard_lock_v1"
    private const val KEY_PIN = "pin_sha256"
    private const val KEY_LAST_UNLOCK = "last_unlock"
    private const val GRACE_MS = 2 * 60 * 1000L

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getString(KEY_PIN, null) != null

    fun setPin(context: Context, pin: String) {
        prefs(context).edit()
            .putString(KEY_PIN, sha256(pin))
            .putLong(KEY_LAST_UNLOCK, System.currentTimeMillis())
            .apply()
    }

    fun clear(context: Context) {
        prefs(context).edit().remove(KEY_PIN).remove(KEY_LAST_UNLOCK).apply()
    }

    fun matches(context: Context, pin: String): Boolean {
        val stored = prefs(context).getString(KEY_PIN, null) ?: return false
        return stored == sha256(pin)
    }

    fun markUnlocked(context: Context) {
        prefs(context).edit().putLong(KEY_LAST_UNLOCK, System.currentTimeMillis()).apply()
    }

    /** A passcode exists and the grace period since the last unlock has passed. */
    fun isLocked(context: Context): Boolean {
        if (!isEnabled(context)) return false
        val last = prefs(context).getLong(KEY_LAST_UNLOCK, 0L)
        return System.currentTimeMillis() - last > GRACE_MS
    }

    private fun sha256(value: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(value.toByteArray())
            .joinToString("") { "%02x".format(it) }
}
