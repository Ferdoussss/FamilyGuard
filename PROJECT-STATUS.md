# FamilyGuard — Project Status
Updated: 2026-12-16

## Goal and safety boundary
FamilyGuard is a transparent, consent-based Android usage-reporting and parental-controls project. The Android user must open the visible app, review the explanation, and explicitly start pairing. The parent must claim the one-time pairing code.

Excluded by design: stealth or hidden operation, notification/message contents, contacts, calls, passwords, private account logins, deleted-data recovery, live screen mirroring, camera/microphone capture, or bypassing Android consent controls.

## Current architecture
- Android: Kotlin app, application ID `org.familyguard.app`, version 1.5.0 / versionCode 5, min Android API 26.
- Android Usage Access: user grants it manually in Android Settings.
- Sync: Android WorkManager, network-constrained periodic work every 6 hours; Android may defer it.
- API: existing Cloudflare Worker endpoint `familyguard-api`; legacy bearer-token pairing/report routes remain compatible.
- Database: existing Cloudflare D1 database `family_guard`; Stage 2 migration is additive and has only been validated locally, not applied to production.
- Parent dashboard: embedded in the Worker response at `/`; authenticates using the parent bearer token.
- The separate `parent-dashboard/index.html` remains a visual prototype and is not the live Worker dashboard.

## Completed implementation
- Existing legacy pairing contract retained.
- Visible one-time pairing code and parent claim flow.
- App-usage report upload to the legacy report endpoint after pairing.
- Optional Stage 2 usage snapshots; legacy Worker 404 is tolerated.
- Manual refresh, visible connection status, sync-now and disconnect controls.
- Disconnect clears server pairing only after server revocation succeeds; local WorkManager jobs are then cancelled.
- Stage 2 API stores daily screen-time limits, app allow/block rules, website allow/block rules, geofences, location snapshots, geofence transitions, alerts and usage snapshots.
- Parent dashboard displays Stage 2 usage, daily limit, policy counts and recent geofence alerts.
- Parent dashboard can save a daily limit and add/remove app and website rules.
- Parent dashboard API no longer returns precise stored location coordinates.
- Production deployment workflow requires a separate manual dispatch with explicit approval; merging the PR alone does not deploy.
- No recovery APK is packaged in the latest downloaded APK artifact.

## Important feature limitations
- Screen-time limits and app/web rules are currently saved as server-side policy records only. The Android APK does not enforce them.
- Android does not currently request location permission or upload location. Geofence alert storage/API exists, but real device geofence monitoring is not active.
- No push-notification delivery is implemented.
- The app does not collect system notifications, message contents, contacts, call logs, or installed-app lists.
- PR #8 proposes moving the device token from plaintext SharedPreferences to AES-GCM encryption using a non-exportable Android Keystore key. It also migrates the previous plaintext preference on first read. This is draft code and remains unmerged and unverified on a real device.
- No Android phone is available for real-device testing; install, permission, sync timing, disconnect, and background behavior are unverified.

## Pull requests
- PR #4 — Stage 2 backend and parent dashboard: https://github.com/Ferdoussss/FamilyGuard/pull/4 (open, not merged; latest checked as mergeable).
- PR #6 — Android pairing and usage sync: https://github.com/Ferdoussss/FamilyGuard/pull/6 (draft; latest GitHub PR check reports mergeable).
- PR #7 — UTC usage-day and sync-state correction: https://github.com/Ferdoussss/FamilyGuard/pull/7 (draft; based on PR #6; latest checked as mergeable).
- PR #8 — Android Keystore credential encryption: https://github.com/Ferdoussss/FamilyGuard/pull/8 (draft; based on PR #7; Android build and backend CI passed; physical-device validation remains pending).
- All remain unmerged. No PR merge, production migration, or Worker deployment has been performed.

