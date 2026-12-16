package org.familyguard.app

import android.app.AppOpsManager
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.DateFormat
import java.util.Calendar
import java.util.Date
import java.util.concurrent.TimeUnit

class MainActivity : android.app.Activity() {
    private lateinit var root: LinearLayout
    private lateinit var status: TextView
    private lateinit var report: TextView
    private lateinit var targetValue: TextView
    private var dailyTargetMinutes = 120

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        refreshReport()
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) refreshReport()
    }

    private fun buildScreen() {
        val scroll = ScrollView(this)
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(36, 42, 36, 36)
            setBackgroundColor(0xFFF5F7FB.toInt())
        }
        scroll.addView(root)
        setContentView(scroll)

        root.addView(text("FamilyGuard", 30f, true, 0xFF172554.toInt()))
        root.addView(text("Transparent device usage monitor", 15f, false, 0xFF475569.toInt()))
        root.addView(space(22))

        val notice = text(
            "This app reports app-usage totals on this device only. It does not secretly monitor, record messages, or upload activity.",
            15f, false, 0xFF334155.toInt()
        )
        notice.setPadding(20, 20, 20, 20)
        notice.setBackgroundColor(0xFFE0F2FE.toInt())
        root.addView(notice)
        root.addView(space(18))

        status = text("", 16f, true, 0xFF0F172A.toInt())
        root.addView(status)

        root.addView(Button(this).apply {
            text = "Open Usage Access settings"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            }
        })

        root.addView(Button(this).apply {
            text = "Refresh today's usage"
            setOnClickListener { refreshReport() }
        })

        root.addView(space(12))
        root.addView(text("Daily target (reminder only)", 18f, true, 0xFF172554.toInt()))
        root.addView(text("This target does not lock apps or enforce a limit.", 13f, false, 0xFF64748B.toInt()))

        val targetRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val minus = Button(this).apply {
            text = "−"
            setOnClickListener {
                dailyTargetMinutes = (dailyTargetMinutes - 15).coerceAtLeast(15)
                targetValue.text = "$dailyTargetMinutes minutes"
            }
        }
        targetValue = text("$dailyTargetMinutes minutes", 16f, true, 0xFF0F172A.toInt())
        val plus = Button(this).apply {
            text = "+"
            setOnClickListener {
                dailyTargetMinutes = (dailyTargetMinutes + 15).coerceAtMost(600)
                targetValue.text = "$dailyTargetMinutes minutes"
            }
        }
        targetRow.addView(minus)
        targetRow.addView(targetValue, LinearLayout.LayoutParams(0, -2, 1f))
        targetRow.addView(plus)
        root.addView(targetRow)

        root.addView(space(18))
        root.addView(text("Today's app usage", 20f, true, 0xFF172554.toInt()))
        report = text("Grant Usage Access, then refresh.", 15f, false, 0xFF334155.toInt())
        report.setPadding(18, 18, 18, 18)
        report.setBackgroundColor(0xFFFFFFFF.toInt())
        root.addView(report)
        root.addView(space(20))
        root.addView(text("FamilyGuard 1.0 • Local-only prototype", 12f, false, 0xFF64748B.toInt()))
    }

    private fun refreshReport() {
        val allowed = hasUsageAccess()
        status.text = if (allowed) "Usage Access: granted" else "Usage Access: not granted"
        if (!allowed) {
            report.text = "Android requires you to grant Usage Access manually. Tap the settings button, select FamilyGuard, and enable Usage Access. Return here and refresh."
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
                output.append(index + 1)
                    .append(". ")
                    .append(item.packageName)
                    .append("\n   ")
                    .append(formatDuration(item.totalTimeInForeground))
                    .append("\n\n")
            }
        }
        report.text = output.toString()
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

    private fun formatDuration(ms: Long): String {
        val minutes = TimeUnit.MILLISECONDS.toMinutes(ms)
        val hours = minutes / 60
        val remaining = minutes % 60
        return if (hours > 0) "${hours}h ${remaining}m" else "${remaining}m"
    }

    private fun text(value: String, size: Float, bold: Boolean, color: Int): TextView {
        return TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, 5, 0, 5)
        }
    }

    private fun space(height: Int): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(1, height)
    }
}
