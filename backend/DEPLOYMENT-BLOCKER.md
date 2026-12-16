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

The migrations were executed against an in-memory SQLite database using the inspected legacy `devices` schema. Tests cover creation of all eight Stage 2 tables, preservation of an existing report, rejection of orphan child rows, cascade deletion, the two activity-event tables, per-device dedupe scoping and cascade deletion of activity rows.

## Deployed on 2026-12-16

Owner approval was given and the rollout completed:

1. Backup taken first: `devices` and `pair_attempts` exported, plus the previously deployed Worker script.
   The database held no device rows at the time, so nothing could be lost.
2. `0003_legacy_v02_stage2.sql` and `0004_legacy_v02_events.sql` applied to `family_guard` (`68668b4e-aefc-40d6-abfe-6afc0fcd1a26`).
3. `legacy-v02/worker-integrated.js` deployed as `familyguard-api`, keeping the existing D1 binding and compatibility date. `backend/wrangler.toml` now records those settings so the deploy workflow can reproduce them.
4. Live verification: 17/17 checks against production — pairing, ingest, redaction, sensitive-app rejection, sign-in tagging, stats, delete-all, revoke. The test device was revoked and its rows deleted afterwards; `devices` and `fg_events` are empty.

Redeploy from now on: Actions → "FamilyGuard API tests and deploy" → Run workflow → tick `approve_production_deploy`.
