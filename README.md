# FamilyGuard — Version 1.2

A transparent, consent-based Android app-usage prototype with optional parent pairing and manual cloud reports.

## Included
- Native Android app written in Kotlin.
- Today's app-usage totals using Android UsageStatsManager.
- A daily target reminder (not an enforced limit).
- Optional notification history using Android's official NotificationListenerService.
- Notification history is stored locally on the Android device; no cloud connection or upload.
- Notification text capture is OFF by default. When off, only app name and time are saved.
- History is limited to the latest 200 records and can be cleared in the app.
- Optional parent dashboard pairing through the FamilyGuard Cloudflare Worker API. The phone user must approve pairing and manually press Sync; no automatic reporting runs in the background.
- Remote reports contain today's screen-time totals, app names and package identifiers. Notification history and notification text are never uploaded.
- Pairing uses a temporary 12-digit code (10-minute expiry), a random device credential and a separate parent token. Disconnect revokes the device credential and deletes the stored device/report row.
- GitHub Actions workflow to compile a debug APK.

## Important notification privacy
Notification Access is a sensitive Android permission. The phone user must manually enable FamilyGuard in Android Settings and should be told what it collects. Android may expose private notification content through this permission. Keep the optional Save notification titles and text switch OFF unless that content is genuinely needed and the phone user agrees. Do not use this feature secretly or to collect passwords, verification codes, or private conversations without permission.

Only notifications received after Notification Access is enabled can be recorded. Android apps can hide or limit notification content, so some records may contain only an app name and time. The app does not recover old notifications from before permission was granted. Android system broadcasts also record app install, update and removal events locally; these are separate from notification content.

## Optional launcher icon hiding (consent-based)

On first launch, FamilyGuard asks the phone user whether they want to hide the launcher icon. The default is to keep it visible unless the user explicitly chooses Yes. Hiding affects only the MainActivity launcher component; it does not hide the installed package from Android Settings, stop Android system indicators, or grant any permission.

To restore the launcher icon after choosing Yes, open `familyguard://restore` in the phone's browser and tap **Restore FamilyGuard icon**. The recovery activity remains enabled while the main launcher activity is disabled, but it does not have a separate launcher icon. If the device/browser does not open the recovery link, the icon may not be recoverable through the launcher; use Android Settings → Apps → FamilyGuard to inspect the installed app or uninstall it. Device and launcher behavior can vary, so test this recovery route on the target Samsung device before relying on icon hiding.

The icon choice is stored locally. Hiding the icon does not enable Usage Access, Notification Access, notification text storage, or any remote monitoring. The app remains visible in Android Settings → Apps.

## Not included yet
- Automatic/background synchronization, accounts, app blocking, or enforcement of screen-time limits.
- App blocking or enforcement of screen-time limits.
- Location tracking, camera/microphone access, hidden monitoring, or bypasses.
- A real parent dashboard connection; its numbers are demo data only.

## Storage and privacy
- Local usage statistics and notification history are read/stored on the Android device. Notification history is never sent to the server.
- Remote sharing is optional. The phone user must explicitly approve pairing, then manually press **Sync report now**. Automatic screen-time reporting is available only after the phone user separately enables it. Notification history is never uploaded.
- A remote report contains the date, total screen-time minutes, per-app minutes, app labels and Android package identifiers, plus a list of launchable app labels and package identifiers.
- The Cloudflare D1 database stores the paired device record, hashes of device/parent credentials, pairing metadata, and the latest report JSON. The Worker does not store notification text, messages, passwords, location, camera or microphone data.
- Disconnecting from the Android app deletes the paired device row and its latest report from the active D1 database. This is not a guarantee about any provider-level backup retention.
- Device credentials are stored in the app's private Android storage. Android backup is disabled for this app. Uninstalling or clearing app data removes the local credentials and local history; it does not automatically revoke a cloud pairing.
- Android's Usage Access and Notification Access can be revoked at any time in system settings.

## Build the APK from an iPhone
1. Open this private GitHub repository in Safari.
2. Open the Actions tab and select Build FamilyGuard APK.
3. Wait for the workflow to finish successfully.
4. Open the successful run and download the FamilyGuard-debug-apk artifact.
5. Extract the ZIP. It contains app-debug.apk.
6. Transfer the APK to your Android test phone and install it.

GitHub Actions has usage limits on private repositories. Keep an eye on the account's included minutes. Do not enable paid usage or upgrade.

## Technical requirements
- Android 8.0 (API 26) or later.
- Usage Access and Notification Access must be granted manually in Android Settings.
- Debug APK is for testing/personal use, not a production release.
- A future release APK should use a protected signing key stored only as GitHub Actions secrets. Never commit signing keys or passwords.

## Roadmap
1. Verify local usage and notification reporting on a real Android device.
2. Design transparent parent/child pairing and authentication.
3. Verify a remote backend's genuinely free limits, payment-method requirements, and availability in Afghanistan before integration.
4. Add authenticated, encrypted report synchronization only after the privacy and zero-cost checks pass.
