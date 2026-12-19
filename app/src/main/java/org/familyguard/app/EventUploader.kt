package org.familyguard.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Drains [EventOutbox] to the Worker in small batches.
 *
 * A row is deleted only after the server reports it accepted. If the phone is
 * offline, or the request fails, the rows stay queued and the next scheduled run
 * retries them. The parent can also pause collection from the dashboard; in that
 * case the server stores nothing and this keeps the queue untouched.
 */
object EventUploader {
    private const val API = "https://familyguard-api.hedi-jamshid420.workers.dev"
    private const val BATCH_SIZE = 40

    data class Result(val accepted: Int, val remaining: Int, val paused: Boolean)

    private const val PREFS = "familyguard_upload_v1"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Kept so the phone screen can explain a queue that is not moving. */
    fun recordFailure(context: Context, message: String) {
        prefs(context).edit()
            .putLong("failed_at", System.currentTimeMillis())
            .putString("error", message.take(200))
            .apply()
    }

    private fun recordSuccess(context: Context, accepted: Int) {
        prefs(context).edit()
            .putLong("ok_at", System.currentTimeMillis())
            .putInt("ok_count", accepted)
            .remove("error")
            .apply()
    }

    /** One line for the phone screen: when the queue last moved, or why it did not. */
    fun lastStatus(context: Context): String {
        val store = prefs(context)
        val error = store.getString("error", null)
        val okAt = store.getLong("ok_at", 0L)
        val failedAt = store.getLong("failed_at", 0L)
        val time = java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT)
        return when {
            !error.isNullOrEmpty() && failedAt >= okAt ->
                "Last attempt " + time.format(java.util.Date(failedAt)) + ": " + error
            okAt > 0 ->
                "Last upload " + time.format(java.util.Date(okAt)) +
                    " (" + store.getInt("ok_count", 0) + " item(s) sent)"
            else -> "No upload attempted yet."
        }
    }

    fun upload(context: Context): Result {
        val decision = try {
            SetupConsentStore.readDecision(context)
        } catch (_: Exception) {
            null
        }
        if (decision != true) return Result(0, 0, false)

        val token = try {
            DeviceCredentialStore.getToken(context)
        } catch (_: Exception) {
            return Result(0, EventOutbox.pendingCount(context), false)
        } ?: return Result(0, EventOutbox.pendingCount(context), false)

        var accepted = 0
        var paused = false
        var version = ""
        try {
            version = context.packageManager
                .getPackageInfo(context.packageName, 0).versionName.orEmpty()
        } catch (_: Exception) {
            version = ""
        }

        while (true) {
            val batch = EventOutbox.peek(context, BATCH_SIZE)
            if (batch.isEmpty()) break

            val events = JSONArray()
            for (event in batch) {
                events.put(
                    JSONObject()
                        .put("id", event.id)
                        .put("type", event.type)
                        .put("ts", event.ts)
                        .put("ref", event.ref ?: JSONObject.NULL)
                        .put("dedupe", event.dedupe)
                        .put("payload", event.payload)
                )
            }

            val response = try {
                post(
                    "/api/events",
                    JSONObject()
                        .put("events", events)
                        .put("appVersion", version)
                        .put("categories", org.json.JSONArray(CollectorConsent.enabledList(context)))
                        .put("device", DeviceSelfReport.json(context)),
                    token
                )
            } catch (e: Exception) {
                // Keep every row; the next run retries.
                recordFailure(context, e.message ?: "Upload failed")
                if (e.message?.contains("(401)") == true) break
                throw e
            }

            if (response.optBoolean("paused", false)) {
                paused = true
                recordFailure(
                    context,
                    "paused from the parent dashboard, nothing is sent until it is resumed"
                )
                break
            }

            val acceptedNow = response.optInt("accepted", 0)
            val rejected = response.optInt("rejected", 0)
            if (acceptedNow == 0) {
                // Permanently invalid rows must not block the queue forever.
                if (rejected >= batch.size) EventOutbox.delete(context, batch.map { it.id })
                break
            }
            EventOutbox.delete(context, batch.map { it.id })
            accepted += acceptedNow
            if (batch.size < BATCH_SIZE) break
        }

        EventOutbox.trim(context)
        if (accepted > 0) recordSuccess(context, accepted)
        return Result(accepted, EventOutbox.pendingCount(context), paused)
    }

    private fun post(path: String, body: JSONObject, token: String): JSONObject {
        val connection = (URL(API + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 20000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
            doOutput = true
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(raw)
            if (code !in 200..299) {
                throw IllegalStateException(
                    "FamilyGuard event upload failed ($code): " + json.optString("error", "unknown")
                )
            }
            return json
        } finally {
            connection.disconnect()
        }
    }
}
