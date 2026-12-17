package org.familyguard.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONObject

/** One captured activity item waiting to be uploaded. */
data class PendingEvent(
    val id: String,
    val type: String,
    val ts: Long,
    val ref: String?,
    val dedupe: String,
    val payload: JSONObject
)

/**
 * Durable on-device queue.
 *
 * Everything the collectors capture is written here first, so losing the network
 * never loses the record. Uploads drain this table in small batches and delete a
 * row only after the server has accepted it. The `dedupe` unique index makes a
 * resent batch harmless: the server sees the same key twice and upserts.
 */
object EventOutbox {
    private const val DB_NAME = "familyguard_events.db"
    private const val DB_VERSION = 1
    private const val MAX_ROWS = 20000

    private var helper: Helper? = null

    private class Helper(context: Context) :
        SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {

        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL(
                "CREATE TABLE outbox (" +
                    "id TEXT PRIMARY KEY, type TEXT NOT NULL, ts INTEGER NOT NULL, ref TEXT, " +
                    "dedupe TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL)"
            )
            db.execSQL("CREATE UNIQUE INDEX idx_outbox_dedupe ON outbox(dedupe)")
            db.execSQL("CREATE INDEX idx_outbox_ts ON outbox(ts)")
            db.execSQL("CREATE TABLE cursors (name TEXT PRIMARY KEY, value TEXT NOT NULL)")
            db.execSQL("CREATE TABLE seen (ref TEXT PRIMARY KEY, type TEXT NOT NULL, ts INTEGER NOT NULL)")
        }

        override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
    }

    @Synchronized
    private fun database(context: Context): SQLiteDatabase {
        val existing = helper
        if (existing != null) return existing.writableDatabase
        val created = Helper(context)
        helper = created
        return created.writableDatabase
    }

    /** Returns true when the row was new or replaced an older version of the same item. */
    @Synchronized
    fun enqueue(context: Context, event: PendingEvent): Boolean {
        val values = ContentValues().apply {
            put("id", event.id)
            put("type", event.type)
            put("ts", event.ts)
            put("ref", event.ref)
            put("dedupe", event.dedupe)
            put("payload", event.payload.toString())
            put("created_at", System.currentTimeMillis())
        }
        val row = database(context).insertWithOnConflict(
            "outbox", null, values, SQLiteDatabase.CONFLICT_REPLACE
        )
        return row != -1L
    }

    @Synchronized
    fun pendingCount(context: Context): Int {
        database(context).rawQuery("SELECT COUNT(*) FROM outbox", null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    @Synchronized
    fun peek(context: Context, limit: Int): List<PendingEvent> {
        val events = ArrayList<PendingEvent>()
        database(context).rawQuery(
            "SELECT id, type, ts, ref, dedupe, payload FROM outbox ORDER BY ts ASC LIMIT ?",
            arrayOf(limit.toString())
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val payload = try {
                    JSONObject(cursor.getString(5))
                } catch (_: Exception) {
                    JSONObject()
                }
                events.add(
                    PendingEvent(
                        id = cursor.getString(0),
                        type = cursor.getString(1),
                        ts = cursor.getLong(2),
                        ref = if (cursor.isNull(3)) null else cursor.getString(3),
                        dedupe = cursor.getString(4),
                        payload = payload
                    )
                )
            }
        }
        return events
    }

    @Synchronized
    fun delete(context: Context, ids: List<String>) {
        if (ids.isEmpty()) return
        val placeholders = ids.joinToString(",") { "?" }
        database(context).delete("outbox", "id IN ($placeholders)", ids.toTypedArray())
    }

    /**
     * Drops unsent rows for the categories the phone user just switched off, and the
     * provider identifiers tracked for them. Consent that stops collection must also
     * stop data already queued from leaving the phone.
     */
    @Synchronized
    fun purgeTypes(context: Context, types: List<String>): Int {
        if (types.isEmpty()) return 0
        val placeholders = types.joinToString(",") { "?" }
        val args = types.toTypedArray()
        val db = database(context)
        val deleted = db.delete("outbox", "type IN ($placeholders)", args)
        db.delete("seen", "type IN ($placeholders)", args)
        return deleted
    }

    /** Keeps device storage bounded; oldest rows are dropped first. */
    @Synchronized
    fun trim(context: Context) {
        database(context).execSQL(
            "DELETE FROM outbox WHERE id NOT IN (SELECT id FROM outbox ORDER BY ts DESC LIMIT $MAX_ROWS)"
        )
    }

    @Synchronized
    fun getLong(context: Context, name: String, fallback: Long): Long {
        database(context).rawQuery("SELECT value FROM cursors WHERE name = ?", arrayOf(name)).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getString(0).toLongOrNull() ?: fallback else fallback
        }
    }

    @Synchronized
    fun setLong(context: Context, name: String, value: Long) {
        database(context).execSQL(
            "INSERT OR REPLACE INTO cursors(name, value) VALUES(?, ?)",
            arrayOf(name, value.toString())
        )
    }

    @Synchronized
    fun payloadForRef(context: Context, ref: String): String? {
        database(context).rawQuery(
            "SELECT payload FROM outbox WHERE ref = ? AND type = 'notification' LIMIT 1",
            arrayOf(ref)
        ).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }

    @Synchronized
    fun recentNotificationRefs(context: Context, sinceTs: Long): List<String> {
        val refs = ArrayList<String>()
        database(context).rawQuery(
            "SELECT DISTINCT o.ref FROM outbox o WHERE o.type = 'notification' AND o.ts >= ? " +
                "AND o.ref IS NOT NULL AND NOT EXISTS (" +
                "SELECT 1 FROM outbox d WHERE d.type = 'notification_dismissed' AND d.ref = o.ref)",
            arrayOf(sinceTs.toString())
        ).use { cursor ->
            while (cursor.moveToNext()) refs.add(cursor.getString(0))
        }
        return refs
    }

    /**
     * Stores the identifiers currently visible in a system provider and returns the
     * ones that disappeared since the previous sync. A provider that returns nothing
     * is treated as "could not read", never as "everything was deleted".
     */
    @Synchronized
    fun diffAndStore(context: Context, type: String, current: Set<String>, sinceTs: Long): List<String> {
        if (current.isEmpty()) return emptyList()
        val db = database(context)
        val previous = LinkedHashSet<String>()
        db.rawQuery(
            "SELECT ref FROM seen WHERE type = ? AND ts >= ?",
            arrayOf(type, sinceTs.toString())
        ).use { cursor ->
            while (cursor.moveToNext()) previous.add(cursor.getString(0))
        }
        val removed = previous.filter { it !in current }
        val now = System.currentTimeMillis()
        db.beginTransaction()
        try {
            for (ref in removed) db.delete("seen", "ref = ?", arrayOf(ref))
            for (ref in current) {
                db.execSQL(
                    "INSERT OR REPLACE INTO seen(ref, type, ts) VALUES(?, ?, ?)",
                    arrayOf(ref, type, now)
                )
            }
            db.delete("seen", "type = ? AND ts < ?", arrayOf(type, (now - 30L * 86400000L).toString()))
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return removed
    }
}
