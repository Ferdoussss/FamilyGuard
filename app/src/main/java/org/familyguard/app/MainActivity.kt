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
            "This prototype runs locally on this phone. Usage totals and notification history are not uploaded. The phone user should know about and agree to any monitoring permissions.",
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
        root.addView(text("FamilyGuard 1.1  •  Local-only prototype", 12f, true, muted).apply {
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

    private fun refreshNotificationHistory() {
        val allowed = hasNotificationAccess()
        notificationStatus.text = if (allowed) "● Notification Access is enabled" else "○ Notification Access is not enabled"
        if (!allowed) {
            notificationReport.text = "Enable FamilyGuard in Android's Notification Access settings. Only notifications received after access is enabled can be recorded."
            return
        }

        val records = NotificationHistoryStore.getAll(this)
        if (records.isEmpty()) {
            notificationReport.text = "No notification records yet. New notifications may take a moment to appear. Records stay on this phone."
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
