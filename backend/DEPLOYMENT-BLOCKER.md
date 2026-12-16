# Stage 2 deployment blocker — production architecture mismatch

The Stage 2 API layer in this branch is written against the Stage 1 schema supplied for this project (`parents`, `children`, `devices` with `child_id`/ `parent_id`, JWT bearer authentication, and the Stage 1 `requireParent` / `requireDevice` helpers).

A read-only inspection of the currently deployed `familyguard-api` Worker and its bound D1 database on 2026-12-16 found a different, older implementation:

- The deployed Worker uses routes such as `/api/pair/start`, `/api/pair/claim`, and `/api/report`.
- Its D1 database currently has `devices(device_id, device_token_hash, parent_token_hash, pair_code_hash, pair_expires_at, consent_at, last_seen, report_json, created_at)` and `pair_attempts`.
- The deployed database does not currently contain Stage 1 `parents`, `children`, `usage_snapshots`, or the Stage 1 device schema.
- The supplied Stage 1 migration uses `CREATE TABLE IF NOT EXISTS devices`; applying it directly to this database would not replace the old `devices` table and would fail when Stage 1 indexes reference columns such as `child_id`.

## Required before deployment

1. Choose and review a migration strategy: either preserve the existing legacy Worker/database and adapt Stage 2 to its token/device model, or create a separate Stage 1 database and deploy the complete Stage 1 Worker as a planned migration.
2. Back up/export the existing D1 database before any schema migration.
3. Test the selected migration on a separate staging database.
4. Integrate Stage 1 source files and its exact `wrangler.toml` into this repository.
5. Add the existing database name and deployment secrets to GitHub Actions only after the staging validation.

No production D1 schema or deployed Worker was modified during Stage 2 development.

## Production deployment gate

The GitHub Actions deployment workflow is intentionally gated: merging this PR or pushing to `main` runs tests only. The production migration and Worker deployment job runs only after a separate manual `workflow_dispatch` on `main` with `approve_production_deploy` explicitly set to `true`. Do not trigger that approval until staging validation is complete and the owner explicitly authorizes production rollout.

## Scope notes

The Stage 2 endpoints store and return policies; Android enforcement is not yet implemented. The location endpoint accepts explicit device location reports; the Android client still needs a visible permission/consent flow and reporting implementation. The screen-time dashboard depends on usage snapshots uploaded by the Android client.
