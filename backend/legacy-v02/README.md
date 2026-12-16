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
