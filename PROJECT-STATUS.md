# FamilyGuard — Project Status
Updated: 2026-12-16

## Goal and safety boundary
FamilyGuard is a transparent, consent-based Android usage-reporting and parental-controls project. The Android user must open the visible app, review the explanation, grant Usage Access in Android Settings, and explicitly start pairing. The parent claims the one-time pairing code.

Excluded by design: stealth/hidden operation, private message or notification contents, contacts, calls, passwords, private account logins, deleted-data recovery, live screen mirroring, camera/microphone capture, and bypassing Android consent controls.

## Current architecture
- Android: Kotlin app, application ID `org.familyguard.app`, version 1.5.0 / versionCode 5, minimum Android API 26.
- Usage reporting: Android UsageStats after the device user grants Usage Access.
- Sync: WorkManager, network-constrained periodic work every 6 hours; Android may defer it.
- API: existing Cloudflare Worker `familyguard-api`; legacy bearer-token pairing/report routes remain compatible.
- Database: existing Cloudflare D1 database `family_guard`; Stage 2 migration is additive and has NOT been applied to production.
- Parent dashboard: embedded in Worker response at `/`; parent bearer token is stored in browser localStorage.
- `parent-dashboard/index.html` is a visual prototype, not the live Worker dashboard.

## Merged implementation
- PR #4 — Stage 2 backend adapter, additive SQL migration, integrated Worker, parent dashboard and backend tests. Merged to main.
- PR #6 — visible Android pairing, opt-in usage reporting, manual sync/disconnect and six-hour WorkManager scheduling. Merged to main.
- PR #9 — UTC usage-day alignment, accurate sync-success state and Worker JavaScript syntax check in Android CI. Merged to main.
- PR #7 is an older superseded PR; PR #9 contains its intended UTC correction and is the merged implementation.

## Implemented behavior
- Visible one-time pairing code; the parent must claim it.
- App-usage summaries (package names, app labels and foreground time) are uploaded only after the user starts pairing and the parent claims the code.
- Manual refresh, visible connection status, sync-now and disconnect controls.
- Disconnect removes the server pairing only after server revocation succeeds, then cancels scheduled work and clears local credentials.
- Stage 2 API stores daily screen-time limits, app allow/block rules, website allow/block rules, geofences, location snapshots, geofence transitions, alerts and usage snapshots.
- Parent dashboard can save a daily screen-time limit and add/remove app package and website-domain rules. It displays UTC-day usage and policy counts/recent geofence alerts.
- Dashboard API does not return precise stored location coordinates.
- Production deployment workflow requires a separate manual dispatch with explicit approval; merging code does not deploy it.

## Limitations and privacy/security risks
- Screen-time limits and app/web rules are currently server-side configuration only. Android does not enforce them.
- Android does not currently request location permission or upload location; geofence storage exists but live geofence monitoring is not active.
- Alerts are stored and shown in the dashboard; push delivery is not implemented.
- The app does not collect system notifications, message contents, contacts, call logs, passwords, camera/microphone data or installed-app lists.
- On current main, the device bearer token is still stored in ordinary app preferences. A new branch `security/keystore-on-current-main` is preparing AES-GCM encryption with an Android Keystore key and one-time migration of the old preference. It is not merged or device-tested.
- Parent dashboard bearer token remains in browser localStorage. Use only a private, trusted browser/device; clearing browser storage may require re-pairing.
- Usage reports leave the Android phone and are sent to the configured Cloudflare Worker, then stored in D1. No analytics or advertising were added.
- No Android phone is currently available for real-device testing; install, permission, migration, sync timing, disconnect and background behavior remain unverified.

## Verification evidence
- PR #9 Android workflow run 49883785884 passed: Java/Android SDK setup, Gradle setup, integrated Worker JavaScript syntax check, debug APK build and artifact upload.
- Fresh debug artifact: `FamilyGuard-debug-apk`, artifact ID 17041010050, from commit `72d989a1565aaba22492b17c0f318f880c460095`; expires 2026-12-23.
- Downloaded APK ZIP integrity was checked and contained exactly one `app-debug.apk`. APK SHA-256: `730293edef7896d42d5d18c4ce2e6ec2cdf7d87b3302201291dea281521ef6ff`.
- Backend CI run 49880612625 passed backend checks/tests and dashboard JavaScript syntax; production deploy was skipped.
- Earlier Stage 2 migration tests passed in CI and locally against an in-memory SQLite database: eight Stage 2 tables created, legacy report preserved, orphan foreign keys rejected, cascade deletion verified.
- These are source, CI and archive checks only—not real-device runtime tests.

## Free-cost and rollout record
- No paid API, paid hosting plan, billing activation, purchase or payment method was used or enabled by this work.
- GitHub Actions built the debug APK using GitHub-hosted runners for this public repository.
- Cloudflare published Workers Free limits: 100,000 requests/day and 10 ms CPU per invocation. D1 Free: 5 million rows read/day, 100,000 rows written/day and 5 GB storage. D1 daily-limit exceedance causes queries to fail until reset; it does not silently upgrade the account.
- Cloudflare's public Free-plan page states a credit card is not required for that plan. The user's actual account plan has not been confirmed.
- Cloudflare does not guarantee access from Afghanistan; local ISP/country blocking may affect access. Worker connectivity from the user's network has not been verified.
- No staging environment has been created. Do not create a paid resource, add payment details, enable billing, or use production D1 for tests.

## Pending work
1. Finish review and CI for the new Android Keystore credential-storage branch. Keep it unmerged until checks pass; real-device migration/decrypt/disconnect tests remain required.
2. Confirm Cloudflare account plan and connectivity from the user's network without adding a payment method or enabling billing.
3. If a genuinely free staging option is verified, create an isolated staging Worker and D1; never point staging at production D1.
4. Apply the additive migration and test pairing, auth, usage uploads, dashboard policy writes and disconnect in staging.
5. Design only officially supported, visible Android enforcement with explicit user consent and test it on a device. Saved server-side rules must not be described as active restrictions.
6. Add optional location only with explicit permission, visible sharing status and a clear stop-sharing control.
7. Real-device testing is required before claiming the app is ready.
8. Production migration/deployment and any public release require separate explicit approval.

## Latest build artifact
The latest available APK is the debug/test build from Android workflow run 49883785884. It is not a production-signed release. The GitHub artifact expires 2026-12-23; retain the downloaded APK securely if it is needed later.
