package org.familyguard.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Parent-initiated category requests.
 *
 * The dashboard can ask this phone to turn a category on. The request is fetched and
 * stored here, and the phone user sees it as a banner with Allow and Decline. Nothing
 * is enabled until they tap Allow, which is the whole point: a collector never starts
 * because a web page asked for it.
 */
object ConfigSync {
    private const val API = "https://familyguard-api.hedi-jamshid420.workers.dev"
    private const val PREFS = "familyguard_config_v1"
    private const val KEY_PENDING = "pending"

    data class Request(val id: String, val category: String)

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun pending(context: Context): List<Request> {
        val raw = prefs(context).getString(KEY_PENDING, null) ?: return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val item = array.optJSONObject(index) ?: return@mapNotNull null
                val id = item.optString("id")
                val category = item.optString("category")
                if (id.isBlank() || category.isBlank()) null else Request(id, category)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    /** Fetches pending requests. Safe to call from a worker; never throws. */
    fun refresh(context: Context) {
        val token = try {
            DeviceCredentialStore.getToken(context)
        } catch (_: Exception) {
            null
        } ?: return
        try {
            val json = call(context, "/api/config", "GET", null, token)
            val pending = json.optJSONArray("pending") ?: JSONArray()
            prefs(context).edit().putString(KEY_PENDING, pending.toString()).apply()
            if (json.optBoolean("syncRequested", false)) {
                EventSyncWorker.enqueueNow(context)
            }
        } catch (_: Exception) {
            // Keep the last known list; the next run tries again.
        }
    }

    /** Records the phone user's answer. Returns true when the server accepted it. */
    fun decide(context: Context, id: String, decision: String): Boolean {
        val token = try {
            DeviceCredentialStore.getToken(context)
        } catch (_: Exception) {
            null
        } ?: return false
        return try {
            call(
                context,
                "/api/config/decide",
                "POST",
                JSONObject().put("id", id).put("decision", decision),
                token
            ).optBoolean("ok", false)
        } catch (_: Exception) {
            false
        }
    }

    fun forget(context: Context, id: String) {
        val remaining = pending(context).filterNot { it.id == id }
        val array = JSONArray()
        remaining.forEach { array.put(JSONObject().put("id", it.id).put("category", it.category)) }
        prefs(context).edit().putString(KEY_PENDING, array.toString()).apply()
    }

    private fun call(
        context: Context,
        path: String,
        method: String,
        body: JSONObject?,
        token: String
    ): JSONObject {
        val connection = (URL(API + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
            doOutput = body != null
        }
        try {
            if (body != null) {
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            return JSONObject(raw)
        } finally {
            connection.disconnect()
        }
    }
}
