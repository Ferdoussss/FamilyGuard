package org.familyguard.app

import android.app.Activity
import android.app.AppOpsManager
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var report: TextView
    private lateinit var remoteStatus: TextView
    private lateinit var pairingCode: EditText
    private lateinit var childName: EditText
    private val executor = Executors.newSingleThreadExecutor()
    private val prefs by lazy {
        getSharedPreferences("familyguard_remote", Context.MODE_PRIVATE)
    }
    private val apiBaseUrl =
        "https://familyguard-api.hedi-jamshid420.workers.dev"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        refreshReport()
        refreshConnection()
        if (isPaired()) scheduleAutomaticHealthSync()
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
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(28))
            setBackgroundColor(0xFFF3F6FC.toInt())
        }
        scroll.addView(root)
        setContentView(scroll)

        root.addView(text("FamilyGuard", 30f, true, 0xFF142B55.toInt()))
        root.addView(text("Family device safety • Version 1.4.0", 14f, false, 0xFF64748B.toInt()))
        root.addView(space(16))

        root.addView(card(
            "Your privacy matters",
            "This app shows app-usage time on this phone. If you approve pairing, it sends only basic device health (battery and charging status) automatically every 6 hours. Usage reports stay on this phone in this version. It does not read messages, contacts, photos, passwords, or other apps' notification contents."
        ))
        root.addView(space(16))

        status = text("", 15f, true, 0xFF0F172A.toInt())
        root.addView(status)
        root.addView(button("Open Usage Access settings") {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        })
        root.addView(button("Refresh today's usage") { refreshReport() })
        root.addView(space(18))

        root.addView(text("Parent dashboard connection", 20f, true, 0xFF142B55.toInt()))
        remoteStatus = text("", 14f, false, 0xFF334155.toInt())
        remoteStatus.setPadding(0, dp(8), 0, dp(8))
        root.addView(remoteStatus)

        childName = EditText(this).apply {
            hint = "Child profile name"
            singleLine = true
            setText(prefs.getString("child_name", "Child"))
        }
        root.addView(childName)

        pairingCode = EditText(this).apply {
            hint = "8-character code from parent dashboard"
            singleLine = true
            setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
            filters = arrayOf(android.text.InputFilter.LengthFilter(8))
        }
        root.addView(pairingCode)

        root.addView(button("Connect to parent dashboard") { redeemPairingCode() })
        root.addView(button("Sync device status now") { syncHealthNow() })
        root.addView(button("Disconnect this phone") { confirmDisconnect() })

        root.addView(space(18))
        root.addView(text("Today's app usage", 20f, true, 0xFF142B55.toInt()))
        report = text("Grant Usage Access, then refresh.", 14f, false, 0xFF334155.toInt())
        report.setPadding(dp(14), dp(14), dp(14), dp(14))
        report.setBackgroundColor(0xFFFFFFFF.toInt())
        root.addView(report)
        root.addView(space(18))
        root.addView(text(
            "Background sync: basic device health every 6 hours when paired and connected to the internet. App usage remains local until a supported usage-upload API is added.",
            12f, false, 0xFF64748B.toInt()
        ))
    }

    private fun redeemPairingCode() {
        if (isPaired()) {
            remoteStatus.text = "This phone is already paired. Disconnect it before pairing again."
            return
        }
        val code = pairingCode.text.toString().trim().uppercase(Locale.US)
        val name = childName.text.toString().trim()
        if (!code.matches(Regex("[A-Z2-9]{8}"))) {
            remoteStatus.text = "Enter the 8-character pairing code shown on the parent dashboard."
            return
        }
        if (name.isBlank() || name.length > 80) {
            remoteStatus.text = "Enter a profile name (maximum 80 characters)."
            return
        }

        remoteStatus.text = "Connecting securely…"
        executor.execute {
            try {
                val body = JSONObject()
                    .put("code", code)
                    .put("deviceName", Build.MODEL ?: "Android device")
                    .put("childName", name)
                    .put("androidVersion", Build.VERSION.RELEASE)
                    .put("appVersion", "1.4.0")
                val response = request("/api/v1/pairing/redeem", "POST", body, null)
                val data = response.getJSONObject("data")
                val token = data.getString("deviceToken")
                prefs.edit()
                    .putString("device_token", token)
                    .putString("device_id", data.getString("deviceId"))
                    .putString("child_id", data.getString("childId"))
                    .putString("child_name", name)
                    .apply()
                scheduleAutomaticHealthSync()
                runOnUiThread {
                    pairingCode.text.clear()
                    refreshConnection()
                    remoteStatus.text = "Connected. Basic device health will sync automatically every 6 hours."
                }
            } catch (e: Exception) {
                runOnUiThread {
                    remoteStatus.text = "Connection failed: ${e.message ?: "network error"}"
                }
            }
        }
    }

    private fun syncHealthNow() {
        val token = prefs.getString("device_token", null)
        if (token.isNullOrBlank()) {
            remoteStatus.text = "Connect to the parent dashboard first."
            return
        }
        remoteStatus.text = "Sending device health…"
        executor.execute {
            try {
                HealthSync.send(this, token)
                runOnUiThread {
                    prefs.edit().putLong("last_health_sync", System.currentTimeMillis()).apply()
                    remoteStatus.text = "Device health synchronized successfully."
                }
            } catch (e: Exception) {
                runOnUiThread {
                    remoteStatus.text = "Sync failed: ${e.message ?: "network error"}"
                }
            }
        }
    }

    private fun scheduleAutomaticHealthSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val request = PeriodicWorkRequestBuilder<HealthSyncWorker>(6, TimeUnit.HOURS)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "familyguard-health-sync",
            ExistingPeriodicWorkPolicy.KEEP,
            request
        )
    }

    private fun confirmDisconnect() {
        if (!isPaired()) {
            remoteStatus.text = "This phone is not paired."
            return
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("Disconnect this phone?")
            .setMessage("Automatic health syncing will stop and this phone's saved pairing credential will be deleted. The parent should also unlink this device in the dashboard to remove its server record.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Disconnect") { _, _ ->
                WorkManager.getInstance(this).cancelUniqueWork("familyguard-health-sync")
                prefs.edit().clear().apply()
                refreshConnection()
                remoteStatus.text = "Disconnected on this phone. Ask the parent to unlink the device in the dashboard."
            }
            .show()
    }

    private fun refreshConnection() {
        remoteStatus.text = if (isPaired()) {
            val last = prefs.getLong("last_health_sync", 0L)
            val lastText = if (last == 0L) "No successful sync recorded yet."
                else "Last device-health sync: ${DateFormat.getDateTimeInstance().format(Date(last))}"
            "Paired with parent dashboard. $lastText"
        } else {
            "Not paired. No device information is being uploaded."
        }
    }

    private fun isPaired(): Boolean =
        !prefs.getString("device_token", null).isNullOrBlank()

    private fun request(
        path: String,
        method: String,
        body: JSONObject,
        token: String?
    ): JSONObject {
        val connection = (URL(apiBaseUrl.trimEnd('/') + path)
            .openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            doOutput = true
        }
        try {
            connection.outputStream.use {
                it.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val responseText = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(responseText)
            if (code !in 200..299) {
                val message = json.optString("message", "Server error ($code)")
                throw IllegalStateException(message)
            }
            if (!json.optBoolean("ok", false)) {
                throw IllegalStateException(json.optString("message", "Server rejected the request"))
            }
            return json
        } finally {
            connection.disconnect()
        }
    }

    private fun refreshReport() {
        val allowed = hasUsageAccess()
        status.text = if (allowed) "Usage Access: granted" else "Usage Access: not granted"
        if (!allowed) {
            report.text = "Android requires manual approval. Open Usage Access settings, select FamilyGuard, enable access, then return here."
            return
        }

        val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val start = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val stats: List<UsageStats> =
            manager.queryAndAggregateUsageStats(start, System.currentTimeMillis())?.values?.toList()
                ?: emptyList()
        val meaningful = stats
            .filter { it.totalTimeInForeground > 0L && it.packageName != packageName }
            .sortedByDescending { it.totalTimeInForeground }
            .take(15)

        val total = meaningful.sumOf { it.totalTimeInForeground }
        val output = StringBuilder()
        output.append("Date: ")
            .append(DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date()))
            .append("\nTotal shown app time: ")
            .append(formatDuration(total))
            .append("\n\n")
        if (meaningful.isEmpty()) {
            output.append("No usage records are available yet. Use the phone normally and refresh.")
        } else {
            meaningful.forEachIndexed { index, item ->
                output.append(index + 1).append(". ")
                    .append(appLabel(item.packageName))
                    .append("\n   ")
                    .append(formatDuration(item.totalTimeInForeground))
                    .append("\n\n")
            }
        }
        report.text = output.toString()
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        return appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(),
            packageName
        ) == AppOpsManager.MODE_ALLOWED
    }

    private fun appLabel(packageName: String): String = try {
        val info = packageManager.getApplicationInfo(packageName, 0)
        packageManager.getApplicationLabel(info).toString()
    } catch (_: Exception) {
        packageName
    }

    private fun formatDuration(ms: Long): String {
        val minutes = TimeUnit.MILLISECONDS.toMinutes(ms)
        val hours = minutes / 60
        val remaining = minutes % 60
        return if (hours > 0) "${hours}h ${remaining}m" else "${remaining}m"
    }

    private fun card(title: String, body: String): View {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            setBackgroundColor(0xFFE5EFFD.toInt())
        }
        box.addView(text(title, 17f, true, 0xFF173A70.toInt()))
        box.addView(space(5))
        box.addView(text(body, 13f, false, 0xFF334155.toInt()))
        return box
    }

    private fun button(label: String, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setOnClickListener { action() }
        }

    private fun text(value: String, size: Float, bold: Boolean, color: Int): TextView =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(4), 0, dp(4))
        }

    private fun space(height: Int): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(1, dp(height))
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()
}
