package org.familyguard.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Telephony
import org.json.JSONObject
import java.util.UUID

/**
 * Reads SMS only after the phone user grants both the category consent and the
 * Android permission. Sent and received messages are both captured, drafts are not.
 * A rolling 30-day identifier window notices messages that disappeared from the
 * phone, which is how a deleted SMS still shows up in the dashboard.
 */
object SmsCollector {
    private const val CURSOR = "sms_last_date"
    private const val WINDOW_DAYS = 30L
    private const val MAX_PER_SYNC = 400
    private val URI: Uri = Uri.parse("content://sms")

    fun sync(context: Context): Int {
        if (!CollectorConsent.isEnabled(context, CollectorConsent.SMS)) return 0
        if (context.checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
            return 0
        }
        val last = EventOutbox.getLong(context, CURSOR, 0L)
        var newest = last
        var added = 0
        context.contentResolver.query(
            URI,
            arrayOf("_id", "address", "body", "date", "type"),
            "date > ?",
            arrayOf(last.toString()),
            "date ASC"
        )?.use { cursor ->
            while (cursor.moveToNext() && added < MAX_PER_SYNC) {
                val id = cursor.getLong(0)
                val date = cursor.getLong(3)
                val type = cursor.getInt(4)
                if (type == Telephony.Sms.MESSAGE_TYPE_DRAFT) continue
                val payload = JSONObject()
                    .put("address", cursor.getString(1).orEmpty().take(40))
                    .put("body", cursor.getString(2).orEmpty().take(1000))
                    .put("direction", if (isOutgoing(type)) "out" else "in")
                val event = PendingEvent(
                    id = UUID.randomUUID().toString(),
                    type = "sms",
                    ts = date,
                    ref = "sms:$id",
                    dedupe = "sms:$id",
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
            URI,
            arrayOf("_id"),
            "date >= ?",
            arrayOf(since.toString()),
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) current.add("sms:" + cursor.getLong(0))
        }
        for (ref in EventOutbox.diffAndStore(context, "sms", current, since)) {
            EventOutbox.enqueue(
                context,
                PendingEvent(
                    id = UUID.randomUUID().toString(),
                    type = "sms_deleted",
                    ts = System.currentTimeMillis(),
                    ref = ref,
                    dedupe = "smsdeleted:$ref",
                    payload = JSONObject().put("direction", "in")
                )
            )
        }
    }

    private fun isOutgoing(type: Int): Boolean = when (type) {
        Telephony.Sms.MESSAGE_TYPE_SENT,
        Telephony.Sms.MESSAGE_TYPE_OUTBOX,
        Telephony.Sms.MESSAGE_TYPE_FAILED,
        Telephony.Sms.MESSAGE_TYPE_QUEUED -> true
        else -> false
    }
}
