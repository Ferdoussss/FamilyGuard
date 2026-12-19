-- Fold "removed on the phone" into the row it belongs to.
--
-- Dismissals used to arrive as their own fg_events row, so the dashboard showed the
-- same WhatsApp notification three times: the post, the dismissal, and a third row
-- flagged as deleted. One row with a removed_at timestamp reads as a single event
-- that later disappeared from the phone.

ALTER TABLE fg_events ADD COLUMN removed_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_fg_events_removed ON fg_events(device_id, removed_at);

-- Backfill: attach the earliest dismissal to the row it refers to.
UPDATE fg_events
SET removed_at = (
  SELECT MIN(d.occurred_at_ms) FROM fg_events d
  WHERE d.device_id = fg_events.device_id
    AND d.ref = fg_events.ref
    AND d.event_type = 'notification_dismissed'
)
WHERE event_type = 'notification'
  AND ref IS NOT NULL
  AND removed_at IS NULL
  AND EXISTS (
    SELECT 1 FROM fg_events d
    WHERE d.device_id = fg_events.device_id
      AND d.ref = fg_events.ref
      AND d.event_type = 'notification_dismissed'
  );

UPDATE fg_events
SET removed_at = (
  SELECT MIN(d.occurred_at_ms) FROM fg_events d
  WHERE d.device_id = fg_events.device_id
    AND d.ref = fg_events.ref
    AND d.event_type = 'call_deleted'
)
WHERE event_type = 'call'
  AND ref IS NOT NULL
  AND removed_at IS NULL
  AND EXISTS (
    SELECT 1 FROM fg_events d
    WHERE d.device_id = fg_events.device_id
      AND d.ref = fg_events.ref
      AND d.event_type = 'call_deleted'
  );

UPDATE fg_events
SET removed_at = (
  SELECT MIN(d.occurred_at_ms) FROM fg_events d
  WHERE d.device_id = fg_events.device_id
    AND d.ref = fg_events.ref
    AND d.event_type = 'sms_deleted'
)
WHERE event_type = 'sms'
  AND ref IS NOT NULL
  AND removed_at IS NULL
  AND EXISTS (
    SELECT 1 FROM fg_events d
    WHERE d.device_id = fg_events.device_id
      AND d.ref = fg_events.ref
      AND d.event_type = 'sms_deleted'
  );

-- Drop the standalone dismissal rows that are now part of their parent row. Rows with
-- no surviving parent are kept: a notification that vanished while FamilyGuard was not
-- listening is still worth showing.
DELETE FROM fg_events
WHERE event_type = 'notification_dismissed'
  AND ref IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM fg_events e
    WHERE e.device_id = fg_events.device_id
      AND e.ref = fg_events.ref
      AND e.event_type = 'notification'
      AND e.removed_at IS NOT NULL
  );

DELETE FROM fg_events
WHERE event_type = 'call_deleted'
  AND ref IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM fg_events e
    WHERE e.device_id = fg_events.device_id
      AND e.ref = fg_events.ref
      AND e.event_type = 'call'
      AND e.removed_at IS NOT NULL
  );

DELETE FROM fg_events
WHERE event_type = 'sms_deleted'
  AND ref IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM fg_events e
    WHERE e.device_id = fg_events.device_id
      AND e.ref = fg_events.ref
      AND e.event_type = 'sms'
      AND e.removed_at IS NOT NULL
  );
