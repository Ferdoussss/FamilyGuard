package org.familyguard.app

import android.app.AlertDialog
import android.app.AppOpsManager
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import java.text.DateFormat
import java.util.Calendar
import java.util.Date
import java.util.concurrent.TimeUnit

class MainActivity : android.app.Activity() {
    private lateinit var status: TextView
    private lateinit var report: TextView
    private lateinit var targetValue: TextView
    private lateinit var notificationStatus: TextView
    private lateinit var notificationReport: TextView
    private lateinit var remoteStatus: TextView
    private lateinit var pairingCodeView: TextView
    private var dailyTargetMinutes = 120

    private val ink = 0xFF172554.toInt()
    private val muted = 0xFF64748B.toInt()
    private val blue = 0xFF2563EB.toInt()
    private val page = 0xFFF4F7FC.toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        refreshReport()
        refreshNotificationHistory()
        refreshRemoteStatus()
        showFirstRunIconChoice()
    }

    private fun showFirstRunIconChoice() {
        val prefs = getSharedPreferences("familyguard_safety", Context.MODE_PRIVATE)
        if (prefs.contains("icon_choice_saved")) return

        AlertDialog.Builder(this)
            .setTitle("FamilyGuard safety")
            .setMessage(
                "Would you like to hide the FamilyGuard app icon for your safety?\n\n" +
                    "If you choose Yes, the icon disappears from the launcher, but FamilyGuard remains visible in Android Settings → Apps. " +
                    "To restore the icon later, open this address in the phone's browser: familyguard://restore"
            )
            .setPositiveButton("Yes, hide icon") { _, _ ->
                prefs.edit().putBoolean("icon_choice_saved", true).putBoolean("icon_hidden", true).apply()
                packageManager.setComponentEnabledSetting(
                    ComponentName(this, MainActivity::class.java),
                    android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    android.content.pm.PackageManager.DONT_KILL_APP
                )
                finish()
            }
            .setNegativeButton("No, keep visible") { _, _ ->
                prefs.edit().putBoolean("icon_choice_saved", true).putBoolean("icon_hidden", false).apply()
            }
            .setCancelable(false)
            .show()
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) {
            refreshReport()
            refreshNotificationHistory()
        }
    }

    private fun buildScreen() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(page)
            clipToPadding = false
            isFillViewport = true
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(28))
        }
        scroll.addView(root)
        setContentView(scroll)

        val hero = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(24), dp(22), dp(24))
            background = roundedGradient(0xFF142B63.toInt(), 0xFF2563EB.toInt(), 24)
        }
        hero.addView(text("FAMILY SAFETY • DEVICE OVERVIEW", 11f, true, 0xFFBFDBFE.toInt()))
        hero.addView(space(8))
        hero.addView(text("FamilyGuard", 30f, true, 0xFFFFFFFF.toInt()))
        hero.addView(text("A clearer view of digital wellbeing", 14f, false, 0xFFE0EAFF.toInt()))
        hero.addView(space(16))
        hero.addView(text("TODAY  ·  " + DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date()), 12f, true, 0xFFFFFFFF.toInt()))
        root.addView(hero, matchWrap())
        root.addView(space(16))

        val privacyCard = card()
        privacyCard.addView(text("Your family's privacy matters", 16f, true, ink))
        privacyCard.addView(space(4))
        privacyCard.addView(text(
            "Screen-time data stays on this phone unless its user approves parent pairing and chooses manual sync or separately enables automatic sync. Notification history and notification contents are never uploaded.",
            13f, false, 0xFF475569.toInt()
        ))
        root.addView(privacyCard, matchWrap())
        root.addView(space(14))

        val usageCard = card()
        usageCard.addView(sectionTitle("Screen-time overview", "APP USAGE"))
        status = text("", 13f, true, blue)
        usageCard.addView(status)
        usageCard.addView(space(8))
        report = text("Grant Usage Access, then refresh.", 14f, false, 0xFF334155.toInt())
        report.setPadding(dp(14), dp(14), dp(14), dp(14))
        report.background = rounded(0xFFF4F7FC.toInt(), 14)
        usageCard.addView(report)
        usageCard.addView(space(10))
        usageCard.addView(actionButton("Open Usage Access settings") {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        })
        usageCard.addView(space(6))
        usageCard.addView(secondaryButton("Refresh today's usage") { refreshReport() })
        root.addView(usageCard, matchWrap())
        root.addView(space(14))

        val remoteCard = card()
        remoteCard.addView(sectionTitle("Parent dashboard connection", "OPTIONAL • CONTROLLED SYNC"))
        remoteCard.addView(text(
            "Pairing requires the phone user's approval. Reports contain screen-time totals, app names and package identifiers only. Notification history, notification text, messages and passwords are never uploaded. Automatic sync is off until separately enabled here.",
            13f, false, muted
        ))
        remoteCard.addView(space(10))
        remoteStatus = text("Not connected. Pairing has not been approved.", 13f, true, blue)
        remoteCard.addView(remoteStatus)
        remoteCard.addView(space(6))
        pairingCodeView = text("", 22f, true, ink)
        remoteCard.addView(pairingCodeView)
        remoteCard.addView(space(8))
        remoteCard.addView(actionButton("Connect to parent dashboard") { requestRemoteConsent() })
        remoteCard.addView(space(6))
        remoteCard.addView(secondaryButton("Sync report now") { syncRemoteReport() })
        remoteCard.addView(space(8))
        val automaticSyncSwitch = Switch(this).apply {
            text = "Automatically sync screen time every 6 hours"
            textSize = 14f
            setTextColor(ink)
            isChecked = FamilyGuardAutoSync.isEnabled(this@MainActivity)
            setOnCheckedChangeListener { _, enabled ->
                if (!enabled) {
                    FamilyGuardAutoSync.setEnabled(this@MainActivity, false)
                } else if (FamilyGuardRemote.getCredentials(this@MainActivity) == null ||
                    !hasUsageAccess()) {
                    isChecked = false
                    Toast.makeText(
                        this@MainActivity,
                        "Pair the dashboard and enable Usage Access first.",
                        Toast.LENGTH_LONG
                    ).show()
                } else {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Enable automatic screen-time sync?")
                        .setMessage(
                            "With your approval, FamilyGuard will send screen-time totals, app names " +
                                "and package identifiers to the paired parent dashboard approximately every 6 hours. " +
                                "Android may delay background work to save battery. Notification history and notification " +
                                "text are not included. You can turn this off here at any time."
                        )
                        .setNegativeButton("Cancel") { _, _ -> isChecked = false }
                        .setPositiveButton("Enable") { _, _ ->
                            FamilyGuardAutoSync.setEnabled(this@MainActivity, true)
                            Toast.makeText(this@MainActivity, "Automatic screen-time sync enabled.", Toast.LENGTH_LONG).show()
                        }
                        .setOnCancelListener { isChecked = false }
                        .show()
                }
            }
        }
        remoteCard.addView(automaticSyncSwitch)
        remoteCard.addView(text(
            "Automatic sync sends screen-time data only. It does not upload notification contents.",
            12f, false, muted
        ))
        remoteCard.addView(space(6))
        remoteCard.addView(secondaryButton("Disconnect / cancel pairing") { disconnectRemote() })
        remoteCard.addView(space(6))
        remoteCard.addView(text(
            "Pairing codes expire after 10 minutes. Manual sync is available at any time. " +
                "Automatic sync is optional and runs approximately every 6 hours while enabled.",
            12f, false, muted
        ))
        root.addView(remoteCard, matchWrap())
        root.addView(space(14))

        val targetCard = card()
        targetCard.addView(sectionTitle("Daily screen-time goal", "WELLBEING"))
        targetCard.addView(text("A personal reminder target — it does not block apps or enforce a limit.", 13f, false, muted))
        targetCard.addView(space(8))
        val targetRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        targetRow.addView(secondaryButton("−") {
            dailyTargetMinutes = (dailyTargetMinutes - 15).coerceAtLeast(15)
            targetValue.text = "$dailyTargetMinutes min"
        }, LinearLayout.LayoutParams(dp(54), dp(46)))
        targetValue = text("$dailyTargetMinutes min", 18f, true, ink).apply { gravity = Gravity.CENTER }
        targetRow.addView(targetValue, LinearLayout.LayoutParams(0, dp(46), 1f))
        targetRow.addView(secondaryButton("+") {
            dailyTargetMinutes = (dailyTargetMinutes + 15).coerceAtMost(600)
            targetValue.text = "$dailyTargetMinutes min"
        }, LinearLayout.LayoutParams(dp(54), dp(46)))
        targetCard.addView(targetRow)
        root.addView(targetCard, matchWrap())
        root.addView(space(14))

        val notificationCard = card()
        notificationCard.addView(sectionTitle("Notification activity", "OPTIONAL"))
        notificationCard.addView(text(
            "Android requires the phone user to enable Notification Access manually. This permission can expose private notification content.",
            13f, false, muted
        ))
        notificationCard.addView(space(8))
        notificationStatus = text("", 13f, true, blue)
        notificationCard.addView(notificationStatus)
        notificationCard.addView(space(6))
        notificationCard.addView(actionButton("Open Notification Access settings") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        })
        notificationCard.addView(space(8))
        val contentSwitch = Switch(this).apply {
            text = "Save notification titles and text"
            textSize = 14f
            setTextColor(ink)
            isChecked = NotificationHistoryStore.isContentEnabled(this@MainActivity)
            setOnCheckedChangeListener { _, enabled ->
                NotificationHistoryStore.setContentEnabled(this@MainActivity, enabled)
            }
        }
        notificationCard.addView(contentSwitch)
        notificationCard.addView(text(
            "When off, only the app name and time are saved. When on, titles and text may also be stored. Keep this off unless genuinely needed and agreed to.",
            12f, false, muted
        ))
        notificationCard.addView(space(8))
        notificationCard.addView(secondaryButton("Refresh notification history") { refreshNotificationHistory() })
        notificationCard.addView(space(6))
        notificationReport = text("No notification records yet.", 13f, false, 0xFF334155.toInt())
        notificationReport.setPadding(dp(14), dp(14), dp(14), dp(14))
        notificationReport.background = rounded(0xFFF4F7FC.toInt(), 14)
        notificationCard.addView(notificationReport)
        notificationCard.addView(space(8))
        notificationCard.addView(secondaryButton("Clear notification history") {
            AlertDialog.Builder(this)
                .setTitle("Clear history?")
                .setMessage("This permanently clears FamilyGuard's locally saved notification records on this phone.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Clear") { _, _ ->
                    NotificationHistoryStore.clear(this)
                    refreshNotificationHistory()
                }
                .show()
        })
        root.addView(notificationCard, matchWrap())
        root.addView(space(18))
        root.addView(text("FamilyGuard 1.3  •  Consent-based sync", 12f, true, muted).apply {
            gravity = Gravity.CENTER
        })
    }

    private fun refreshReport() {
        val allowed = hasUsageAccess()
        status.text = if (allowed) "● Usage Access is enabled" else "○ Usage Access needs your permission"
        if (!allowed) {
            report.text = "To view app usage, open Android settings, choose FamilyGuard, and enable Usage Access. Return here and refresh."
            return
        }

        val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val startCalendar = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val stats: List<UsageStats> = manager.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            startCalendar.timeInMillis,
            System.currentTimeMillis()
        ) ?: emptyList()

        val meaningful = stats
            .filter { it.totalTimeInForeground > 0L && it.packageName != packageName }
            .sortedByDescending { it.totalTimeInForeground }
            .take(12)

        val total = meaningful.sumOf { it.totalTimeInForeground }
        val output = StringBuilder()
        output.append("Date: ")
            .append(DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date()))
            .append("\nTotal shown app time: ")
            .append(formatDuration(total))
            .append("\n\n")

        if (meaningful.isEmpty()) {
            output.append("No app-usage records were returned yet. Use the device normally and refresh later.")
        } else {
            meaningful.forEachIndexed { index, item ->
                output.append(index + 1).append(". ")
                    .append(appName(item.packageName))
                    .append("\n   ").append(formatDuration(item.totalTimeInForeground))
                    .append("\n\n")
            }
        }
        report.text = output.toString()
    }

    private fun remoteUiPrefs() =
        getSharedPreferences("familyguard_remote_ui", Context.MODE_PRIVATE)

    private fun refreshRemoteStatus() {
        val credentials = FamilyGuardRemote.getCredentials(this)
        val prefs = remoteUiPrefs()
        val code = prefs.getString("pairing_code", null)
        val expiresAt = prefs.getLong("pairing_expires_at", 0L)
        if (credentials == null) {
            remoteStatus.text = "Not connected. Pairing has not been approved."
            pairingCodeView.text = ""
        } else if (!code.isNullOrBlank() && expiresAt > System.currentTimeMillis() / 1000L) {
            remoteStatus.text = "Waiting for the parent dashboard to claim this code."
            pairingCodeView.text = "Pairing code: $code"
        } else {
            remoteStatus.text = "Device credentials are saved. Pair or sync when ready."
            pairingCodeView.text = ""
        }
    }

    private fun requestRemoteConsent() {
        AlertDialog.Builder(this)
            .setTitle("Approve parent connection?")
            .setMessage(
                "If you continue, FamilyGuard will create a temporary 12-digit pairing code. " +
                    "After the parent dashboard claims it, you may manually send screen-time totals, " +
                    "app names and package identifiers, or separately enable automatic screen-time sync. " +
                    "No notification history, message text, passwords, location, camera or microphone data is sent. " +
                    "You can disconnect from this screen at any time.\n\nOnly continue if you are the phone user " +
                    "and freely agree to this sharing."
            )
            .setNegativeButton("Cancel", null)
            .setPositiveButton("I agree — create code") { _, _ -> startRemotePairing() }
            .show()
    }

    private fun startRemotePairing() {
        val credentials = FamilyGuardRemote.getOrCreateCredentials(this)
        remoteStatus.text = "Creating a secure pairing code…"
        Thread {
            try {
                val result = FamilyGuardRemote.startPairing(credentials)
                val code = result.getString("pairingCode")
                val expires = System.currentTimeMillis() / 1000L +
                    result.optLong("expiresInSeconds", 600L)
                remoteUiPrefs().edit()
                    .putString("pairing_code", code)
                    .putLong("pairing_expires_at", expires)
                    .apply()
                runOnUiThread {
                    remoteStatus.text = "Waiting for the parent dashboard to claim this code."
                    pairingCodeView.text = "Pairing code: $code"
                    AlertDialog.Builder(this)
                        .setTitle("Your pairing code")
                        .setMessage(
                            "$code\n\nEnter this 12-digit code in the FamilyGuard parent dashboard. " +
                                "It expires in 10 minutes. Do not share it with anyone else."
                        )
                        .setPositiveButton("OK", null)
                        .show()
                }
            } catch (error: Exception) {
                runOnUiThread {
                    remoteStatus.text = "Could not create pairing code: ${error.message ?: "Network error"}"
                    Toast.makeText(this, "Pairing failed. Check your internet and try again.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun syncRemoteReport() {
        val credentials = FamilyGuardRemote.getCredentials(this)
        if (credentials == null) {
            Toast.makeText(this, "Approve and create a pairing code first.", Toast.LENGTH_LONG).show()
            return
        }
        if (!hasUsageAccess()) {
            Toast.makeText(this, "Enable Usage Access before sending a report.", Toast.LENGTH_LONG).show()
            return
        }
        remoteStatus.text = "Preparing and sending the report…"
        Thread {
            try {
                val reportData = FamilyGuardRemote.buildReport(this)
                FamilyGuardRemote.uploadReport(credentials, reportData)
                val time = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT)
                    .format(Date())
                remoteUiPrefs().edit().putString("last_sync", time).apply()
                runOnUiThread {
                    remoteStatus.text = "Report uploaded successfully at $time."
                    Toast.makeText(this, "Screen-time report sent.", Toast.LENGTH_LONG).show()
                }
            } catch (error: Exception) {
                runOnUiThread {
                    remoteStatus.text = "Report not sent: ${error.message ?: "Network error"}"
                    Toast.makeText(this, "Sync failed. The device may not be paired yet.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun disconnectRemote() {
        val credentials = FamilyGuardRemote.getCredentials(this)
        if (credentials == null) {
            Toast.makeText(this, "There is no saved parent connection to disconnect.", Toast.LENGTH_SHORT).show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Disconnect FamilyGuard?")
            .setMessage(
                "This will revoke the device's pairing credential and delete its stored report from the server. " +
                    "If the code has not yet been claimed, the code will simply expire."
            )
            .setNegativeButton("Keep connected", null)
            .setPositiveButton("Disconnect") { _, _ ->
                remoteStatus.text = "Disconnecting…"
                Thread {
                    try {
                        FamilyGuardRemote.revokePairing(credentials)
                        FamilyGuardRemote.clearCredentials(this)
                        remoteUiPrefs().edit().clear().apply()
                        runOnUiThread {
                            remoteStatus.text = "Disconnected. The server pairing record and latest report were deleted."
                            pairingCodeView.text = ""
                            Toast.makeText(this, "FamilyGuard disconnected.", Toast.LENGTH_LONG).show()
                        }
                    } catch (error: Exception) {
                        runOnUiThread {
                            remoteStatus.text = "Could not confirm disconnection: ${error.message ?: "Network error"}"
                            Toast.makeText(this, "Disconnection was not confirmed. Please retry while online.", Toast.LENGTH_LONG).show()
                        }
                    }
                }.start()
            }
            .show()
    }

    private fun refreshNotificationHistory() {
        val allowed = hasNotificationAccess()
        notificationStatus.text = if (allowed) "● Notification Access is enabled" else "○ Notification Access is off; Android notification capture needs permission. App install/update events can still appear."

        val records = NotificationHistoryStore.getAll(this)
        if (records.isEmpty()) {
            notificationReport.text = if (allowed) "No notification records yet. New notifications may take a moment to appear. App install/update events are also recorded here. Records stay on this phone." else "No app events recorded yet. Enable Notification Access to capture posted notifications. App install/update events can still be recorded locally."
            return
        }

        val output = StringBuilder()
        output.append("Saved records: ").append(records.size).append(" (maximum 200)\n\n")
        records.forEachIndexed { index, item ->
            output.append(index + 1).append(". ")
                .append(appName(item.packageName))
                .append("\n")
                .append(DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(item.timestamp)))
            if (item.title.isNotBlank()) output.append("\nTitle: ").append(item.title)
            if (item.text.isNotBlank()) output.append("\n").append(item.text)
            output.append("\n\n")
        }
        notificationReport.text = output.toString()
    }

    private fun appName(packageName: String): String {
        return try {
            val info = packageManager.getApplicationInfo(packageName, 0)
            packageManager.getApplicationLabel(info).toString()
        } catch (_: Exception) {
            packageName
        }
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(),
            packageName
        )
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun hasNotificationAccess(): Boolean {
        val enabled = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val component = ComponentName(this, FamilyGuardNotificationListener::class.java).flattenToString()
        return enabled.split(":").any { it.equals(component, ignoreCase = true) }
    }

    private fun formatDuration(ms: Long): String {
        val minutes = TimeUnit.MILLISECONDS.toMinutes(ms)
        val hours = minutes / 60
        val remaining = minutes % 60
        return if (hours > 0) "${hours}h ${remaining}m" else "${remaining}m"
    }

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(18), dp(18), dp(18), dp(18))
        background = rounded(0xFFFFFFFF.toInt(), 20)
        elevation = dp(2).toFloat()
    }

    private fun sectionTitle(title: String, tag: String): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(text(tag, 10f, true, blue))
            addView(text(title, 20f, true, ink))
            addView(space(8))
        }

    private fun actionButton(label: String, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTextColor(0xFFFFFFFF.toInt())
            background = roundedGradient(0xFF2563EB.toInt(), 0xFF1D4ED8.toInt(), 14)
            setPadding(dp(12), dp(4), dp(12), dp(4))
            setOnClickListener { action() }
        }

    private fun secondaryButton(label: String, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTextColor(blue)
            background = rounded(0xFFEFF6FF.toInt(), 14, 0xFFBFDBFE.toInt())
            setPadding(dp(10), dp(4), dp(10), dp(4))
            setOnClickListener { action() }
        }

    private fun text(value: String, size: Float, bold: Boolean, color: Int): TextView =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setLineSpacing(dp(2).toFloat(), 1.04f)
        }

    private fun rounded(color: Int, radius: Int, stroke: Int? = null): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radius).toFloat()
            if (stroke != null) setStroke(dp(1), stroke)
        }

    private fun roundedGradient(start: Int, end: Int, radius: Int): GradientDrawable =
        GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(start, end)).apply {
            cornerRadius = dp(radius).toFloat()
        }

    private fun space(height: Int): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(1, dp(height))
    }

    private fun matchWrap() = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
