-- Audit trail for configuration changes, and parent-initiated category requests.
--
-- A request is only a request: the phone decides. Nothing here can switch a category
-- on by itself, which is the property the whole app depends on.

CREATE TABLE IF NOT EXISTS fg_audit (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fg_audit_device ON fg_audit(device_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fg_category_requests (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  category TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  decided_at INTEGER,
  decision TEXT
);

-- One pending request per category per device; decided rows stay as history.
CREATE UNIQUE INDEX IF NOT EXISTS idx_fg_category_pending
  ON fg_category_requests(device_id, category) WHERE decided_at IS NULL;

-- What the phone reports about itself, so the dashboard can show real activation state
-- instead of guessing. Written by the device on each ingest.
ALTER TABLE fg_device_settings ADD COLUMN categories TEXT;
ALTER TABLE fg_device_settings ADD COLUMN categories_at INTEGER;
