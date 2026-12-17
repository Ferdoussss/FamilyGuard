# FamilyGuard — Project Status

Updated: 2026-12-17 (version 1.7.0)

## Goal and safety boundary

FamilyGuard is a transparent, consent-based Android app-usage reporting and parental-controls project. The Android user must open the visible app, review its explanation, grant Usage Access in Android Settings, and explicitly start pairing. A parent must claim the temporary pairing code.

Version 1.7.0 adds optional notification, call-log and SMS reporting. Each category is off by default, needs its own confirmation dialog on the phone, needs the matching Android permission, and can be switched off again by the phone user at any time. The parent dashboard can pause everything but cannot switch a category on remotely.

Still excluded by design: stealth or hidden operation, icon hiding, keystroke capture, screen recording or mirroring, camera/microphone capture, contacts and calendar harvesting, location tracking, app passwords, app-private databases (for example a chat app's own message store), and bypassing Android consent controls. "Deleted data" is limited to items FamilyGuard had already captured and later noticed missing; nothing is recovered from an app's private storage.

## Current architecture

- Android: Kotlin app, application ID `org.familyguard.app`, version 1.7.0 / versionCode 8, minimum Android API 26.
- Usage reporting: Android UsageStats after the device user grants Usage Access and completes parent pairing.
- Sync: manual sync plus WorkManager network-constrained periodic work approximately every 6 hours; Android may defer background execution.
- API: Cloudflare Worker `familyguard-api`; legacy bearer-token pairing/report routes remain compatible.
- Database: Cloudflare D1 database `family_guard`. Stage 2 migration is additive and has NOT been applied to production.
- Parent dashboard: served by the Worker at `/`; parent bearer token is stored in browser localStorage.
- `parent-dashboard/index.html` is a separate visual prototype, not the live Worker dashboard.

## Merged implementation

- PR #4 — Stage 2 backend adapter, additive SQL migration, integrated Worker, parent dashboard and backend tests. Merged.
- PR #6 — visible Android pairing, opt-in usage reporting, manual sync/disconnect and six-hour WorkManager scheduling. Merged.
- PR #9 — UTC usage-day alignment, sync-success state correction and Worker JavaScript syntax check in Android CI. Merged.
- PR #10 — Android Keystore-backed encrypted device credential storage with one-time migration from the legacy plaintext preference. Merged.
- PR #11 — pairing error handling that preserves the saved credential when a request fails or its response is lost. Merged.
- PR #12 — visible Android UI refresh and documentation updates. Merged.
- PR #13 — corrected Android layout parameters that had prevented the UI refresh from compiling. Merged.
- PR #15 — encrypted first-run YES/NO consent, visible launcher, and background-worker consent gating. Merged.
- PR #16 — corrected this project record after PR #15 and recorded the passing main-branch build. Merged.
- PR #17 — FamilyGuard 1.6.1 polish: accurate installed-app inventory privacy messaging and clearer dashboard refresh behavior. Merged.
- Obsolete PRs #2, #3, #5, #7 and #8 were closed because they are outdated, superseded, or conflict with the agreed visible-app scope. Do not merge them.

## Implemented behavior

- Visible one-time pairing code; the parent must claim it before usage sharing begins.
- App-usage summaries (package names, app labels and foreground time) are uploaded after pairing is completed.
- Manual usage refresh, visible permission/connection status, sync-now and disconnect controls.
- Device bearer token is encrypted using AES-GCM with an Android Keystore key. Existing legacy plaintext token is migrated on first read; decryption errors do not silently replace the credential.
- Disconnect requests server revocation before clearing local credentials and cancelling scheduled work.
- WorkManager schedules network-constrained sync approximately every 6 hours; Android controls the exact execution time.
- Parent dashboard can save a daily screen-time limit and add/remove app-package and website-domain rules. It displays UTC-day usage and policy counts/recent geofence alerts.
- Stage 2 backend stores screen-time rules, app/web rules, geofences, location snapshots, geofence transitions, alerts and usage snapshots.
- Dashboard API does not return precise stored location coordinates.
- Android UI has a visible privacy explanation, Usage Access settings action, pairing/sync status, manual controls and disconnect action.
- The parent dashboard labels the installed-app inventory as “Not collected” and explains that Refresh reloads the latest report already received; newer usage must be sent from Android using Sync usage now.
- First launch now requires a clear YES/NO setup decision. The app states that its launcher icon always remains visible. YES continues to the normal setup; NO declines setup and stops usage sharing. The decision is encrypted with an Android Keystore AES-GCM key and saved once for the installation; there is no in-app control to change it. This choice does not hide, rename or otherwise conceal the app.

## Version 1.7.0 activity categories

### Backend
- `backend/legacy-v02/0004_legacy_v02_events.sql` adds `fg_events` and `fg_device_settings` to the legacy schema. Nothing existing is altered; both tables cascade from `devices`.
- `backend/legacy-v02/events.js` validates every event, re-applies one-time-code redaction server-side, and exposes ingest, query, stats, CSV export, pause and delete routes. `worker-integrated.js` imports it and routes `/api/events*` before the Stage 2 adapter.
- Idempotency: `UNIQUE(device_id, dedupe_key)` with an upsert, so a retried batch cannot create duplicates.
- `sourceDeleted` is computed at read time by matching a notification, call or SMS against a stored dismissal or deletion event for the same `ref`.
- The dashboard gained a Device activity section with tabs (all, notifications, chat apps, SMS, calls, sign-in alerts, deleted on phone), search, paging, CSV download and a pause switch.

### Android
- `EventOutbox.kt` — durable SQLite queue, provider cursors and a 30-day identifier window used for deletion detection.
- `CollectorConsent.kt` — per-category consent, default off, readable by every collector before it touches a provider.
- `EventFilters.kt` — sensitive-app blocklist (banking, authenticator, password manager) and on-phone one-time-code redaction.
- `NotificationCollector.kt` — `NotificationListenerService`; captures title, text, sender from `EXTRA_MESSAGES`/`EXTRA_PEOPLE`, category, sign-in flag and dismissals, and reconciles notifications removed while the listener was not running. It posts a permanent, low-priority "sharing activity" notification while enabled.
- `CallLogCollector.kt`, `SmsCollector.kt` — incremental, bounded reads with deletion detection; SMS drafts are skipped.
- `EventUploader.kt` — 40-event batches, deletes a row only after the server accepts it, keeps the queue when paused or offline.
- `EventSyncWorker.kt` — network-constrained 30-minute periodic upload plus an immediate run when a category is enabled.
- `MainActivity.kt` — new "What this phone shares" section with per-category buttons, explicit confirmation dialogs, permission handling and a queued-item count. Disconnect and the declined-setup path both cancel event sync.

### Hardening added after the first 1.7.0 pass
- Switching a category off now purges that category's unsent queue rows and its tracked provider identifiers (`EventOutbox.purgeTypes`), so withdrawn consent is not defeated by items already waiting to upload.
- The dashboard gained "Delete stored activity" (`DELETE /api/events`) with a confirmation prompt; verified in a browser against seeded data.
- Ingest prunes expired rows for the sending device, keeping D1 bounded without a cron trigger.
- One-time-code context now includes a bare "code", so "Your code is 448213" is redacted on both the phone and the server. Password-change and "login from ..." phrasings were added to the sign-in detector.
- `app/src/test/java/org/familyguard/app/EventFiltersTest.kt` runs on the JVM with the same vectors as the Worker tests, and `.github/workflows/android.yml` now runs `testDebugUnitTest` before building the APK.

### Production deployment (2026-12-16)
- Migrations `0003` and `0004` applied to D1 `family_guard`; the Worker now serves 1.7.0 at `https://familyguard-api.hedi-jamshid420.workers.dev`.
- `backend/wrangler.toml` records the worker name, entry point and D1 binding so the deploy workflow is reproducible; the workflow gate now checks the real entry point instead of a Stage 1 file that is not in this repo.
- 17/17 live checks passed against production, including server-side rejection of authenticator/banking packages and OTP redaction. Test data was deleted and the test device revoked.

### Verification performed locally for 1.7.0
- `gradle --no-daemon assembleDebug` with JDK 17, AGP 8.7.3, Kotlin 2.0.21, platform 35 and build-tools 35.0.0: BUILD SUCCESSFUL, APK produced (`org.familyguard.app`, versionCode 8, versionName 1.7.0) with the expected permissions and the listener service declared. Only deprecation warnings.
- `backend`: `npm run check` passed; `npm test` passed 18 tests (7 Stage 2, 11 new event tests).
- `gradle testDebugUnitTest`: 5/5 passed (redaction, ordinary numbers, sign-in detection, sensitive-app skipping).
- `backend/legacy-v02/migration_test.py`: 8 tests passed against the legacy schema, including the new tables, per-device dedupe scoping and cascade deletion.
- `wrangler dev` against a local D1 built from the legacy schema plus `0003` and `0004`: 32/32 HTTP checks passed, covering pairing, ingest, idempotent replay, unknown-type rejection, oversized batch rejection, every filter, stats, CSV export, pause on/off, authorization rules and delete.
- The dashboard was loaded in a browser with seeded data; every tab, the sign-in tags, the "deleted on phone" tags, paging and the CSV download were exercised.
- "Delete stored activity" was clicked in the browser against 32 seeded rows: the rows were removed from D1 and the panel returned to "No activity received yet".
- Retention pruning was checked by inserting a row 100 days old directly into D1 and sending one fresh event: the stale row was deleted, the fresh one kept.

### Not verified for 1.7.0
- No physical Android device was available. Notification-listener behaviour, call-log/SMS permissions, the permanent status notification, WorkManager timing and the first real upload from a phone are unverified.
- The migration and Worker have not been applied to production or staging.

## First-run consent implementation (merged PR #15)

- Added `SetupConsentStore.kt`, which encrypts the accepted/declined setup decision using AES-GCM and a dedicated Android Keystore key alias.
- MainActivity checks the saved decision before building the normal app UI or scheduling sync.
- The first-run dialog cannot be dismissed without choosing YES or NO. YES opens the existing visible app; NO shows a setup-declined screen, cancels local scheduled sync (including work left by an earlier install), and attempts to revoke any existing server pairing. If revocation fails, the encrypted credential is retained, but local sync remains cancelled. The background worker also checks the saved consent before sending usage data and rechecks immediately before uploads.
- The launcher activity and normal launcher icon remain present for both choices. No alternate hidden launch mechanism or visibility toggle is implemented.
- PR #15 merged as commit `23ced6ac8438a9034bc84391b299ab9981798dc4`. Main-branch CI run `49901997663` passed the integrated Worker JavaScript syntax check, Android debug APK build and artifact upload. Main artifact `17045468939` was downloaded and ZIP/APK integrity checks passed; APK SHA-256: `3c0215a0944912c9a610df64a6e83942200217f6d2b4c04198996c7818a10766`.
- PR #16 documentation-only correction passed CI run `49902124993` and merged as commit `d0a3f862d37545287aaea9f9b117e64018ff4cb5`.

## Real-device validation reported by the owner

On 2026-12-17, the owner tested the installed version 1.5.0 on an Android phone and reported:
- App installed and opened successfully.
- Usage Access settings were reached and permission was enabled by the device user.
- A temporary pairing code appeared.
- Parent dashboard showed the device as paired.
- Usage entries appeared in the dashboard.
- Tapping Sync usage now succeeded.
- After manual sync, the dashboard's last-sync timestamp updated.
- The owner subsequently confirmed that the installed FamilyGuard 1.6.0 build is working. The exact individual test cases covered by this confirmation were not specified, so it is recorded as a general smoke-test confirmation rather than proof of every consent, decline, persistence, and background-sync edge case.
- FamilyGuard 1.6.1 is a new build produced after the 1.6.0 confirmation; 1.6.1 has not yet received separate physical-device validation.

Not yet verified individually on a real device: automatic/background sync timing, disconnect/revocation, encrypted-token migration from an older installation, behavior after reboot, and recovery from network loss. These must not be described as verified.

## Important limitations

- Screen-time limits and app/web rules are server-side configuration only. Android does NOT enforce them. Do not describe them as active blocking or device restrictions.
- Android does not request location permission or upload location. Geofence storage exists, but live geofence monitoring is not active in the Android app.
- Alerts are stored and shown in the dashboard; push delivery is not implemented.
- The app does not collect contacts, calendar data, passwords, camera/microphone data, location or installed-app lists. Notification, call-log and SMS capture exist only as opt-in categories (see above) and only while the phone user keeps them enabled.
- Activity capture is best-effort. A notification that arrives while the listener is unbound, or an SMS deleted before the first sync, is not recoverable.
- One-time codes are redacted on the phone and again on the server, but the redaction is pattern-based. A code that a sender phrases unusually could still be stored.
- Parent dashboard bearer token remains in browser localStorage. Use only a private, trusted browser/device; clearing browser storage may require re-pairing.
- Usage reports leave the Android phone and are sent to the configured Cloudflare Worker, then stored in D1. No analytics or advertising were added.
- The configured Worker URL may be inaccessible from some networks or locations. The owner has successfully opened the dashboard and completed manual sync from their current network.
- The dashboard previously showed an installed-app count of 0 while displaying usage entries. This discrepancy remains to be investigated.
- The owner initially reported that tapping dashboard Refresh did not visibly change anything; the dashboard timestamp did update after a subsequent Android manual sync. Refresh behavior should be tested separately.

## Verification history

- PR #9 Android workflow run 49883785884 passed Java/Android SDK setup, Gradle setup, integrated Worker JavaScript syntax check, debug APK build and artifact upload.
- PR #10 Android workflow run 49884723277 passed its CI build and artifact-upload steps before merge.
- PR #11 Android workflow run 49885875398 passed its CI build and artifact-upload steps before merge.
- PR #13 workflow run 49887832459 passed all steps, including Worker JavaScript syntax check, Android debug APK build and artifact upload.
- Post-merge `main` workflow run 49888181701 completed successfully, including the Android debug APK build and artifact upload.
- PR #13 APK archive integrity was checked; the APK file was successfully extracted.
- PR #15 workflow run `49901592838` passed all steps, including Worker JavaScript syntax check, Android debug APK build and artifact upload.
- Main-branch workflow run `49901997663` passed all steps for FamilyGuard 1.6.0. Artifact `17045468939` was downloaded; ZIP integrity and APK archive integrity checks passed. APK SHA-256: `3c0215a0944912c9a610df64a6e83942200217f6d2b4c04198996c7818a10766`.
- Documentation-only PR #16 CI run `49902124993` passed; PR #16 merged as `d0a3f862d37545287aaea9f9b117e64018ff4cb5`.
- PR #17 Android workflow run `49912281033` passed Worker JavaScript syntax check, Android debug APK build and artifact upload. Backend test workflow run `49912281007` passed `npm run check`, `npm test`, and embedded dashboard JavaScript validation; deployment job was skipped. Artifact `17051382770` ZIP was downloaded and verified. APK SHA-256: `c51aa4037afcff0adf5f1589cd595ed590f4bc6418f24a21b38132dc756ad5b4`.
- APK signing-certificate comparison: FamilyGuard 1.6.0 and 1.6.1 debug APKs have different certificates (SHA-256 fingerprints `e88a34083b3ccdf2e052dca7b6da2f8d9240039ad59ce483bae18cc3ede1055d` and `63066d0b68667449919f35f815229443c3562bd3a272789a768e9cd8ce0efd33`, respectively). Android will reject 1.6.1 as an in-place update over the earlier debug build. Do not uninstall 1.6.0 without explaining that app-local consent and encrypted device credentials will be lost and the device will need to pair again. A stable release-signing key is required for seamless future updates.
- Earlier backend CI run 49880612625 passed backend checks/tests and dashboard JavaScript syntax; production deploy was skipped.
- Earlier Stage 2 migration tests passed in CI and against an in-memory SQLite database: eight Stage 2 tables created, legacy report preserved, orphan foreign keys rejected and cascade deletion verified.
- These CI checks validate compilation and automated checks, not every Android runtime behavior.

## Free-cost and rollout record

- No paid API, paid hosting plan, billing activation, purchase or payment method was used or enabled by this work.
- GitHub Actions builds use GitHub-hosted runners. Future usage depends on the repository/account's current included allowance; do not enable paid usage.
- Cloudflare's public Free-plan documentation was previously checked: Workers Free publishes 100,000 requests/day and 10 ms CPU per invocation; D1 Free publishes 5 million rows read/day, 100,000 rows written/day and 5 GB storage. D1 daily-limit exceedance causes queries to fail until reset; it does not silently upgrade the account.
- Cloudflare's public Free-plan page states a credit card is not required for that plan. The user's actual account plan and country/network availability have not been confirmed.
- No staging environment has been created. Do not create paid resources, add payment details, enable billing, or use production D1 for tests.

## Remaining work before relying on the app

1. Test the disconnect button and confirm the dashboard/device pairing is revoked and local sync stops.
2. Test background sync after allowing Android to run the app in the background; Android may defer the six-hour schedule.
3. Investigate why the dashboard reports zero installed apps while usage entries exist. The current Android app does not upload a full installed-app inventory.
4. Test behavior after a temporary network interruption and app/device restart.
5. If a genuinely free isolated staging environment is available, validate the integrated Worker and additive migration there. Never use production D1 as a test environment.
6. Keep screen-time and app/web policies labelled as saved settings until Android-supported enforcement is separately designed, implemented and tested with explicit device-user consent.
7. Install 1.7.0 on a real phone and verify each activity category end to end: consent dialog, permission prompt, permanent status notification, upload, dashboard display, and that switching a category off stops collection.
8. Confirm the 90-day retention window suits you; it is enforced on ingest and documented in the README.

## Deployment and release boundary

- The Worker currently serves the dashboard and the tested legacy pairing/usage flow.
- Stage 2 production D1 migration and Worker deployment have NOT been performed as part of this validation.
- Production migration, Worker deployment, public release, or any billing-related change requires separate explicit approval.
