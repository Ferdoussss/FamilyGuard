# FamilyGuard

A transparent, consent-based Android app-usage reporting and parental-controls project.

## What it currently does

### Android phone app
- Shows a clear explanation of what FamilyGuard shares and what it does not collect.
- Requires the phone user to grant Android Usage Access manually in Settings.
- Lets the phone user start a visible pairing flow and share a temporary one-time code with the parent.
- Shares app-usage summaries only after the parent claims the pairing code.
- Shows today's usage summary, permission state, pairing state and last successful sync.
- Supports manual sync and user-initiated disconnect.
- Schedules network-constrained background sync approximately every 6 hours. Android may defer background work.
- Stores the device bearer token encrypted with an Android Keystore key.

### Optional activity categories (each one off until the phone user turns it on)
- **Notifications**, including chat-app sender and message text, and a record when a notification is removed.
- **Call log**: number, saved contact name, call type and duration, plus entries removed from the phone.
- **SMS**: text, address, sent or received, plus messages removed from the phone.
- Each category needs its own confirmation dialog, and the call-log and SMS categories also need the Android runtime permission. A permanent "FamilyGuard is sharing activity" notification appears while notification capture is on.
- Banking, authenticator and password-manager apps are skipped. One-time codes are replaced on the phone and again on the server, so they are never stored.
- Everything is written to an on-device queue first and uploaded in small batches, so a lost connection delays delivery instead of losing data.
- Switching a category off also discards that category's queued-but-unsent items on the phone, so consent withdrawn mid-flight is honoured.

### Parent dashboard and backend
- Parent can claim a pairing code.
- Dashboard can display usage summaries and save daily screen-time, app-package and website-domain rules.
- Device activity view with tabs for notifications, chat apps, SMS, calls, sign-in alerts and items deleted on the phone, plus search, paging, CSV export and a pause switch.
- Stage 2 backend supports geofence and alert data structures, but location collection is not enabled in the Android app.

## How quickly data reaches the dashboard

A captured notification is uploaded about two seconds after it arrives, debounced so a
burst leaves as one request. While the app process is alive it also runs a 30-second
heartbeat that flushes the queue, refreshes the parent's settings, and updates the status
notification; the call log, SMS store and usage report keep slower cadences (2 and 10
minutes) because they are provider reads, not uploads.

Nothing is dropped when the phone is offline. Rows stay in a local SQLite outbox and
WorkManager retries them with a network constraint, including after a reboot. The 30-second
loop is what makes the dashboard current; WorkManager is the backstop.

## Dashboard internals

The console is one HTML document with a hash router; every section is a function that
renders into `#main`. Three rules keep it predictable:

- **Routing.** `#/apps`, `#/devices` and the rest render in place. The router listens to
  `hashchange` once, ignores a repeat of the route already on screen, and rewrites unknown
  hashes to `#/overview` with `replace()` so Back never bounces. Nothing in the console calls
  `location.reload()`; language and theme switch in place.
- **Session.** The parent token lives in `localStorage`. On load the console confirms it with
  one `/api/overview` call before painting anything, so a refresh or a browser restart lands
  straight on the requested page. Only a 401 or 403 ends a session, and it says so on the
  pairing screen. A network failure or a 5xx never logs anyone out.
- **Requests.** One client adds the bearer header, aborts after 15 seconds, caches GET
  responses for ten seconds and shares a single promise between identical in-flight calls.
  Mutations clear the cache. A failed page shows a retry button; a dead network shows an
  offline bar and keeps the last data on screen.

Filters on the Activity, Communications, Screen Time and Reports pages are remembered per
route, so navigating away and back keeps the selection.

## Dashboard tests

`npm test` runs the backend suite plus `test/dashboard.test.mjs`, which loads the real
`DASHBOARD_HTML` in jsdom and drives it: all thirteen routes render, navigation never
reloads the document, a stored token restores the session, a 401 returns to pairing and
clears storage, a 500 and an offline fetch keep the session, revisiting a route does not
refetch, Back and Forward land on the right page, filters survive navigation, and every
`/api/...` path the UI calls is exercised against the real worker handlers (no 404, no
401). Run only the console tests with `npm run test:dashboard`.

## Important limitations

- Saved screen-time, app and website rules are configuration only. Android-side enforcement/blocking is NOT implemented.
- Geofence storage exists in the backend, but the Android app does not request location permission or upload location.
- Push notifications/alerts are not implemented.
- Sync is not guaranteed to run exactly on schedule; Android battery and network policies can delay it.
- Notification, call-log and SMS capture depend on permissions the phone user can revoke at any time, and on Android delivering the data. Revoking a permission stops collection without warning the parent.
- "Deleted on phone" means FamilyGuard saw the item before it disappeared and noticed the gap at the next sync. An item deleted before FamilyGuard ever saw it cannot be recovered, and nothing is recovered from an app's private database.
- Reading SMS and call logs uses permissions Google restricts for Play Store distribution. This build is for personal, sideloaded use only.
- Parent dashboard authentication currently uses a bearer token in browser localStorage. Use only a private, trusted browser/device.
- This is not a production-ready release. A real Android device is required to verify permissions, pairing, token migration, sync and disconnect before relying on it.

