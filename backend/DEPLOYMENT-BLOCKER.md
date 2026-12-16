# FamilyGuard production deployment status

## Current production architecture

The deployed `familyguard-api` Worker uses the legacy v0.2.0 pairing and token-hash model, not the newer Stage 1 JWT schema under `backend/src`.

Read-only inspection of the bound D1 database on 2026-12-16 confirmed:
- Existing tables: `devices` and `pair_attempts`.
- `devices.device_id` is `TEXT PRIMARY KEY`.
- `devices.parent_token_hash` is `UNIQUE`.
- The legacy columns used by the existing pairing/report Worker are present.

Do not deploy the Stage 1 Worker or apply its `0001/0002` migrations to this legacy database. They expect a different schema.

## Selected Stage 2 integration

The current Stage 2 PR preserves the deployed legacy Worker design:
- Adapter: `backend/legacy-v02/stage2.js`
- Integrated Worker candidate: `backend/legacy-v02/worker-integrated.js`
- Additive migration: `backend/legacy-v02/0003_legacy_v02_stage2.sql`
- Activity-event migration: `backend/legacy-v02/0004_legacy_v02_events.sql` (adds `fg_events` and `fg_device_settings`, both cascading from `devices`; apply after `0003`)
- Migration compatibility tests: `backend/legacy-v02/migration_test.py`
- API validation tests: `backend/legacy-v02/stage2.test.mjs`

The migrations were executed against an in-memory SQLite database using the inspected legacy `devices` schema. Tests cover creation of all eight Stage 2 tables, preservation of an existing report, rejection of orphan child rows, cascade deletion, the two activity-event tables, per-device dedupe scoping and cascade deletion of activity rows. The deployed production schema itself was inspected read-only; no production migration or Worker deployment has occurred.

## Required before production rollout

1. Verify a restorable backup/export of the production D1 database.
2. Verify that a genuinely free, isolated staging environment is available without billing or payment details. Do not create paid resources or enable billing.
3. Apply the additive migration to staging and test legacy pairing/report routes plus every Stage 2 endpoint.
4. Review the integrated Worker and Android client together.
5. Obtain explicit owner approval before production rollout.

If free staging cannot be verified, stop before creating it. Do not substitute production for staging.

## Deployment safety gate

The GitHub Actions workflow is configured so a merge or push to `main` runs tests only. Its production migration and Worker deployment job requires a separate manual `workflow_dispatch` on `main` with `approve_production_deploy=true`. Do not trigger that manual approval without explicit owner authorization and completed staging validation.

## Remaining implementation limits

- Screen-time limits and app/web policies are stored and returned by the backend; Android-side enforcement is not implemented.
- Android location permission, visible sharing controls, and location reporting are not implemented.
- Geofence transition alerts are stored and returned by the dashboard API; push delivery and a dashboard alerts interface are not implemented.
- Real-device verification is unavailable while no Android test phone is available.
- Notification, call-log and SMS collection exist only as per-category, phone-user-controlled opt-ins added in 1.7.0. They are off by default, each needs a confirmation dialog plus the matching Android permission, and the phone user can switch them off at any time. Banking, authenticator and password-manager apps are skipped and one-time codes are redacted on both the phone and the server.
- No hidden monitoring, contact harvesting, stealth mode, icon hiding, keystroke capture or screen mirroring is part of this implementation.
