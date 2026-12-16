# FamilyGuard — Version 1.0

A transparent, consent-based Android app-usage monitor prototype with a separate parent-dashboard demonstration.

## Included
- Native Android app written in Kotlin.
- Clear explanation of Android Usage Access and a button that opens its system settings.
- Today's app-usage totals from Android UsageStatsManager.
- A daily target reminder (not an enforced limit).
- Responsive parent dashboard prototype with clearly labelled sample data.
- GitHub Actions workflow to compile a debug APK.

## Not included yet
- Remote parent/child synchronization, account system, pairing, or cloud database.
- App blocking or enforcement of screen-time limits.
- Location tracking, camera/microphone access, message reading, hidden monitoring, or bypasses.

The dashboard numbers are demo data, not reports from an actual phone.

## Privacy
Usage statistics stay on the Android device in this version. The app does not upload them. Usage Access is a sensitive special permission and must be granted manually by the device user in Android Settings. The app remains visible and explains what it does.

The daily target is held in memory for this prototype. Uninstalling or clearing app data can remove local data. There is no backup or synchronization.

## Build the APK from an iPhone
1. Open this private GitHub repository in Safari.
2. Confirm the project files are present on the `main` branch.
3. Open the **Actions** tab and select **Build FamilyGuard APK**.
4. Wait for the workflow to finish successfully.
5. Open the successful run and download the `FamilyGuard-debug-apk` artifact.
6. Extract the downloaded ZIP. It contains `app-debug.apk`.
7. Transfer the APK to your Android test phone and install it. Android may ask you to allow installation from the app used to open the APK.

GitHub Actions has usage limits on private repositories. Keep an eye on the account's included minutes. Do not enable paid usage or upgrade.

## Technical requirements
- Android 8.0 (API 26) or later.
- Usage Access must be granted manually.
- Debug APK is for testing/personal use, not a production release.
- A future release APK should use a protected signing key stored only as GitHub Actions secrets. Never commit signing keys or passwords.

## Roadmap
1. Build and verify local usage reporting on a real Android device.
2. Design explicit parent/child pairing and authentication.
3. Verify a remote backend's genuinely free limits, payment-method requirements, and availability in Afghanistan before integration.
4. Add authenticated, encrypted report synchronization.
5. Consider additional parental controls only where Android officially permits them and required permissions are knowingly granted.


## Phase 2 — remote parent dashboard (draft)

A separate draft branch, `feature/remote-parent-dashboard`, contains the first implementation of consent-based remote reporting. It adds an iPhone-sized parent dashboard, a pairing/report API draft, and Android controls for explicit approval and manual synchronization.

**Not live yet:** the API URL is intentionally blank in the Android app. No Cloudflare Worker or D1 database has been created, no child-device information has been uploaded, and the new APK has not been built or tested. Deployment is paused until the Cloudflare account's free-plan/billing status can be verified with read-only billing access. The feature branch has not been merged into `main`.

The first remote version is manual-sync only: the Android user taps **Sync report now**. The dashboard shows the latest uploaded report, not a live screen mirror.
