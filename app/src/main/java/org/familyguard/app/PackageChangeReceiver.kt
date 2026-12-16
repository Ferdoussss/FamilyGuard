package org.familyguard.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager

/**
 * Records Android package lifecycle events (install, update, removal).
 * This records event metadata only; it does not read notification text.
 */
class PackageChangeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val packageName = intent.data?.schemeSpecificPart ?: return
        if (packageName == context.packageName) return

        when (action) {
            Intent.ACTION_PACKAGE_ADDED -> {
                if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return
                record(context, packageName, "App installed")
            }
            Intent.ACTION_PACKAGE_REPLACED -> record(context, packageName, "App updated")
            Intent.ACTION_PACKAGE_REMOVED -> {
                if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return
                record(context, packageName, "App removed")
            }
        }
    }

    private fun record(context: Context, packageName: String, event: String) {
        val label = try {
            val info = context.packageManager.getApplicationInfo(packageName, 0)
            context.packageManager.getApplicationLabel(info).toString().take(100)
        } catch (_: PackageManager.NameNotFoundException) {
            packageName
        }
        NotificationHistoryStore.add(
            context,
            packageName,
            System.currentTimeMillis(),
            event,
            label
        )
    }
}
