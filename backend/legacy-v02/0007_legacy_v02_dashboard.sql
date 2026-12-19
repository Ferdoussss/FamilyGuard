-- Dashboard v2: device self-report, daily totals for history, and sync requests.
--
-- Everything here is additive. Existing tables keep their shape; the only new columns
-- are on fg_device_settings, which already tolerates unknown keys.

CREATE TABLE IF NOT EXISTS fg_device_info (
  device_id TEXT PRIMARY KEY,
  model TEXT,
  android TEXT,
  app_version TEXT,
  battery INTEGER,
  charging INTEGER,
  network TEXT,
  reported_at INTEGER
);

-- One row per device per day, so weekly and monthly charts have a real source.
CREATE TABLE IF NOT EXISTS fg_daily_totals (
  device_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  total_minutes INTEGER NOT NULL,
  reported_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, usage_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fg_usage_snapshot
  ON fg_usage_snapshots(device_id, usage_date, package_name);

ALTER TABLE fg_device_settings ADD COLUMN sync_requested_at INTEGER;
