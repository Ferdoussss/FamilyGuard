import sqlite3
import unittest
from pathlib import Path


LEGACY_SCHEMA = """
CREATE TABLE devices (
  device_id TEXT PRIMARY KEY,
  device_token_hash TEXT NOT NULL,
  parent_token_hash TEXT UNIQUE,
  pair_code_hash TEXT,
  pair_expires_at INTEGER,
  consent_at INTEGER NOT NULL,
  last_seen INTEGER,
  report_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE pair_attempts (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
"""


class Stage2MigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(LEGACY_SCHEMA)
        self.db.execute(
            "INSERT INTO devices(device_id, device_token_hash, consent_at, report_json, created_at) "
            "VALUES(?, ?, ?, ?, ?)",
            ("legacy-device-1", "hashed-token", 100, '{"totalMinutes":12}', 90),
        )
        migration = Path(__file__).with_name("0003_legacy_v02_stage2.sql").read_text()
        self.db.executescript(migration)
        events_migration = Path(__file__).with_name("0004_legacy_v02_events.sql").read_text()
        self.db.executescript(events_migration)

    def tearDown(self):
        self.db.close()

    def test_creates_all_eight_stage2_tables(self):
        actual = {
            row[0] for row in self.db.execute(
                "SELECT name FROM sqlite_schema WHERE type='table'"
            )
        }
        expected = {
            "fg_screen_time_limits", "fg_app_policies", "fg_web_policies",
            "fg_geofences", "fg_device_locations", "fg_geofence_state",
            "fg_alerts", "fg_usage_snapshots",
        }
        self.assertTrue(expected.issubset(actual))

    def test_preserves_existing_device_and_report(self):
        row = self.db.execute(
            "SELECT device_id, report_json FROM devices WHERE device_id=?",
            ("legacy-device-1",),
        ).fetchone()
        self.assertEqual(row, ("legacy-device-1", '{"totalMinutes":12}'))

    def test_rejects_orphan_child_rows(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO fg_screen_time_limits(device_id, daily_limit_minutes, timezone, updated_at) "
                "VALUES(?, ?, ?, ?)",
                ("missing-device", 120, "UTC", 100),
            )

    def test_creates_event_tables(self):
        actual = {
            row[0] for row in self.db.execute(
                "SELECT name FROM sqlite_schema WHERE type='table'"
            )
        }
        self.assertIn("fg_events", actual)
        self.assertIn("fg_device_settings", actual)

    def test_event_dedupe_key_is_unique_per_device(self):
        insert = (
            "INSERT INTO fg_events(id, device_id, client_id, event_type, occurred_at_ms, ref, "
            "dedupe_key, payload, received_at) VALUES(?,?,?,?,?,?,?,?,?)"
        )
        row = ("evt-1", "legacy-device-1", "client-1", "notification", 1, "ref-1", "notif:1", "{}", 1)
        self.db.execute(insert, row)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(insert, ("evt-2",) + row[1:])

    def test_event_dedupe_is_scoped_per_device(self):
        insert = (
            "INSERT INTO fg_events(id, device_id, client_id, event_type, occurred_at_ms, ref, "
            "dedupe_key, payload, received_at) VALUES(?,?,?,?,?,?,?,?,?)"
        )
        self.db.execute(
            "INSERT INTO devices(device_id, device_token_hash, consent_at, created_at) VALUES(?,?,?,?)",
            ("legacy-device-2", "other-token", 100, 90),
        )
        self.db.execute(insert, ("evt-1", "legacy-device-1", "c1", "sms", 1, None, "sms:1", "{}", 1))
        self.db.execute(insert, ("evt-2", "legacy-device-2", "c1", "sms", 1, None, "sms:1", "{}", 1))
        count = self.db.execute("SELECT COUNT(*) FROM fg_events").fetchone()[0]
        self.assertEqual(count, 2)

    def test_event_rows_cascade_when_device_is_removed(self):
        self.db.execute(
            "INSERT INTO fg_events(id, device_id, client_id, event_type, occurred_at_ms, ref, "
            "dedupe_key, payload, received_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("evt-1", "legacy-device-1", "c1", "call", 1, None, "call:1", "{}", 1),
        )
        self.db.execute(
            "INSERT INTO fg_device_settings(device_id, events_paused, updated_at) VALUES(?,?,?)",
            ("legacy-device-1", 1, 1),
        )
        self.db.execute("DELETE FROM devices WHERE device_id=?", ("legacy-device-1",))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM fg_events").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM fg_device_settings").fetchone()[0], 0)

    def test_device_deletion_cascades_to_stage2_rows(self):
        self.db.execute(
            "INSERT INTO fg_screen_time_limits(device_id, daily_limit_minutes, timezone, updated_at) "
            "VALUES(?, ?, ?, ?)",
            ("legacy-device-1", 120, "UTC", 100),
        )
        self.db.execute("DELETE FROM devices WHERE device_id=?", ("legacy-device-1",))
        count = self.db.execute(
            "SELECT COUNT(*) FROM fg_screen_time_limits WHERE device_id=?",
            ("legacy-device-1",),
        ).fetchone()[0]
        self.assertEqual(count, 0)


if __name__ == "__main__":
    unittest.main()
