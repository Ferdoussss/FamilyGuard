package org.familyguard.app

import android.app.AppOpsManager
import android.app.AlertDialog
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MainActivity : android.app.Activity() {
    private lateinit var root: LinearLayout
    private lateinit var status: TextView
    private lateinit var report: TextView
    private lateinit var remoteStatus: TextView
    private val executor = Executors.newSingleThreadExecutor()

    // Public HTTPS endpoint for the deployed FamilyGuard Worker.
    private val apiBaseUrl = "https://familyguard-api.hedi-jamshid420.workers.dev"

    private val prefs by lazy {
        getSharedPreferences("familyguard_remote", Context.MODE_PRIVATE)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        refreshReport()
        refreshRemoteStatus()
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) refreshReport()
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdown()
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
            "FamilyGuard can share app-usage totals and the list of apps that appear in the app launcher with a parent dashboard. Nothing is sent until the device user approves pairing. Messages, photos, contacts, passwords, microphone, camera and location are not collected.",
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
            setOnClickListener { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
        })
        root.addView(Button(this).apply {
            text = "Refresh today's usage"
            setOnClickListener { refreshReport() }
        })

        root.addView(space(18))
        root.addView(text("Parent dashboard connection", 20f, true, 0xFF172554.toInt()))
        remoteStatus = text("", 14f, false, 0xFF334155.toInt())
        remoteStatus.setPadding(0, 8, 0, 8)
        root.addView(remoteStatus)

        root.addView(Button(this).apply {
            text = "Allow parent connection"
            setOnClickListener { showConsentAndPair() }
        })
        root.addView(Button(this).apply {
            text = "Sync report now"
            setOnClickListener { syncReport() }
        })
        root.addView(Button(this).apply {
            text = "Disconnect and delete pairing"
            setOnClickListener { confirmDisconnect() }
        })

        root.addView(space(18))
        root.addView(text("Today's app usage", 20f, true, 0xFF172554.toInt()))
        report = text("Grant Usage Access, then refresh.", 15f, false, 0xFF334155.toInt())
        report.setPadding(18, 18, 18, 18)
        report.setBackgroundColor(0xFFFFFFFF.toInt())
        root.addView(report)
        root.addView(space(20))
        root.addView(text("FamilyGuard 1.1 • Sharing requires visible approval", 12f, false, 0xFF64748B.toInt()))
    }

    private fun refreshRemoteStatus() {
        val paired = prefs.getString("device_token", null) != null
        remoteStatus.text = if (paired) {
            "Pairing has been started on this phone. Enter the one-time code in the parent dashboard. Reports are sent only when you tap Sync report now."
        } else {
            "Not paired. No information is being uploaded."
        }
    }

    private fun showConsentAndPair() {
        if (apiBaseUrl.isBlank()) {
            AlertDialog.Builder(this)
                .setTitle("Remote service not ready")
                .setMessage("The remote server is configured. Nothing is uploaded until the device user approves pairing and taps Sync report now. Your local usage report continues to work.")
                .setPositiveButton("OK", null)
                .show()
            return
        }

        AlertDialog.Builder(this)
            .setTitle("Approve parent dashboard sharing?")
            .setMessage(
                "If you agree, FamilyGuard will share today's app-usage totals, app names and app package identifiers with the parent dashboard over HTTPS. The server stores the latest report until the parent disconnects. You can stop sharing at any time here. No messages, contacts, photos, passwords, camera, microphone or location are collected.\n\nDo you want to continue?"
            )
            .setNegativeButton("No, keep private", null)
            .setPositiveButton("I agree and show pairing code") { _, _ -> beginPairing() }
            .show()
    }

    private fun beginPairing() {
        val deviceId = prefs.getString("device_id", null) ?: UUID.randomUUID().toString()
        val deviceToken = prefs.getString("device_token", null) ?: (UUID.randomUUID().toString() + UUID.randomUUID().toString())
        prefs.edit().putString("device_id", deviceId).apply()
        refreshRemoteStatus()

        executor.execute {
            try {
                val body = JSONObject()
                    .put("consent", true)
                    .put("deviceId", deviceId)
                    .put("deviceToken", deviceToken)
                val result = apiRequest("/api/pair/start", "POST", body, null)
                val code = result.getString("pairingCode")
                prefs.edit().putString("device_token", deviceToken).apply()
                runOnUiThread {
                    refreshRemoteStatus()
                    AlertDialog.Builder(this)
                        .setTitle("Pairing code")
                        .setMessage("Enter this one-time code in the FamilyGuard dashboard on the parent's iPhone:\n\n$code\n\nIt expires in 10 minutes. Keep this code private.")
                        .setPositiveButton("Done", null)
                        .show()
                    remoteStatus.text = "Waiting for the parent to enter the one-time pairing code."
                }
            } catch (e: Exception) {
                runOnUiThread {
                    remoteStatus.text = "Pairing failed: ${e.message ?: "network error"}"
                }
            }
        }
    }

    private fun syncReport() {
        if (apiBaseUrl.isBlank()) {
            remoteStatus.text = "Remote service is not configured yet. No data has been uploaded."
            return
        }
        val token = prefs.getString("device_token", null)
        if (token == null) {
            remoteStatus.text = "Approve parent connection first."
            return
        }
        if (!hasUsageAccess()) {
            remoteStatus.text = "Grant Usage Access before sharing a report."
            return
        }
        remoteStatus.text = "Preparing and sending report…"
        executor.execute {
            try {
                val payload = buildReportPayload()
                apiRequest("/api/report", "POST", payload, token)
                runOnUiThread { remoteStatus.text = "Report synchronized successfully. Tap Sync report now whenever you want to update it." }
            } catch (e: Exception) {
                runOnUiThread { remoteStatus.text = "Sync failed: ${e.message ?: "network error"}" }
            }
        }
    }

    private fun confirmDisconnect() {
        if (prefs.getString("device_token", null) == null) {
            remoteStatus.text = "This phone is not paired."
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Stop sharing on this phone?")
            .setMessage("This removes the local device credential. Ask the parent to disconnect from their dashboard too, which deletes the stored report.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Disconnect") { _, _ ->
                val token = prefs.getString("device_token", null)
                executor.execute {
                    try {
                        if (!token.isNullOrBlank() && apiBaseUrl.isNotBlank()) {
                            apiRequest("/api/pair/revoke", "POST", JSONObject(), token)
                        }
                        prefs.edit().clear().apply()
                        runOnUiThread {
                            refreshRemoteStatus()
                            remoteStatus.text = "Sharing stopped. The server pairing and stored report were deleted."
                        }
                    } catch (e: Exception) {
                        runOnUiThread {
                            remoteStatus.text = "Could not revoke on server: ${e.message}. Keep this app installed and retry when online."
                        }
                    }
                }
            }
            .show()
    }

    private fun apiRequest(path: String, method: String, body: JSONObject, bearerToken: String?): JSONObject {
        val connection = (URL(apiBaseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            if (!bearerToken.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $bearerToken")
            doOutput = true
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(text)
            if (code !in 200..299) throw IllegalStateException(json.optString("error", "Server error ($code)"))
            return json
        } finally {
            connection.disconnect()
        }
    }

    private fun buildReportPayload(): JSONObject {
        val now = System.currentTimeMillis()
        val start = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val stats = manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, now) ?: emptyList()
        val meaningful = stats.filter { it.totalTimeInForeground > 0L && it.packageName != packageName }
            .sortedByDescending { it.totalTimeInForeground }
            .take(250)
        val totalMinutes = meaningful.sumOf { TimeUnit.MILLISECONDS.toMinutes(it.totalTimeInForeground) }
            .coerceAtMost(1440).toInt()

        val usage = JSONArray()
        meaningful.forEach { item ->
            usage.put(JSONObject()
                .put("packageName", item.packageName)
                .put("label", appLabel(item.packageName))
                .put("minutes", TimeUnit.MILLISECONDS.toMinutes(item.totalTimeInForeground).toInt()))
        }

        val installed = JSONArray()
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val launchables = packageManager.queryIntentActivities(intent, PackageManager.MATCH_ALL)
        launchables.asSequence()
            .map { it.activityInfo.packageName }
            .filter { it != packageName }
            .distinct()
            .sortedBy { appLabel(it).lowercase(Locale.getDefault()) }
            .take(300)
            .forEach { packageName ->
                installed.put(JSONObject().put("packageName", packageName).put("label", appLabel(packageName)))
            }

        return JSONObject()
            .put("date", SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now)))
            .put("totalMinutes", totalMinutes)
            .put("usage", usage)
            .put("installedApps", installed)
    }

    private fun appLabel(packageName: String): String {
        return try {
            val info = packageManager.getApplicationInfo(packageName, 0)
            packageManager.getApplicationLabel(info).toString()
        } catch (_: Exception) {
            packageName
        }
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
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        val stats: List<UsageStats> = manager.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY, startCalendar.timeInMillis, System.currentTimeMillis()
        ) ?: emptyList()

        val meaningful = stats.filter { it.totalTimeInForeground > 0L && it.packageName != packageName }
            .sortedByDescending { it.totalTimeInForeground }.take(12)
        val total = meaningful.sumOf { it.totalTimeInForeground }
        val output = StringBuilder()
        output.append("Date: ").append(DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date()))
            .append("\nTotal shown app time: ").append(formatDuration(total)).append("\n\n")
        if (meaningful.isEmpty()) {
            output.append("No app-usage records were returned yet. Use the device normally and refresh later.")
        } else {
            meaningful.forEachIndexed { index, item ->
                output.append(index + 1).append(". ").append(appLabel(item.packageName))
                    .append(" (").append(item.packageName).append(")\n   ")
                    .append(formatDuration(item.totalTimeInForeground)).append("\n\n")
            }
        }
        report.text = output.toString()
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), packageName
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
