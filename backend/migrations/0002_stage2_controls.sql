PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS screen_time_limits (
  child_id TEXT PRIMARY KEY,
  daily_limit_minutes INTEGER NOT NULL DEFAULT 120 CHECK(daily_limit_minutes BETWEEN 1 AND 1440),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(child_id) REFERENCES children(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_policies (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_name TEXT,
  action TEXT NOT NULL CHECK(action IN ('allow','block')),
  updated_at INTEGER NOT NULL,
  UNIQUE(child_id, package_name),
  FOREIGN KEY(child_id) REFERENCES children(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_app_policies_child ON app_policies(child_id);

CREATE TABLE IF NOT EXISTS web_policies (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('allow','block')),
  category TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE(child_id, domain),
  FOREIGN KEY(child_id) REFERENCES children(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_web_policies_child ON web_policies(child_id);

CREATE TABLE IF NOT EXISTS geofences (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL,
  name TEXT NOT NULL,
  latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
  radius_m INTEGER NOT NULL CHECK(radius_m BETWEEN 50 AND 10000),
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(child_id) REFERENCES children(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_geofences_child ON geofences(child_id, enabled);

CREATE TABLE IF NOT EXISTS device_locations (
  device_id TEXT PRIMARY KEY,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_m REAL,
  recorded_at INTEGER NOT NULL,
  FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS geofence_state (
  geofence_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  inside INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(geofence_id, device_id),
  FOREIGN KEY(geofence_id) REFERENCES geofences(id) ON DELETE CASCADE,
  FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE CASCADE
);
