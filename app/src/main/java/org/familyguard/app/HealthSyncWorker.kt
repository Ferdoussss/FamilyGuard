package org.familyguard.app

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val FAMILYGUARD_API = "https://familyguard-api.hedi-jamshid420.workers.dev"

class HealthSyncWorker(
    context: Context,
    params: WorkerParameters
) : Worker(context, params) {
    override fun doWork(): Result {
        val token = applicationContext
            .getSharedPreferences("familyguard_remote", Context.MODE_PRIVATE)
            .getString("device_token", null) ?: return Result.success()

        return try {
            HealthSync.send(applicationContext, token)
            applicationContext.getSharedPreferences("familyguard_remote", Context.MODE_PRIVATE)
                .edit().putLong("last_health_sync", System.currentTimeMillis()).apply()
            Result.success()
        } catch (_: Exception) {
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }
}

object HealthSync {
    fun send(context: Context, token: String) {
        val battery = context.registerReceiver(
            null,
            IntentFilter(Intent.ACTION_BATTERY_CHANGED)
        )
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val percent = if (level >= 0 && scale > 0) (level * 100 / scale) else -1
        val plugged = battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val charging = plugged != 0

        val body = JSONObject()
            .put("batteryLevel", percent.takeIf { it in 0..100 } ?: JSONObject.NULL)
            .put("isCharging", charging)
            .put("networkType", "connected")

        val connection = (URL("$FAMILYGUARD_API/api/v1/device/me/health")
            .openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
            doOutput = true
        }

        try {
            connection.outputStream.use {
                it.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            if (code !in 200..299) {
                throw IllegalStateException("Health sync failed ($code): $response")
            }
            val json = JSONObject(response)
            if (!json.optBoolean("ok", false)) {
                throw IllegalStateException("The server rejected the health update.")
            }
        } finally {
            connection.disconnect()
        }
    }
}
