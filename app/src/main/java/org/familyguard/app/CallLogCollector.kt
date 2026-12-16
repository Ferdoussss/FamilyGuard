package org.familyguard.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CallLog
import org.json.JSONObject
import java.util.UUID

/**
 * Reads the call log only after the phone user grants both the category consent and
 * the Android permission. Reads are incremental (by call date) and bounded, and a
 * rolling 30-day identifier window is used to notice entries that disappeared.
 */
object CallLogCollector {
    private const val CURSOR = "call_log_last_date"
    private const val WINDOW_DAYS = 30L
    private const val MAX_PER_SYNC = 400

    fun sync(context: Context): Int {
        if (!CollectorConsent.isEnabled(context, CollectorConsent.CALLS)) return 0
        if (context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED) {
            return 0
        }
        val last = EventOutbox.getLong(context, CURSOR, 0L)
        var newest = last
        var added = 0
        val projection = arrayOf(
            CallLog.Calls._ID,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION
        )
        context.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            projection,
            "${CallLog.Calls.DATE} > ?",
            arrayOf(last.toString()),
            "${CallLog.Calls.DATE} ASC"
        )?.use { cursor ->
            while (cursor.moveToNext() && added < MAX_PER_SYNC) {
                val id = cursor.getLong(0)
                val date = cursor.getLong(4)
                val payload = JSONObject()
                    .put("number", cursor.getString(1).orEmpty().take(40))
                    .put("name", cursor.getString(2).orEmpty().take(80))
                    .put("callType", callTypeName(cursor.getInt(3)))
                    .put("duration", (cursor.getLong(5) / 1000L).coerceIn(0L, 86400L))
                val event = PendingEvent(
                    id = UUID.randomUUID().toString(),
                    type = "call",
                    ts = date,
                    ref = "call:$id",
                    dedupe = "call:$id",
                    payload = payload
                )
                if (EventOutbox.enqueue(context, event)) added++
                if (date > newest) newest = date
            }
        }
        if (newest > last) EventOutbox.setLong(context, CURSOR, newest)
        detectDeletions(context)
        return added
    }

    private fun detectDeletions(context: Context) {
        val since = System.currentTimeMillis() - WINDOW_DAYS * 86400000L
        val current = HashSet<String>()
        context.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            arrayOf(CallLog.Calls._ID),
            "${CallLog.Calls.DATE} >= ?",
            arrayOf(since.toString()),
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) current.add("call:" + cursor.getLong(0))
        }
        for (ref in EventOutbox.diffAndStore(context, "call", current, since)) {
            EventOutbox.enqueue(
                context,
                PendingEvent(
                    id = UUID.randomUUID().toString(),
                    type = "call_deleted",
                    ts = System.currentTimeMillis(),
                    ref = ref,
                    dedupe = "calldeleted:$ref",
                    payload = JSONObject().put("callType", "unknown")
                )
            )
        }
    }

    private fun callTypeName(type: Int): String = when (type) {
        CallLog.Calls.INCOMING_TYPE -> "incoming"
        CallLog.Calls.OUTGOING_TYPE -> "outgoing"
        CallLog.Calls.MISSED_TYPE -> "missed"
        CallLog.Calls.REJECTED_TYPE -> "rejected"
        CallLog.Calls.BLOCKED_TYPE -> "blocked"
        else -> "unknown"
    }
}
