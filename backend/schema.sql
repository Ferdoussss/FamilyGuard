-- FamilyGuard Remote Reports schema
-- Stores one latest report per explicitly paired Android device.
-- Do not run until the owner approves cloud storage of app-usage data.

CREATE TABLE IF NOT EXISTS devices (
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

CREATE INDEX IF NOT EXISTS idx_devices_pair_code ON devices(pair_code_hash);
CREATE INDEX IF NOT EXISTS idx_devices_parent_token ON devices(parent_token_hash);

-- Short-lived pairing-code attempt limiter (stores only a hash of the requester IP).
CREATE TABLE IF NOT EXISTS pair_attempts (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
