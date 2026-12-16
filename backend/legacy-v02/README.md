# Legacy v0.2 Stage 2 adapter

This adapter is specifically for the deployed Worker schema inspected on 2026-12-16. It does not use the incompatible Stage 1 JWT schema.

## Safety and compatibility
- Existing routes remain unchanged: /api/health, /api/pair/start, /api/pair/claim, /api/report, /api/pair/revoke, /api/pair.
- Parent authentication hashes the existing parent bearer token and matches devices.parent_token_hash.
- Device authentication hashes the existing device bearer token and matches devices.device_token_hash.
- The migration adds only fg_* tables and foreign keys to devices(device_id). It does not alter existing device/report rows.
- Location is accepted only from the paired device token. The Android app must request and show OS location permission and a clear sharing status. No hidden tracking or silent collection.
- App/web policies are configuration delivered to the Android app. This backend cannot enforce them inside other apps or browsers.
- Screen-time limits are configuration; the Android app must use Android UsageStats/foreground controls with user-visible permissions and enforce the limit locally.
- Alerts are stored in the API/dashboard response. Push notifications are not implemented by this adapter.

## Add to the Worker
1. Put `stage2.js` alongside the deployed Worker source (or inline its contents in the current single-file Worker).
2. Add this import at the top: `import { handleStage2 } from './stage2.js';`
3. In `fetch(request, env)`, after constructing `url` and confirming `env.DB` exists, but before the legacy final 404 response, insert:
   ```js
   const stage2Response = await handleStage2(request, env, url);
   if (stage2Response) return stage2Response;
   ```
4. Apply `0003_legacy_v02_stage2.sql` to a staging copy first. Confirm the existing `devices` table has `device_id` as its primary/unique key and that foreign keys are enabled.
5. Only after staging tests and explicit approval should the same migration be applied to production and the updated Worker deployed.

## Endpoints
- Parent: GET/POST `/api/controls/screen-time`; GET/POST `/api/controls/apps`; GET/POST `/api/controls/web`; GET/POST `/api/controls/geofences`; DELETE `/api/controls/geofences/:id`; GET `/api/dashboard`
- Paired device: GET `/api/controls/device`; POST `/api/usage`; POST `/api/location`

All requests use the existing `Authorization: Bearer <existing token>` header.
