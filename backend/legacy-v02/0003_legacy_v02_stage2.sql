-- Additive Stage 2 schema for the deployed FamilyGuard v0.2.0 schema.
-- Does not alter or rename the existing devices table or existing report data.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS fg_screen_time_limits (
  device_id TEXT PRIMARY KEY,
  daily_limit_minutes INTEGER NOT NULL DEFAULT 120 CHECK(daily_limit_minutes BETWEEN 1 AND 1440),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fg_app_policies (
  device_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_name TEXT,
  action TEXT NOT NULL CHECK(action IN ('allow','block')),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(device_id, package_name),
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fg_web_policies (
  device_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('allow','block')),
  category TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(device_id, domain),
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fg_geofences (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
  radius_m INTEGER NOT NULL CHECK(radius_m BETWEEN 50 AND 10000),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fg_geofences_device ON fg_geofences(device_id, enabled);

CREATE TABLE IF NOT EXISTS fg_device_locations (
  device_id TEXT PRIMARY KEY,
  latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
  accuracy_m REAL,
  recorded_at INTEGER NOT NULL,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fg_geofence_state (
  geofence_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  inside INTEGER NOT NULL CHECK(inside IN (0,1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(geofence_id, device_id),
  FOREIGN KEY(geofence_id) REFERENCES fg_geofences(id) ON DELETE CASCADE,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fg_alerts (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fg_alerts_device_time ON fg_alerts(device_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fg_usage_snapshots (
  device_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_name TEXT,
  foreground_ms INTEGER NOT NULL CHECK(foreground_ms BETWEEN 0 AND 86400000),
  synced_at INTEGER NOT NULL,
  PRIMARY KEY(device_id, usage_date, package_name),
  FOREIGN KEY(device_id) REFERENCES devices(device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fg_usage_date_device ON fg_usage_snapshots(device_id, usage_date);
