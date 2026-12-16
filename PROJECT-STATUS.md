# FamilyGuard — Project Status

Updated: 2026-12-17

## Goal and safety boundary

FamilyGuard is a transparent, consent-based Android app-usage reporting and parental-controls project. The Android user must open the visible app, review its explanation, grant Usage Access in Android Settings, and explicitly start pairing. A parent must claim the temporary pairing code.

Excluded by design: stealth or hidden operation, private message or notification contents, contacts, calls, passwords, private account logins, deleted-data recovery, live screen mirroring, camera/microphone capture, and bypassing Android consent controls.

## Current architecture

- Android: Kotlin app, application ID `org.familyguard.app`, version 1.5.0 / versionCode 5, minimum Android API 26.
- Usage reporting: Android UsageStats after the device user grants Usage Access and completes parent pairing.
- Sync: WorkManager, network-constrained periodic work every 6 hours; Android may defer it.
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
- PR #7 is an older superseded PR; PR #9 contains its intended UTC correction.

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

## Important limitations

- Screen-time limits and app/web rules are server-side configuration only. Android does NOT enforce them. Do not describe them as active blocking or device restrictions.
- Android does not request location permission or upload location. Geofence storage exists, but live geofence monitoring is not active in the Android app.
- Alerts are stored and shown in the dashboard; push delivery is not implemented.
- The app does not collect system notifications, message contents, contacts, call logs, passwords, camera/microphone data or installed-app lists.
- Parent dashboard bearer token remains in browser localStorage. Use only a private, trusted browser/device; clearing browser storage may require re-pairing.
- Usage reports leave the Android phone and are sent to the configured Cloudflare Worker, then stored in D1. No analytics or advertising were added.
- The configured Worker URL may be inaccessible from some networks or locations. Connectivity from the user's network in Afghanistan has not been verified.
- The latest Android UI refresh has not been built or run on a device. Layout, permissions, Keystore migration, pairing, sync timing, disconnect and background behavior remain unverified on real hardware.

## Verification history (earlier merged work only)

- PR #9 Android workflow run 49883785884 passed Java/Android SDK setup, Gradle setup, integrated Worker JavaScript syntax check, debug APK build and artifact upload.
- PR #10 Android workflow run 49884723277 passed its CI build and artifact-upload steps before merge.
- PR #11 Android workflow run 49885875398 passed its CI build and artifact-upload steps before merge.
- Earlier backend CI run 49880612625 passed backend checks/tests and dashboard JavaScript syntax; production deploy was skipped.
- Earlier Stage 2 migration tests passed in CI and against an in-memory SQLite database: eight Stage 2 tables created, legacy report preserved, orphan foreign keys rejected and cascade deletion verified.
- These results apply to the earlier commits and do not validate the UI update in the current working branch. No new tests or builds have been run for the current changes, as requested.

## Free-cost and rollout record

- No paid API, paid hosting plan, billing activation, purchase or payment method was used or enabled by this work.
- GitHub Actions built earlier debug APKs using GitHub-hosted runners. Future GitHub Actions usage depends on the repository/account's current included allowance; do not enable paid usage.
- Cloudflare's public Free-plan documentation was previously checked: Workers Free publishes 100,000 requests/day and 10 ms CPU per invocation; D1 Free publishes 5 million rows read/day, 100,000 rows written/day and 5 GB storage. D1 daily-limit exceedance causes queries to fail until reset; it does not silently upgrade the account.
- Cloudflare's public Free-plan page states a credit card is not required for that plan. The user's actual account plan and country/network availability have not been confirmed.
- No staging environment has been created. Do not create paid resources, add payment details, enable billing, or use production D1 for tests.

## Remaining before real use or public release

1. Build the current source and install it on a test Android device; verify visible consent, Usage Access, pairing, parent claim, encrypted-token migration, usage sync and disconnect.
2. Confirm the Cloudflare account plan and connectivity from the user's network without adding a payment method or enabling billing.
3. If a genuinely free isolated staging environment is available, validate the integrated Worker and additive migration there. Never use production D1 as a test environment.
4. Keep screen-time and app/web policies labelled as saved settings until Android-supported enforcement is separately designed, implemented and tested with explicit device-user consent.
5. Production migration, Worker deployment and any public release require separate explicit approval.

## Latest source status

- PR #12 — visible Android UI refresh and corrected README/project status. Merged to `main` on 2026-12-17.
- Merge commit: `4cf0ec6811f6e5b97bf09178b16d90ff522ba8c5`.
- No tests, builds, device runs, production database migration or Worker deployment were performed for PR #12, as requested by the owner.
- The merged source is not verified for real-world use. Complete a build and real-device validation before relying on it.
- Production migration, Worker deployment and any public release remain separate actions requiring explicit approval.
