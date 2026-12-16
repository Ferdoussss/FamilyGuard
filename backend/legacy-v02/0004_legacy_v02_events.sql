-- Additive device-event schema for the deployed FamilyGuard v0.2.0 database.
-- Apply once, after 0003_legacy_v02_stage2.sql. Nothing existing is altered or renamed.
-- New tables only, so this migration is safe to re-run apart from the CREATE IF NOT EXISTS guards.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS fg_events (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at_ms INTEGER NOT NULL,
  ref TEXT,
  dedupe_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  UNIQUE(device_id, dedupe_key),
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fg_events_device_time ON fg_events(device_id, occurred_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_fg_events_device_type_time ON fg_events(device_id, event_type, occurred_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_fg_events_device_ref ON fg_events(device_id, ref);

CREATE TABLE IF NOT EXISTS fg_device_settings (
  device_id TEXT PRIMARY KEY,
  events_paused INTEGER NOT NULL DEFAULT 0 CHECK(events_paused IN (0,1)),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);
