# Stage 2 integration notes

This directory is an additive Stage 2 layer for the Stage 1 Worker. It deliberately reuses Stage 1's `requireParent`, `requireDevice`, `ok`, `fail`, `randomId`, and D1 bindings.

## Add routes to backend/src/index.js

Import:

```js
import * as controlsH from './handlers/controls.js';
import * as dashboardH from './handlers/dashboard.js';
```

Add before the final NOT_FOUND return:

```js
const childScreen = path.match(/^\/api\/v1\/children\/([0-9a-fA-F-]{36})\/screen-time$/);
if (childScreen && ['GET','PUT'].includes(method)) return controlsH.screenTime(request, env, childScreen[1]);

const childApps = path.match(/^\/api\/v1\/children\/([0-9a-fA-F-]{36})\/app-policies$/);
if (childApps && ['GET','PUT'].includes(method)) return controlsH.appPolicies(request, env, childApps[1]);

const childWeb = path.match(/^\/api\/v1\/children\/([0-9a-fA-F-]{36})\/web-policies$/);
if (childWeb && ['GET','PUT'].includes(method)) return controlsH.webPolicies(request, env, childWeb[1]);

const childFences = path.match(/^\/api\/v1\/children\/([0-9a-fA-F-]{36})\/geofences$/);
if (childFences && ['GET','POST'].includes(method)) return controlsH.geofences(request, env, childFences[1]);
const fenceDelete = path.match(/^\/api\/v1\/children\/([0-9a-fA-F-]{36})\/geofences\/([0-9a-fA-F-]{36})$/);
if (fenceDelete && method === 'DELETE') return controlsH.geofences(request, env, fenceDelete[1], fenceDelete[2]);

if (method === 'GET' && path === '/api/v1/dashboard') return dashboardH.dashboard(request, env);
const childDash = path.match(/^\/api\/v1\/dashboard\/children\/([0-9a-fA-F-]{36})$/);
if (method === 'GET' && childDash) return dashboardH.dashboard(request, env, childDash[1]);

if (method === 'GET' && path === '/api/v1/device/me/policies') return controlsH.devicePolicies(request, env);
if (method === 'POST' && path === '/api/v1/device/me/location') return controlsH.uploadLocation(request, env);
if (method === 'POST' && path === '/api/v1/device/me/usage') return controlsH.uploadUsage(request, env);
```

## Apply migration

From the backend directory:

```sh
npx wrangler d1 migrations apply familyguard-db --local
npx wrangler d1 migrations apply familyguard-db --remote
```

Use the actual database binding/name from the deployed Stage 1 `wrangler.toml`; do not create a second production database accidentally.

## API summary

- Parent: `GET/PUT /api/v1/children/:childId/screen-time`
- Parent: `GET/PUT /api/v1/children/:childId/app-policies`
- Parent: `GET/PUT /api/v1/children/:childId/web-policies`
- Parent: `GET/POST /api/v1/children/:childId/geofences`
- Parent: `DELETE /api/v1/children/:childId/geofences/:geofenceId`
- Parent: `GET /api/v1/dashboard` or `GET /api/v1/dashboard/children/:childId`
- Child device: `GET /api/v1/device/me/policies`
- Child device: `POST /api/v1/device/me/location`
- Child device: `POST /api/v1/device/me/usage`

Location upload is an explicit device API. The Android app must request foreground location permission and show a clear, visible location-sharing state before calling it. No background location service is implemented here.

App and web policies are stored and delivered to the child client. This backend does not itself block Android applications or filter all browser traffic. Enforcement requires Android-supported controls and a browser/network filtering component on the device.

The dashboard totals usage snapshots for the current UTC date. If device reporting uses a different date convention, align the `usage_snapshots.date` value and dashboard date handling before release.

## Activity events (version 1.7.0)

Notification, call-log, SMS and app-usage events are a separate layer from Stage 2
above. They target the deployed legacy Worker, not `backend/src/index.js`:

- `legacy-v02/0004_legacy_v02_events.sql` — additive `fg_events` and `fg_device_settings` tables.
- `legacy-v02/events.js` — validation, redaction, ingest, query, stats, CSV and pause routes.
- `legacy-v02/worker-integrated.js` — imports `handleEvents` and routes `/api/events*` before the Stage 2 adapter.

If a future Stage 1 Worker is adopted, port `events.js` unchanged: it depends only on
`env.DB`, the `Authorization: Bearer` header and the legacy `devices` token-hash columns.
