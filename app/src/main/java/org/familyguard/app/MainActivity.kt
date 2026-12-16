package org.familyguard.app

import android.app.Activity
import android.app.AppOpsManager
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.TimeUnit

private const val API = "https://familyguard-api.hedi-jamshid420.workers.dev"

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var details: TextView
    private val prefs by lazy { getSharedPreferences("familyguard_v15", Context.MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        refresh()
        if (isPaired()) SyncScheduler.schedule(this)
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) refresh()
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(28))
            setBackgroundColor(0xFFF3F6FC.toInt())
        }
        val scroll = ScrollView(this).apply { addView(root) }
        setContentView(scroll)
        root.addView(label("FamilyGuard", 30f, true))
        root.addView(label("Transparent family safety • Version 1.5.0", 14f, false))
        root.addView(space(14))
        root.addView(card("Privacy and consent",
            "App-usage summaries and app names are shared with the parent dashboard only after the phone user chooses Start pairing and the parent claims the one-time code. No messages, notification contents, contacts, calls, photos, passwords, or location are collected."))
        root.addView(space(16))
        status = label("", 15f, true)
        root.addView(status)
        root.addView(button("Open Usage Access settings") {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        })
        root.addView(button("Refresh today's usage (UTC day)") { refresh() })
        root.addView(space(12))
        root.addView(label("Parent connection", 20f, true))
        details = label("Not paired. No information is being uploaded.", 14f, false)
        root.addView(details)
        root.addView(button("Start pairing (share usage with parent)") { startPairing() })
        root.addView(button("Sync usage now") { SyncScheduler.enqueueNow(this) })
        root.addView(button("Disconnect this phone") { disconnect() })
        root.addView(space(12))
        root.addView(label("App usage (UTC day)", 20f, true))
        root.addView(card("Local usage report", "Grant Usage Access in Android Settings, then tap Refresh. Automatic sharing runs every 6 hours while paired and online. Android may delay background work to save battery."))
    }

    private fun startPairing() {
        if (isPaired()) {
            details.text = "Already paired. Disconnect first to generate a new pairing code."
            return
        }
        val deviceId = prefs.getString("device_id", null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString("device_id", it).apply()
        }
        val token = try {
            DeviceCredentialStore.getToken(this) ?: randomToken().also {
                DeviceCredentialStore.saveToken(this, it)
            }
        } catch (e: Exception) {
            details.text = "Could not access the saved device credential: ${e.message}. No pairing request was sent. Your saved credential was not changed."
            return
        }
        details.text = "Requesting a one-time pairing code…"
        Thread {
            try {
                val body = JSONObject().put("consent", true)
                    .put("deviceId", deviceId).put("deviceToken", token)
                val result = request("/api/pair/start", "POST", body, null)
                val code = result.getString("pairingCode")
                prefs.edit().putString("pairing_code", code).apply()
                SyncScheduler.schedule(this)
                runOnUiThread {
                    details.text = "Pairing code: $code\nGive this 12-digit code to the parent to enter on the FamilyGuard dashboard. It expires in 10 minutes. Pairing is not complete until the parent claims it."
                }
            } catch (e: Exception) {
                // Keep the same credential: the server may have accepted the request even if
                // the response was lost. A retry can safely replace the pending pairing code.
                prefs.edit().remove("pairing_code").apply()
                runOnUiThread {
                    details.text = "Could not start pairing: ${e.message}. Your saved device credential was kept; check the connection and try again."
                }
            }
        }.start()
    }

    private fun disconnect() {
        val token = try { DeviceCredentialStore.getToken(this) } catch (e: Exception) {
            details.text = "Saved device credential could not be unlocked: ${e.message}"
            return
        }
        if (token.isNullOrBlank()) {
            details.text = "This phone has no active pairing."
            return
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("Disconnect FamilyGuard?")
            .setMessage("This removes this phone's paired server record and stops automatic usage sharing.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Disconnect") { _, _ ->
                Thread {
                    try {
                        // Do not clear local credentials until the server confirms revocation.
                        request("/api/pair/revoke", "POST", JSONObject(), token)
                        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync")
                        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync-now")
                        DeviceCredentialStore.clearToken(this)
                        prefs.edit().remove("pairing_code")
                            .remove("last_sync").putBoolean("paired", false).apply()
                        runOnUiThread {
                            details.text = "Disconnected. The server confirmed removal and automatic sharing is stopped."
                        }
                    } catch (e: Exception) {
                        runOnUiThread {
                            details.text = "Disconnect was not confirmed: ${e.message}. Your pairing information was kept; check the internet connection and try again."
                        }
                    }
                }.start()
            }.show()
    }

    private fun refresh() {
        val pendingCode = prefs.getString("pairing_code", null)
        if (!prefs.getBoolean("paired", false) && !pendingCode.isNullOrBlank()) {
            details.text = "Pairing code: $pendingCode\nEnter it on the parent dashboard. It expires in 10 minutes."
        }
        val allowed = hasUsageAccess()
        status.text = if (allowed) "Usage Access: granted" else "Usage Access: not granted"
        if (!allowed) return
        val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        // Match the backend UTC usage_date so local and dashboard totals use the same day.
        val start = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val stats = manager.queryAndAggregateUsageStats(start, System.currentTimeMillis())?.values ?: emptyList()
        val total = stats.filter { it.packageName != packageName }.sumOf { it.totalTimeInForeground }
        status.text = "Usage Access: granted • UTC-day app time: ${duration(total)}"
        if (isPaired()) {
            val last = prefs.getLong("last_sync", 0L)
            details.text = if (last == 0L) "Paired. Waiting for first successful usage sync."
                else "Paired. Last successful sync: ${DateFormat.getDateTimeInstance().format(Date(last))}"
        } else if (details.text.isNullOrBlank()) {
            details.text = "Not paired. No information is being uploaded."
        }
    }

    private fun hasUsageAccess(): Boolean {
        val ops = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(), packageName) == AppOpsManager.MODE_ALLOWED
    }

    private fun isPaired(): Boolean = prefs.getBoolean("paired", false)

    private fun request(path: String, method: String, body: JSONObject, token: String?): JSONObject {
        val c = (URL(API + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 15000; readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
            doOutput = method != "GET"
        }
        try {
            if (method != "GET") c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(raw)
            if (code !in 200..299 || !json.optBoolean("ok", false))
                throw IllegalStateException(json.optString("error", "Server error ($code)"))
            return json
        } finally { c.disconnect() }
    }

    private fun randomToken(): String {
        val bytes = ByteArray(32); SecureRandom().nextBytes(bytes)
        return android.util.Base64.encodeToString(bytes,
            android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING)
    }

    private fun label(value: String, size: Float, bold: Boolean) = TextView(this).apply {
        text = value; textSize = size; setTextColor(0xFF172554.toInt())
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        setPadding(0, dp(5), 0, dp(5))
    }
    private fun button(value: String, action: () -> Unit) = Button(this).apply {
        text = value; isAllCaps = false; setOnClickListener { action() }
    }
    private fun card(title: String, body: String) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(12), dp(14), dp(12))
        setBackgroundColor(0xFFE5EFFD.toInt())
        addView(label(title, 16f, true)); addView(label(body, 13f, false))
    }
    private fun space(h: Int) = View(this).apply { layoutParams = LinearLayout.LayoutParams(1, dp(h)) }
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun duration(ms: Long): String {
        val mins = TimeUnit.MILLISECONDS.toMinutes(ms)
        return "${mins / 60}h ${mins % 60}m"
    }
}