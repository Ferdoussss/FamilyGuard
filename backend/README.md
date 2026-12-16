# FamilyGuard remote reports (Phase 2)

This folder contains the first remote-report API draft.

## Data flow

1. The Android user opens FamilyGuard and explicitly approves report sharing.
2. Android asks the API for a one-time 12-digit pairing code (expires after 10 minutes).
3. The parent enters that code in the iPhone dashboard.
4. Android uploads only app usage totals and the launchable-app list.
5. The iPhone dashboard reads the latest report using a separate parent credential.

## Stored data

The D1 database stores one latest report per paired device:
- Android-generated device identifier
- Hashed device and parent credentials (raw tokens are not stored)
- Consent and last-sync timestamps
- Today's total minutes, app labels/package identifiers and usage minutes

No messages, contacts, passwords, photos, camera, microphone, precise location or browsing history are collected. No historical reports are retained. Disconnecting from the parent dashboard deletes the paired device row and latest report.

## Deployment status

Deployed on the Cloudflare Workers Free plan at `https://familyguard-api.hedi-jamshid420.workers.dev`. The Worker serves the parent dashboard at `/` and the health endpoint at `/api/health`. Its D1 binding is named `DB` and points to the existing `family_guard` database. `wrangler.jsonc` records the deployment configuration and the database schema is in `schema.sql`.

The API and dashboard have been deployed and checked. No Android device has been paired and no device report has been uploaded yet. Keep testing on an explicitly consenting test phone first. Do not enable paid usage or billing.

## Security notes before deployment

- Use HTTPS only.
- Keep raw bearer tokens only on the Android device and in the parent's browser storage; the database stores SHA-256 hashes.
- Pairing codes are short-lived and single-use.
- The dashboard uses same-origin API requests and contains no third-party scripts or analytics.
- Pairing attempt records store a SHA-256 hash of the requester's IP for rate limiting and are cleaned up after roughly 24 hours.
- Review Workers and D1 free-tier limits before exposing the API publicly.
- Do not deploy or publish the public Worker until the owner explicitly approves public release.
- Test pairing, report upload/read, unpair deletion, and invalid-token rejection before real use.
