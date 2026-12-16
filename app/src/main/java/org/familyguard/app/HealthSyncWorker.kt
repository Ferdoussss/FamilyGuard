package org.familyguard.app

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import androidx.work.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

private const val FAMILYGUARD_API = "https://familyguard-api.hedi-jamshid420.workers.dev"

class HealthSyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences("familyguard_v15", Context.MODE_PRIVATE)
        val setupAccepted = try {
            SetupConsentStore.readDecision(applicationContext) == true
        } catch (_: Exception) {
            false
        }
        // Never upload usage unless the first-run consent was explicitly accepted.
        if (!setupAccepted) return Result.success()
        val token = try { DeviceCredentialStore.getToken(applicationContext) } catch (_: Exception) { return Result.failure() } ?: return Result.success()
        return try {
            val appOps = applicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val allowed = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                android.os.Process.myUid(), applicationContext.packageName) == AppOpsManager.MODE_ALLOWED
            if (!allowed) return Result.success()
            val manager = applicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val now = System.currentTimeMillis()
            // Use UTC consistently with the Stage 2 dashboard usage_date query.
            val utc = TimeZone.getTimeZone("UTC")
            val start = java.util.Calendar.getInstance(utc).apply {
                set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0)
                set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
            }.timeInMillis
            val stats = manager.queryAndAggregateUsageStats(start, now)?.values ?: emptyList()
            val used = stats.filter { it.packageName != applicationContext.packageName && it.totalTimeInForeground > 0L }
                .sortedByDescending { it.totalTimeInForeground }.take(200)
            val dateFormatter = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = utc }
            val date = dateFormatter.format(Date())
            val usage = JSONArray()
            val snapshots = JSONArray()
            var totalMs = 0L
            used.forEach { item ->
                val ms = item.totalTimeInForeground.coerceIn(0L, 86400000L)
                totalMs += ms
                val appName = try {
                    val info = applicationContext.packageManager.getApplicationInfo(item.packageName, 0)
                    applicationContext.packageManager.getApplicationLabel(info).toString().take(120)
                } catch (_: Exception) { item.packageName }
                usage.put(JSONObject().put("packageName", item.packageName)
                    .put("label", appName).put("minutes", TimeUnit.MILLISECONDS.toMinutes(ms)))
                snapshots.put(JSONObject().put("packageName", item.packageName)
                    .put("appName", appName).put("date", date).put("foregroundMs", ms))
            }
            val report = JSONObject().put("date", date)
                .put("totalMinutes", TimeUnit.MILLISECONDS.toMinutes(totalMs).coerceAtMost(1440))
                .put("usage", usage).put("installedApps", JSONArray())
            // Re-check consent immediately before network transmission; a decline cancels queued work.
            if (isStopped || SetupConsentStore.readDecision(applicationContext) != true) return Result.success()
            request("/api/report", "POST", report, token)
            try {
                if (isStopped || SetupConsentStore.readDecision(applicationContext) != true) return Result.success()
                request("/api/usage", "POST", JSONObject().put("snapshots", snapshots), token)
            } catch (e: Exception) {
                // A 404 means the currently deployed legacy Worker has not received Stage 2 yet.
                if (e.message?.contains("(404)") != true) throw e
            }
            // Update visible sync state only after all supported uploads have completed.
            prefs.edit().putBoolean("paired", true).putLong("last_sync", System.currentTimeMillis()).apply()
            Result.success()
        } catch (_: Exception) {
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }

    private fun request(path: String, method: String, body: JSONObject, token: String): JSONObject {
        val c = (URL("$FAMILYGUARD_API$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 15000; readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
            if (method != "GET") doOutput = true
        }
        try {
            if (method != "GET") c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(raw)
            if (code !in 200..299 || !json.optBoolean("ok", false))
                throw IllegalStateException("FamilyGuard API request failed ($code).")
            return json
        } finally { c.disconnect() }
    }
}

object SyncScheduler {
    fun schedule(context: Context) {
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val work = PeriodicWorkRequestBuilder<HealthSyncWorker>(6, TimeUnit.HOURS)
            .setConstraints(constraints).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "familyguard-usage-sync", ExistingPeriodicWorkPolicy.KEEP, work)
    }
    fun enqueueNow(context: Context) {
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val work = OneTimeWorkRequestBuilder<HealthSyncWorker>().setConstraints(constraints).build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "familyguard-usage-sync-now", ExistingWorkPolicy.REPLACE, work)
    }
}