## Privacy and consent

FamilyGuard is designed to remain visible. The device user must open the app, grant Usage Access in Android Settings, and explicitly start pairing. The parent must claim the one-time code before anything is shared.

The optional categories work the same way: each one is off by default, each one has its own confirmation dialog that states exactly what will be stored, and each one can be switched off again from the phone at any time. The parent dashboard can pause everything, but it cannot switch a category on remotely. There is no icon hiding, no stealth mode and no way to enable a category without the phone user's action.

The app does not collect keystrokes, screen recordings, photos, contacts, calendars, location, app passwords or app-private databases. It does not bypass Android consent controls. One-time codes are replaced before an event leaves the phone.

Stored activity leaves the Android phone and is sent to the configured Cloudflare Worker, then stored in the connected D1 database, where the parent token holder can read and delete it. No advertising or analytics have been added.

## Activity data model

| Event type | Source | Notes |
| --- | --- | --- |
| `notification` | Notification listener | app, title, text, sender, category, sign-in flag |
| `notification_dismissed` | Notification listener | recorded when the phone user removes a notification |
| `call` / `call_deleted` | Call log provider | number, name, type, duration |
| `sms` / `sms_deleted` | SMS provider | address, body, direction |
| `app_usage` | UsageStats | package, label, foreground time, UTC day |
| `device_status` | reserved | battery and screen state, not currently sent |

Endpoints on the Worker:

- `POST /api/events` — device bearer token, batches of up to 50 events, idempotent per `(device, dedupe)`.
- `GET /api/events` — parent bearer token; filters `type`, `kind`, `login`, `q`, `from`, `to`, `limit`, `offset`.
- `GET /api/events/stats` — counts by type and kind plus top apps by foreground time.
- `GET /api/events/export.csv` — same filters, CSV download.
- `GET`/`POST /api/events/pause` — read or change the pause switch.
- `DELETE /api/events` — remove all stored activity for the paired device. The dashboard exposes this as "Delete stored activity".

Stored activity is kept for 90 days. Each ingest batch also clears that device's expired rows, so the database stays bounded without a scheduled job.

## Project structure

- `app/` — Android Kotlin application.
- `backend/legacy-v02/` — integrated Worker candidate and Stage 2 adapter for the existing legacy production schema.
- `backend/legacy-v02/0003_legacy_v02_stage2.sql` — additive Stage 2 migration for that legacy schema.
- `backend/legacy-v02/0004_legacy_v02_events.sql` — additive activity-event migration (`fg_events`, `fg_device_settings`).
- `backend/legacy-v02/events.js` — event validation, redaction, ingest, query, stats, CSV and pause routes.
- `parent-dashboard/` — standalone visual prototype; the live dashboard is served by the Worker.
- `PROJECT-STATUS.md` — current implementation, safety boundaries, verification history and remaining work.
- `.github/workflows/` — build and backend workflows.

## Build a debug APK from GitHub on iPhone

A debug APK can be built by GitHub Actions without installing Android Studio on the iPhone:

1. Open this repository in Safari.
2. Open the **Actions** tab.
3. Select **Build FamilyGuard APK**.
4. Open a successful run and download the `FamilyGuard-debug-apk` artifact.
5. Extract the ZIP; it contains `app-debug.apk`.
6. Transfer the APK to an Android test phone and install it.

The APK is a debug/test build, not a production-signed release. GitHub Actions usage may be subject to account/repository limits. Do not enable paid usage or upgrade.

## Tests

- `cd backend && npm run check && npm test` — Worker syntax plus unit tests for validation, redaction and normalization.
- `cd backend && python3 legacy-v02/migration_test.py` — migrations against the legacy schema, including cascade behaviour.
- `gradle testDebugUnitTest` — JVM tests for the on-phone filters. They use the same vectors as the Worker tests so the two redaction rules cannot drift apart.

## Technical requirements

- Android 8.0 (API 26) or later.
- Internet connection for pairing and cloud sync.
- Usage Access granted manually by the device user.
- Optional: Notification access, Call-log permission and SMS permission, each granted by the device user.
- Parent dashboard access to the configured Cloudflare Worker.

## Deployment safety

The Stage 2 migration has NOT been applied to production, and the integrated Stage 2 Worker has NOT been deployed. Do not apply the migration to the production database or trigger the production deployment workflow without:
- a verified restorable backup,
- a genuinely free isolated staging environment,
- successful staging validation, and
- separate explicit owner approval.

No billing, paid API, paid hosting plan or payment method should be enabled for this project. If a service's free limits, payment requirements or availability are uncertain, do not integrate it.

## Roadmap

1. Build and verify the current Android source on a real test device, including each activity category.
2. Verify Cloudflare access and free-plan status without enabling billing.
3. Apply `0003` and `0004` and validate the Worker in isolated free staging, if available.
4. Only then consider production rollout with separate approval.
5. Design any future Android enforcement only through officially supported mechanisms and explicit, visible device-user consent.