## Verification evidence
- Latest backend CI run 49880612625: test job passed, including `npm run check`, `npm test`, and embedded dashboard JavaScript syntax validation; production deploy job was skipped.
- Stage 2 backend CI run 49880274308: passed Worker syntax, embedded dashboard JavaScript syntax, Node validation tests and SQLite migration compatibility tests.
- Backend PR CI run 49880227102: passed npm checks/tests and embedded dashboard syntax; production deploy job was skipped.
- Android build run 49876090629: debug APK build succeeded from commit `173c1b0b550c73663f11a9d98071e193c6a6aa14`.
- Android/backend PR run 49876090641: tests passed; deploy job skipped.
- Keystore-hardening Android build run 49882072911: Gradle debug APK build and integrated Worker syntax check passed; backend test run 49882073715 passed and production deploy was skipped.
- APK ZIP integrity check passed. The ZIP contains exactly one `app-debug.apk`.
- Original APK SHA-256: `4d1d9fd0366cd26890a33562dbc662d8fca3859a997eb91dc05818f975391dde`.
- Keystore-hardening APK SHA-256: `eb624fb23b0241afe8e604e1dde5ba2e393d475dc8f30839fcf54e7cfec8cf49`; ZIP SHA-256: `116e03071c145bdcce684b467ec663c9f743712737d95857909ac67446a131dc`.
- Local SQLite migration checks passed: eight Stage 2 tables created, legacy report preserved, orphan foreign keys rejected, cascade deletion verified.
- These are source/CI/archive checks, not real-device tests.

## Free-cost and privacy record
- No paid API, paid hosting plan, billing activation, or purchase was initiated during this work.
- GitHub Actions built the APK using standard GitHub-hosted runners for this public repository.
- Cloudflare's published Workers Free limits include 100,000 requests/day and 10 ms CPU per invocation. D1 Free includes 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. Exceeding D1 daily limits causes queries to fail until reset; it does not silently upgrade the account.
- Cloudflare's public Free-plan page states no credit card is needed for the Free plan. Adding a payment method or selecting a Paid plan is not authorized.
- Cloudflare documentation does not establish a guarantee of access from Afghanistan; Cloudflare also states that local ISP/country blocking of shared Cloudflare IPs cannot be guaranteed against. Keep Stage 2 deployment blocked until connectivity and account eligibility are confirmed from the user's environment.
- Android app reports leave the phone only after the user starts pairing and the parent claims the code. Reports are sent to the existing Cloudflare Worker and stored in D1.
- Parent token is stored in the browser's localStorage in the embedded dashboard. Use only a private, trusted browser/device; clearing browser storage may require re-pairing.
- No analytics or advertising were added.

## Pending steps
1. Resolve PR ordering: PR #4, #6, #7 and #8 are all reported mergeable by the latest GitHub PR fetch. They remain separate and ordered: #4 targets main; #6 targets #4's branch; #7 targets #6's branch; #8 targets #7's branch. Review and merge in that dependency order only after required approvals. PR #8 is based on PR #7.
2. Confirm Cloudflare account plan and Afghanistan connectivity without adding a payment method or enabling billing.
3. Create a non-production staging environment only if a genuinely free option is verified.
4. Run the additive migration and integrated Worker in staging; test pairing, authorization, usage uploads, policy writes, dashboard and disconnect.
5. Add Android Keystore encryption for device credentials.
6. Implement only officially supported, visible Android enforcement after selecting a consent-based design and testing on a device.
7. Add optional location only with explicit user consent, visible controls and a clear stop-sharing option.
8. Real-device testing is required before claiming the app is ready.
9. Production migration/deployment and any public release require separate explicit approval.
10. Validate PR #8 Android Keystore migration and encrypted-token lifecycle with CI and a physical device before merging.

## Build artifact
GitHub Actions artifact `FamilyGuard-debug-apk` from run 49876090629 expires 2026-12-23. The newer Keystore-hardening artifact from run 49882072911 also expires 2026-12-23. Both are debug/test APKs, not production-signed releases.
