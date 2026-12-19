package org.familyguard.app

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

/**
 * The launcher entry is an activity-alias, so it can be switched off without switching
 * off MainActivity itself. That keeps two things working while the icon is gone: the
 * sharing notification still opens the app, and the app is still listed in
 * Settings > Apps, where it can be stopped or uninstalled.
 */
object LauncherIcon {
    private const val PREFS = "familyguard_launcher_v1"
    private const val KEY_HIDDEN = "hidden"
    private const val ALIAS = "org.familyguard.app.Launcher"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isHidden(context: Context): Boolean = prefs(context).getBoolean(KEY_HIDDEN, false)

    fun setHidden(context: Context, hidden: Boolean) {
        val state = if (hidden) {
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        } else {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        }
        context.packageManager.setComponentEnabledSetting(
            ComponentName(context, ALIAS),
            state,
            PackageManager.DONT_KILL_APP
        )
        prefs(context).edit().putBoolean(KEY_HIDDEN, hidden).apply()
    }
}
