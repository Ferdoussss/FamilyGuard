package org.familyguard.app

import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.security.SecureRandom
import java.util.concurrent.TimeUnit

/**
 * Explicit, user-approved, manual FamilyGuard cloud synchronization.
 * Credentials are stored only in this app's private, non-backed-up storage.
 * Notification content is never included in a report.
 */
object FamilyGuardRemote {
    const val API_BASE_URL = "https://familyguard-api.hedi-jamshid420.workers.dev"
    private const val PREFS = "familyguard_remote_credentials"
    private const val DEVICE_ID_KEY = "device_id"
    private const val DEVICE_TOKEN_KEY = "device_token"

    data class Credentials(val deviceId: String, val deviceToken: String)

    fun getCredentials(context: Context): Credentials? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val id = prefs.getString(DEVICE_ID_KEY, null)
        val token = prefs.getString(DEVICE_TOKEN_KEY, null)
        return if (!id.isNullOrBlank() && !token.isNullOrBlank()) Credentials(id, token) else null
    }

    fun getOrCreateCredentials(context: Context): Credentials {
        getCredentials(context)?.let { return it }
        val random = ByteArray(32)
        SecureRandom().nextBytes(random)
        val token = Base64.encodeToString(
            random,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        )
        val credentials = Credentials(UUID.randomUUID().toString(), token)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(DEVICE_ID_KEY, credentials.deviceId)
            .putString(DEVICE_TOKEN_KEY, credentials.deviceToken)
            .apply()
        return credentials
    }

    fun clearCredentials(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun startPairing(credentials: Credentials): JSONObject {
        val body = JSONObject()
            .put("deviceId", credentials.deviceId)
            .put("deviceToken", credentials.deviceToken)
            .put("consent", true)
        return request("/api/pair/start", "POST", body, null)
    }

    fun uploadReport(credentials: Credentials, report: JSONObject): JSONObject {
        return request("/api/report", "POST", report, credentials.deviceToken)
    }

    fun revokePairing(credentials: Credentials): JSONObject {
        return request("/api/pair/revoke", "POST", JSONObject(), credentials.deviceToken)
    }

    fun buildReport(context: Context): JSONObject {
        val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val start = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val stats: List<UsageStats> = manager.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            start.timeInMillis,
            System.currentTimeMillis()
        ) ?: emptyList()

        val usageStats = stats
            .filter { it.totalTimeInForeground > 0L && it.packageName != context.packageName }
            .sortedByDescending { it.totalTimeInForeground }
            .take(250)

        val usage = JSONArray()
        usageStats.forEach { item ->
            usage.put(
                JSONObject()
                    .put("packageName", item.packageName)
                    .put("label", appLabel(context, item.packageName))
                    .put("minutes", TimeUnit.MILLISECONDS.toMinutes(item.totalTimeInForeground).toInt())
            )
        }

        val launchIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val activities = if (Build.VERSION.SDK_INT >= 33) {
            context.packageManager.queryIntentActivities(
                launchIntent,
                PackageManager.ResolveInfoFlags.of(0)
            )
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.queryIntentActivities(launchIntent, 0)
        }

        val installedApps = JSONArray()
        activities
            .distinctBy { it.activityInfo?.packageName ?: "" }
            .filter { !it.activityInfo?.packageName.isNullOrBlank() }
            .take(300)
            .forEach { info ->
                val packageName = info.activityInfo.packageName
                installedApps.put(
                    JSONObject()
                        .put("packageName", packageName)
                        .put("label", info.loadLabel(context.packageManager).toString().take(100))
                )
            }

        val totalMinutes = usageStats.sumOf {
            TimeUnit.MILLISECONDS.toMinutes(it.totalTimeInForeground)
        }.coerceIn(0L, 1440L)

        return JSONObject()
            .put("date", SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()))
            .put("totalMinutes", totalMinutes)
            .put("usage", usage)
            .put("installedApps", installedApps)
    }

    private fun appLabel(context: Context, packageName: String): String {
        return try {
            val info = context.packageManager.getApplicationInfo(packageName, 0)
            context.packageManager.getApplicationLabel(info).toString().take(100)
        } catch (_: Exception) {
            packageName
        }
    }

    private fun request(
        path: String,
        method: String,
        body: JSONObject,
        bearerToken: String?
    ): JSONObject {
        val connection = (URL(API_BASE_URL + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 15000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
        }

        try {
            connection.outputStream.use { output ->
                output.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = stream?.use { input ->
                BufferedReader(InputStreamReader(input, Charsets.UTF_8)).readText()
            }.orEmpty()
            val response = try {
                JSONObject(responseText)
            } catch (_: Exception) {
                JSONObject().put("error", "The server returned an unreadable response (HTTP $status).")
            }
            if (status !in 200..299) {
                throw IllegalStateException(response.optString("error").ifBlank {
                    "FamilyGuard server request failed (HTTP $status)."
                })
            }
            return response
        } finally {
            connection.disconnect()
        }
    }
}
