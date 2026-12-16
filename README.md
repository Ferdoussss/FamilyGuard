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

### Parent dashboard and backend
- Parent can claim a pairing code.
- Dashboard can display usage summaries and save daily screen-time, app-package and website-domain rules.
- Stage 2 backend supports geofence and alert data structures, but location collection is not enabled in the Android app.

## Important limitations

- Saved screen-time, app and website rules are configuration only. Android-side enforcement/blocking is NOT implemented.
- Geofence storage exists in the backend, but the Android app does not request location permission or upload location.
- Push notifications/alerts are not implemented.
- Sync is not guaranteed to run exactly every 6 hours; Android battery and network policies can delay it.
- Parent dashboard authentication currently uses a bearer token in browser localStorage. Use only a private, trusted browser/device.
- This is not a production-ready release. A real Android device is required to verify permissions, pairing, token migration, sync and disconnect before relying on it.

## Privacy and consent

FamilyGuard is designed to remain visible. The device user must open the app, grant Usage Access in Android Settings, and explicitly start pairing. The parent must claim the one-time code before usage reports are shared.

The app does not collect private message contents, system notification contents, contacts, call logs, passwords, camera/microphone data, deleted data or location. It does not hide itself or bypass Android consent controls.

Usage reports leave the Android phone and are sent to the configured Cloudflare Worker, then stored in the connected D1 database. No advertising or analytics have been added.

## Project structure

- `app/` — Android Kotlin application.
- `backend/legacy-v02/` — integrated Worker candidate and Stage 2 adapter for the existing legacy production schema.
- `backend/legacy-v02/0003_legacy_v02_stage2.sql` — additive Stage 2 migration for that legacy schema.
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

## Technical requirements

- Android 8.0 (API 26) or later.
- Internet connection for pairing and cloud sync.
- Usage Access granted manually by the device user.
- Parent dashboard access to the configured Cloudflare Worker.

## Deployment safety

The Stage 2 migration has NOT been applied to production, and the integrated Stage 2 Worker has NOT been deployed. Do not apply the migration to the production database or trigger the production deployment workflow without:
- a verified restorable backup,
- a genuinely free isolated staging environment,
- successful staging validation, and
- separate explicit owner approval.

No billing, paid API, paid hosting plan or payment method should be enabled for this project. If a service's free limits, payment requirements or availability are uncertain, do not integrate it.

## Roadmap

1. Build and verify the current Android source on a real test device.
2. Verify Cloudflare access and free-plan status without enabling billing.
3. Validate the additive migration and Worker in isolated free staging, if available.
4. Only then consider production rollout with separate approval.
5. Design any future Android enforcement only through officially supported mechanisms and explicit, visible device-user consent.
