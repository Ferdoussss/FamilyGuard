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

Not deployed. The API requires a Cloudflare Worker and a D1 database binding named `DB`. The dashboard is served through the Worker static-assets binding named `ASSETS`. `wrangler.jsonc` contains the deployment configuration and points to the existing `family_guard` database. The database schema is in `schema.sql`.

Do not create the database, deploy the Worker, or send any device reports until the owner explicitly approves cloud storage of the child's app-usage and installed-app data. Use the Workers Free plan only; never enable paid usage or billing.

## Security notes before deployment

- Use HTTPS only.
- Keep raw bearer tokens only on the Android device and in the parent's browser storage; the database stores SHA-256 hashes.
- Pairing codes are short-lived and single-use.
- The dashboard uses same-origin API requests and contains no third-party scripts or analytics.
- Pairing attempt records store a SHA-256 hash of the requester's IP for rate limiting and are cleaned up after roughly 24 hours.
- Review Workers and D1 free-tier limits before exposing the API publicly.
- Do not deploy or publish the public Worker until the owner explicitly approves public release.
- Test pairing, report upload/read, unpair deletion, and invalid-token rejection before real use.
