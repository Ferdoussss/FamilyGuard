# Legacy v0.2 Stage 2 adapter

This adapter is specifically for the deployed Worker schema inspected on 2026-12-16. It does not use the incompatible Stage 1 JWT schema.

## Safety and compatibility
- Existing routes remain unchanged: /api/health, /api/pair/start, /api/pair/claim, /api/report, /api/pair/revoke, /api/pair.
- Parent authentication hashes the existing parent bearer token and matches devices.parent_token_hash.
- Device authentication hashes the existing device bearer token and matches devices.device_token_hash.
- The migration adds only fg_* tables and foreign keys to devices(device_id). It does not alter existing device/report rows.
- Production schema compatibility was confirmed by read-only D1 inspection on 2026-12-16: `devices.device_id` is `TEXT PRIMARY KEY`, `parent_token_hash` is `UNIQUE`, and the legacy `devices` and `pair_attempts` tables match the adapter assumptions. No production writes were made. The migration remains unapplied pending explicit production-migration approval.
- The additive migration was also executed against an in-memory SQLite database using the exact inspected legacy `devices` definition; CI now includes tests for table creation, legacy report preservation, foreign-key rejection, and cascade deletion.
- Screen-time timezone values are validated as supported IANA time-zone names; omitted values default to UTC.
- Location is accepted only from the paired device token. The Android app must request and show OS location permission and a clear sharing status. No hidden tracking or silent collection.
- Location reports older than the most recently stored timestamp are ignored for geofence evaluation, preventing delayed reports from generating misleading enter/exit alerts.
- App/web policies are configuration delivered to the Android app. This backend cannot enforce them inside other apps or browsers.
- Screen-time limits are configuration; the Android app must use Android UsageStats/foreground controls with user-visible permissions and enforce the limit locally.
- Alerts are stored in the API/dashboard response. Push notifications are not implemented by this adapter.

## Integrated Worker artifact
`worker-integrated.js` is a complete single-file copy of the currently deployed Worker source with the Stage 2 adapter inserted. It preserves the existing dashboard, pairing, report, revoke and disconnect routes. Review and syntax-check this file before deployment; do not deploy it directly to production yet.

## Staging-first rollout
1. Create or use an isolated staging D1 database with the same legacy `devices(device_id)` schema and a staging Worker binding. Do not point staging at production D1.
2. Apply `0003_legacy_v02_stage2.sql` to staging only. Confirm the `devices.device_id` key is unique and foreign-key behavior is supported.
3. Deploy `worker-integrated.js` to the staging Worker and test existing pairing/report routes plus every Stage 2 route.
4. Only after staging passes and the owner explicitly approves should the additive migration and Worker update be applied to production.

## Endpoints
- Parent: GET/POST `/api/controls/screen-time`; GET/POST `/api/controls/apps`; GET/POST `/api/controls/web`; GET/POST `/api/controls/geofences`; DELETE `/api/controls/geofences/:id`; GET `/api/dashboard`
- Paired device: GET `/api/controls/device`; POST `/api/usage`; POST `/api/location`

All requests use the existing `Authorization: Bearer <existing token>` header.

## Parent dashboard Stage 2 view
The embedded Worker dashboard now makes a read-only request to `GET /api/dashboard` after the parent has paired and authenticated. It displays the UTC-day Stage 2 usage total, configured daily limit, counts of saved app/web/place rules, and recent geofence transition alerts. It does not display precise location coordinates. If the Stage 2 migration/API is not available yet, the legacy usage report remains visible and the Stage 2 panel reports that it is unavailable.

The embedded dashboard JavaScript has a dedicated syntax-check step in `.github/workflows/stage2-backend-tests.yml`. That new check has not yet been observed running on the latest commit.

## Parent dashboard controls
The embedded dashboard can save a daily screen-time limit (UTC), app package allow/block rules, and website-domain allow/block rules through the authenticated Stage 2 API. It lists saved rules and lets the parent remove them. These settings are server-side policy records only: the current Android APK does not enforce them, and the website rules are not applied by Android. Do not treat a saved rule as an active restriction.

The dashboard intentionally does not return precise stored location coordinates to the parent page. Geofence alert summaries can be displayed, but the current Android APK does not collect or upload location, so no real-time geofence monitoring is active.


## Usage-day convention
- Android app usage reports are grouped by UTC calendar day to match the Stage 2 API dashboard query.
- The Android screen labels this explicitly as a UTC day; the UTC day boundary may differ from the phone's local midnight.
- The app marks a sync successful only after the legacy report and any available Stage 2 usage upload complete. A 404 from the Stage 2 route is tolerated for compatibility with the currently deployed legacy Worker.

## Live view (v2.0.0)

Server-Sent Events, with a polling fallback. EventSource cannot send headers, so the
dashboard exchanges its parent bearer token for a ticket signed with that device's
parent-token hash. The token itself never appears in a URL, and tickets expire in two
minutes.

| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/live/ticket` | parent | `{deviceId, exp, sig}` for the stream |
| `GET /api/live/stream?d&e&s&since` | ticket | `event: activity` per new row, `event: status` every 6s, closes after 45s |
| `GET /api/live/state?since` | parent | one-shot snapshot: status, cursor, events after the cursor |

Status comes from `devices.last_seen`: `online` under 3 minutes, `delayed` under 15,
`offline` beyond that, `never` when the device has never reported. The dashboard shows
these as a pill and says "no contact yet" rather than guessing. The stream closes by
design every 45 seconds; the client reconnects with a fresh ticket, and after three
failures it falls back to polling `/api/live/state` every 20 seconds. Duplicate rows are
dropped client-side by event id.

## Category requests (v2.0.0)

Migration `0006_legacy_v02_config.sql` adds `fg_audit`, `fg_category_requests`, and two
reporting columns on `fg_device_settings`. It is additive and safe to run on the live
database; `ALTER TABLE ... ADD COLUMN` will fail if run twice.

| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/config/request` | parent | ask the phone for a category; rejected unless it is one of `notifications`, `calls`, `sms` |
| `POST /api/config/withdraw` | parent | cancel a pending request |
| `GET /api/config/requests` | parent | supported list, phone-reported categories, pending and decided requests |
| `GET /api/audit` | parent | last 50 configuration events |
| `GET /api/config` | device | pending requests for this phone |
| `POST /api/config/decide` | device | `{id, decision: approved\|declined}` |

A request is only a request. The phone user sees a banner with Allow and Decline, and
nothing is enabled until they tap Allow. This is deliberate: switching a collector on
from a web page, with no one on the phone knowing, is the behaviour this design refuses.
The parent can still pause everything immediately, and can turn categories off, because
both only reduce collection.

The device reports which categories are actually on with each ingest (`categories` in
the `/api/events` body), so the dashboard shows the phone's real state instead of an
assumption.

Authorization is per device token: `parentFor` resolves the bearer token to exactly one
`device_id`, and every query is scoped to it. There is no cross-device read path. The
tests cover a second family failing to see the first family's requests.

## Notification behaviour (v2.0.0)

The status notification uses one channel, one notification id, `setOngoing(true)`,
`setOnlyAlertOnce(true)`, `setLocalOnly(true)`, and `CATEGORY_SERVICE`, so repeated
posts do not buzz or duplicate. The channel description states that Android requires the
notification and that the app cannot hide it.

The app does not suppress this notification. On Android 13+ an app cannot remove or hide
a foreground-service notification; attempts to do so violate Play policy and, in this
app, would turn a visible sharing tool into a covert one. The phone user can silence the
channel or block notifications entirely from Android Settings, and that is the supported
way to make it quieter.

## Parent console (v2.0.1)

The dashboard is a no-build single-page app assembled from `ui/*.js` into `DASHBOARD_HTML`
by `ui/shell.js`. There is no bundler, no framework and no CDN: the Worker serves one HTML
document, the browser fetches JSON from the same origin. `scripts/check-dashboard.mjs`
parses every inline script in CI, so a syntax error cannot reach production.

Thirteen sections, each backed by a real endpoint or an explicit "not collected" state:

| Section | Source |
|---|---|
| Overview | `GET /api/overview` |
| Devices | `/api/overview`, `/api/device/info`, `POST /api/device/sync`, `DELETE /api/pair` |
| Screen Time | `/api/usage/history`, `/api/controls/screen-time` |
| Applications | `/api/apps` |
| Monitoring Categories | `/api/config/requests`, `/api/config/request`, `/api/config/withdraw`, `/api/audit` |
| Location | nothing — the app does not collect location, and the page says so |
| Activity | `/api/events` with `type`, `q`, `limit`, `offset` |
| Communication Reports | `/api/conversations`, `/api/conversations?pkg&contact` |
| Alerts | `/api/alerts`, `POST /api/alerts/read` |
| Reports | `/api/usage/history` + client-side CSV and print |
| Family | `/api/overview` — one parent, one device; no add-child button |
| Security | `/api/audit`, `DELETE /api/events`, `DELETE /api/pair` |
| Settings | browser preferences, CSV export |

### New endpoints

| Endpoint | Auth | Returns |
|---|---|---|
| `GET /api/overview` | parent | device status, self-report, latest report, 7-day totals, 24h event counts, unread alerts |
| `GET /api/usage/history?days=1..180` | parent | daily totals with the top five apps per day |
| `GET /api/apps?days=1..180` | parent | per-app totals; falls back to the latest report and labels the source |
| `GET /api/alerts?limit=` | parent | alert rows with read state |
| `POST /api/alerts/read` | parent | `{id}` or `{all:true}` |
| `GET /api/device/info` | parent | model, Android version, app version, battery, charging, network |
| `POST /api/device/info` | device | stores the same fields |
| `POST /api/device/sync` | parent | sets a one-shot sync flag the phone consumes on its next config poll |

`fg_daily_totals` and `fg_usage_snapshots` are written on every report, so charts fill in
from the first report after this migration. Earlier days stay empty; nothing is
back-filled.

### Interface rules that are not negotiable

- A missing value renders as "not reported", never as zero or a plausible default.
- A policy saved on the server renders as "Configured — enforcement not available" until
  the phone confirms enforcement. The 2.0.1 app does not enforce screen-time limits.
- Location has no page content because there is no location data.
- No password, 2FA or session form exists, because the authentication model is a
  device-scoped bearer token with no account behind it.
- Communication content is behind a reveal gate and never appears on the overview.
