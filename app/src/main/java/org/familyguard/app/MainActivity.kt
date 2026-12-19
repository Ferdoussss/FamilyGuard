package org.familyguard.app

import android.app.Activity
import android.app.AlertDialog
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.work.WorkManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.text.DateFormat
import java.util.Calendar
import java.util.Date
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.TimeUnit

private const val API = "https://familyguard-api.hedi-jamshid420.workers.dev"
private const val REQUEST_CATEGORY = 41

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var details: TextView
    private lateinit var sharingStatus: TextView
    private lateinit var requestBox: LinearLayout
    private var pendingRequestId: String? = null
    private lateinit var notificationsButton: Button
    private lateinit var callsButton: Button
    private lateinit var smsButton: Button
    private var pendingCategory: String? = null
    private var awaitingNotificationAccess = false
    private val prefs by lazy { getSharedPreferences("familyguard_v15", Context.MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SyncLoop.start(this)

        if (AppLock.isLocked(this)) {
            showLockScreen()
            return
        }
        route()
    }

    private fun route() {
        val decision = try {
            SetupConsentStore.readDecision(this)
        } catch (e: Exception) {
            showSetupStorageError(e)
            return
        }

        when (decision) {
            null -> showFirstRunConsent()
            true -> initializeApp()
            false -> showSetupDeclined()
        }
    }

    /** Shown instead of the app when a passcode is set and the grace period passed. */
    private fun showLockScreen() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(48), dp(24), dp(24))
            setBackgroundColor(0xFFF4F7FC.toInt())
        }
        root.addView(label("FamilyGuard is locked", 24f, true))
        root.addView(space(8))
        root.addView(label(
            "Enter the passcode set on this phone to open FamilyGuard.",
            14f,
            false
        ))
        root.addView(space(20))
        val input = android.widget.EditText(this).apply {
            inputType = android.text.InputType.TYPE_CLASS_NUMBER or
                android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD
            hint = "Passcode"
            setSingleLine()
        }
        root.addView(input)
        root.addView(space(12))
        val message = label("", 13f, false)
        root.addView(message)
        root.addView(space(8))
        root.addView(button("Unlock") {
            if (AppLock.matches(this, input.text.toString().trim())) {
                AppLock.markUnlocked(this)
                route()
            } else {
                message.text = "Wrong passcode."
                input.setText("")
            }
        })
        root.addView(space(24))
        root.addView(card(
            "Monitoring is still visible",
            "The passcode protects this screen, not the monitoring. The \"FamilyGuard is sharing activity\" notification stays in the shade, and the phone user can stop collection at any time in Android Settings > Notification access, or stop the app in Settings > Apps."
        ))
        setContentView(root)
    }

    override fun onResume() {
        super.onResume()
        if (isPaired()) {
            Thread {
                ConfigSync.refresh(this)
                runOnUiThread { renderRequests() }
            }.start()
        }
        if (::status.isInitialized && AppLock.isLocked(this)) {
            showLockScreen()
            return
        }
        if (::status.isInitialized) refresh()
        // Coming back from Settings > Notification access should finish the switch the
        // phone user already confirmed, instead of leaving the category off until they
        // find the button a second time.
        if (awaitingNotificationAccess && hasNotificationAccess()) {
            awaitingNotificationAccess = false
            pendingRequestId?.let { id ->
                pendingRequestId = null
                recordDecision(id, "approved")
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                !hasPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            ) {
                requestPermissions(
                    arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), REQUEST_CATEGORY
                )
            }
            enableCategory(CollectorConsent.NOTIFICATIONS)
            return
        }
        refreshSharing()
    }

    private fun showFirstRunConsent() {
        // A clear first-run consent choice is required before FamilyGuard starts.
        // The launcher icon remains visible regardless of the answer.
        android.app.AlertDialog.Builder(this)
            .setTitle("Welcome to FamilyGuard")
            .setMessage(
                "FamilyGuard's launcher icon will remain visible on this device. " +
                    "Do you agree to continue with the visible FamilyGuard setup? " +
                    "Choosing NO declines setup."
            )
            .setCancelable(false)
            .setPositiveButton("YES — Continue") { _, _ -> saveFirstRunChoice(true) }
            .setNegativeButton("NO — Decline") { _, _ -> saveFirstRunChoice(false) }
            .show()
    }

    private fun saveFirstRunChoice(accepted: Boolean) {
        try {
            SetupConsentStore.saveDecisionOnce(this, accepted)
            if (accepted) {
                initializeApp()
            } else {
                stopSharingAfterDecline()
                showSetupDeclined()
            }
        } catch (e: Exception) {
            showSetupStorageError(e)
        }
    }

    /**
     * Declining first-run setup must also stop any work left by an older installation.
     * Cancel local sync immediately, then ask the server to revoke the old pairing.
     * If the network request fails, the encrypted credential is retained, but no
     * local periodic or one-time sync work remains scheduled.
     */
    private fun stopSharingAfterDecline() {
        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync")
        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync-now")
        EventScheduler.cancel(this)
        prefs.edit()
            .remove("pairing_code")
            .remove("last_sync")
            .putBoolean("paired", false)
            .apply()

        val token = try {
            DeviceCredentialStore.getToken(this)
        } catch (_: Exception) {
            null
        }
        if (!token.isNullOrBlank()) {
            Thread {
                try {
                    request("/api/pair/revoke", "POST", JSONObject(), token)
                    DeviceCredentialStore.clearToken(this)
                } catch (_: Exception) {
                    // Keep the encrypted credential for audit/recovery; local sync is already stopped.
                }
            }.start()
        }
    }

    private fun showSetupDeclined() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(32), dp(24), dp(24))
            setBackgroundColor(0xFFF4F7FC.toInt())
        }
        root.addView(label("FamilyGuard setup declined", 25f, true))
        root.addView(space(12))
        root.addView(label(
            "You chose not to continue with setup. FamilyGuard has not started pairing or sharing usage information. Its launcher icon remains visible. To remove the app, use Android's normal app-uninstall controls.",
            16f,
            false
        ))
        root.addView(space(20))
        root.addView(button("Close FamilyGuard", secondary = true) { finish() })
        setContentView(root)
    }

    private fun showSetupStorageError(error: Exception) {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(32), dp(24), dp(24))
            setBackgroundColor(0xFFF4F7FC.toInt())
        }
        root.addView(label("FamilyGuard could not verify setup", 24f, true))
        root.addView(space(12))
        root.addView(label(
            "For safety, setup has stopped. Your saved choice was not changed. " +
                "Please do not clear app data to bypass this check. Details: ${error.message}",
            15f,
            false
        ))
        root.addView(space(20))
        root.addView(button("Close FamilyGuard", secondary = true) { finish() })
        setContentView(root)
    }

    private fun initializeApp() {
        buildUi()
        refresh()
        if (isPaired()) SyncScheduler.schedule(this)
        if (CollectorConsent.anyEnabled(this)) EventScheduler.schedule(this)
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(28))
            setBackgroundColor(0xFFF4F7FC.toInt())
        }
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            addView(root, FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                android.view.ViewGroup.LayoutParams.WRAP_CONTENT
            ))
        }
        setContentView(scroll)

        root.addView(label("FamilyGuard", 30f, true))
        root.addView(label("Family safety and screen-time insights", 15f, false))
        root.addView(space(18))
        root.addView(card(
            "Your privacy comes first",
            "This app shares only the categories switched on below, and only after the phone user starts pairing and the parent claims the one-time code. Every category is off until the phone user turns it on. Banking, authenticator and password-manager apps are always skipped, and one-time codes are replaced before anything leaves the phone. FamilyGuard never hides what it does: the sharing notification is always visible and the app is always listed in Settings > Apps."
        ))
        root.addView(space(18))

        requestBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(requestBox)
        renderRequests()

        root.addView(sectionTitle("Device permission"))
        status = label("Checking Usage Access…", 15f, true)
        root.addView(card("Usage Access and today's activity", status))
        root.addView(button("Open Usage Access settings") {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        })
        root.addView(button("Refresh today's usage (UTC)") { refresh() })

        root.addView(space(20))
        root.addView(sectionTitle("What this phone shares"))
        sharingStatus = label("", 13f, false)
        root.addView(card("Activity categories", sharingStatus))
        notificationsButton = button("Notifications: off") { toggleNotifications() }
        root.addView(notificationsButton)
        callsButton = button("Call log: off") { toggleCalls() }
        root.addView(callsButton)
        smsButton = button("SMS: off") { toggleSms() }
        root.addView(smsButton)
        root.addView(button("Open notification access settings") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        })
        root.addView(label(
            "Each category is off until someone using this phone turns it on and confirms what is collected. Turning a category off stops collection immediately. The parent dashboard can pause everything and can ask for a category, but it cannot switch one on from the web. A request appears here as a banner, and only someone holding this phone can allow it.",
            12f,
            false
        ))

        root.addView(space(20))
        root.addView(sectionTitle("Parent connection"))
        details = label("Not paired. No information is being uploaded.", 14f, false).apply {
            setTextIsSelectable(true)
        }
        root.addView(card("Pairing and sync status", details))
        root.addView(button("Start pairing — share usage with parent") { startPairing() })
        root.addView(button("Sync usage now") { SyncScheduler.enqueueNow(this) })
        root.addView(button("Upload queued activity now") {
            EventScheduler.enqueueNow(this)
            details.text = "Upload requested. " + EventUploader.lastStatus(this)
        })
        root.addView(button("Disconnect this phone", secondary = true) { disconnect() })

        root.addView(space(20))
        root.addView(sectionTitle("This phone's screen"))
        root.addView(button(
            if (LauncherIcon.isHidden(this)) "Show FamilyGuard in the app list"
            else "Hide FamilyGuard from the app list"
        ) { toggleLauncherIcon() })
        root.addView(button(
            if (AppLock.isEnabled(this)) "Change passcode" else "Set a passcode"
        ) { promptPasscode() })
        if (AppLock.isEnabled(this)) {
            root.addView(button("Remove passcode", secondary = true) {
                AlertDialog.Builder(this)
                    .setTitle("Remove passcode?")
                    .setMessage("FamilyGuard will open without a passcode.")
                    .setPositiveButton("Remove") { _, _ ->
                        AppLock.clear(this)
                        recreate()
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            })
        }
        root.addView(label(
            "Hiding the icon only removes the launcher shortcut. FamilyGuard stays in Settings > Apps, the sharing notification stays visible, and tapping that notification opens this screen. The passcode locks this screen only.",
            12f,
            false
        ))

        root.addView(space(20))
        root.addView(sectionTitle("How usage sharing works"))
        root.addView(card(
            "On this phone",
            "1. The phone user opens FamilyGuard.\n2. They choose Usage Access in Android Settings.\n3. They tap Start pairing and share the temporary code with the parent.\n4. The parent enters the code on the dashboard.\n\nWhen paired, usage summaries sync over the internet about every 6 hours. Android may delay background work to save battery. The phone user can disconnect at any time."
        ))
        root.addView(space(12))
        root.addView(label("FamilyGuard • Version " + appVersion(), 12f, false))
    }

    private fun toggleLauncherIcon() {
        val hide = !LauncherIcon.isHidden(this)
        LauncherIcon.setHidden(this, hide)
        AlertDialog.Builder(this)
            .setTitle(if (hide) "Icon hidden" else "Icon shown")
            .setMessage(
                if (hide) {
                    "FamilyGuard no longer appears in the app list or drawer.\n\n" +
                        "It is still in Settings > Apps, the sharing notification is still " +
                        "shown, and tapping that notification opens this screen. You can bring " +
                        "the icon back from this screen at any time."
                } else {
                    "FamilyGuard is back in the app list."
                }
            )
            .setPositiveButton("OK") { _, _ -> recreate() }
            .show()
    }

    private fun promptPasscode() {
        val input = android.widget.EditText(this).apply {
            inputType = android.text.InputType.TYPE_CLASS_NUMBER or
                android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD
            hint = "4 to 8 digits"
            setSingleLine()
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle(if (AppLock.isEnabled(this)) "Change passcode" else "Set a passcode")
            .setMessage(
                "The passcode is asked for when this screen opens, and again after two " +
                    "minutes away. It does not stop collection, and it does not hide the " +
                    "sharing notification.\n\nIf you forget it, the only way back in is to " +
                    "clear FamilyGuard's data or reinstall it, which also removes the pairing."
            )
            .setView(input)
            .setPositiveButton("Save", null)
            .setNegativeButton("Cancel", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val pin = input.text.toString().trim()
                if (pin.length < 4 || pin.length > 8) {
                    input.error = "Use 4 to 8 digits."
                    return@setOnClickListener
                }
                AppLock.setPin(this, pin)
                dialog.dismiss()
                recreate()
            }
        }
        dialog.show()
    }

    private fun startPairing() {
        if (isPaired()) {
            details.text = "Already paired. Disconnect first to generate a new pairing code."
            return
        }
        val deviceId = prefs.getString("device_id", null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString("device_id", it).apply()
        }
        val token = try {
            DeviceCredentialStore.getToken(this) ?: randomToken().also {
                DeviceCredentialStore.saveToken(this, it)
            }
        } catch (e: Exception) {
            details.text = "Could not access the saved device credential: ${e.message}. No pairing request was sent. Your saved credential was not changed."
            return
        }
        details.text = "Requesting a one-time pairing code…"
        Thread {
            try {
                val body = JSONObject().put("consent", true)
                    .put("deviceId", deviceId).put("deviceToken", token)
                val result = request("/api/pair/start", "POST", body, null)
                val code = result.getString("pairingCode")
                prefs.edit().putString("pairing_code", code).apply()
                SyncScheduler.schedule(this)
                runOnUiThread {
                    details.text = "Pairing code: $code\n\nGive this 12-digit code to the parent to enter on the FamilyGuard dashboard. It expires in 10 minutes. Pairing is not complete until the parent claims it."
                }
            } catch (e: Exception) {
                // Keep the same credential: the server may have accepted the request even if
                // the response was lost. A retry can safely replace the pending pairing code.
                prefs.edit().remove("pairing_code").apply()
                runOnUiThread {
                    details.text = "Could not start pairing: ${e.message}. Your saved device credential was kept; check the connection and try again."
                }
            }
        }.start()
    }

    private fun disconnect() {
        val token = try { DeviceCredentialStore.getToken(this) } catch (e: Exception) {
            details.text = "Saved device credential could not be unlocked: ${e.message}"
            return
        }
        if (token.isNullOrBlank()) {
            details.text = "This phone has no active pairing."
            return
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("Disconnect FamilyGuard?")
            .setMessage("This removes this phone's paired server record and stops automatic usage sharing.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Disconnect") { _, _ ->
                Thread {
                    try {
                        // Do not clear local credentials until the server confirms revocation.
                        request("/api/pair/revoke", "POST", JSONObject(), token)
                        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync")
                        WorkManager.getInstance(this).cancelUniqueWork("familyguard-usage-sync-now")
                        EventScheduler.cancel(this)
                        DeviceCredentialStore.clearToken(this)
                        prefs.edit().remove("pairing_code")
                            .remove("last_sync").putBoolean("paired", false).apply()
                        runOnUiThread {
                            details.text = "Disconnected. The server confirmed removal and automatic sharing is stopped."
                            refreshSharing()
                        }
                    } catch (e: Exception) {
                        runOnUiThread {
                            details.text = "Disconnect was not confirmed: ${e.message}. Your pairing information was kept; check the internet connection and try again."
                        }
                    }
                }.start()
            }.show()
    }

    private fun refresh() {
        refreshSharing()
        val pendingCode = prefs.getString("pairing_code", null)
        if (!prefs.getBoolean("paired", false) && !pendingCode.isNullOrBlank()) {
            details.text = "Pairing code: $pendingCode\nEnter it on the parent dashboard. It expires in 10 minutes."
        }
        val allowed = hasUsageAccess()
        status.text = if (allowed) "Usage Access: granted" else "Usage Access: not granted"
        if (!allowed) return

        val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val start = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val stats = manager.queryAndAggregateUsageStats(start, System.currentTimeMillis())?.values ?: emptyList()
        val total = stats.filter { it.packageName != packageName }.sumOf { it.totalTimeInForeground }
        status.text = "Usage Access: granted\nToday's app time (UTC): ${duration(total)}"

        if (isPaired()) {
            val last = prefs.getLong("last_sync", 0L)
            details.text = if (last == 0L) "Paired. Waiting for first successful usage sync."
                else "Paired. Last successful sync: ${DateFormat.getDateTimeInstance().format(Date(last))}"
        } else if (details.text.isNullOrBlank()) {
            details.text = "Not paired. No information is being uploaded."
        }
    }

    private fun hasUsageAccess(): Boolean {
        val ops = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(), packageName) == AppOpsManager.MODE_ALLOWED
    }

    /* ---------------------------------------------------- activity categories */

    /**
     * A parent asked for a category. It is only a request: the phone user decides, and
     * nothing is switched on until they tap Allow here.
     */
    private fun renderRequests() {
        if (!::requestBox.isInitialized) return
        requestBox.removeAllViews()
        val pending = try {
            ConfigSync.pending(this)
        } catch (_: Exception) {
            emptyList()
        }
        if (pending.isEmpty()) return
        for (request in pending) {
            val name = when (request.category) {
                CollectorConsent.NOTIFICATIONS -> "notifications"
                CollectorConsent.CALLS -> "the call log"
                CollectorConsent.SMS -> "SMS messages"
                else -> request.category
            }
            val cardView = card(
                "Parent asked to share $name",
                "Someone with the dashboard code asked for this category. Nothing has been switched on. Allow starts sharing it now and tells the dashboard; Decline leaves it off."
            )
            requestBox.addView(cardView)
            requestBox.addView(button("Allow sharing $name") { approveRequest(request) })
            requestBox.addView(button("Decline", secondary = true) { declineRequest(request) })
            requestBox.addView(space(14))
        }
    }

    private fun approveRequest(request: ConfigSync.Request) {
        val ready = when (request.category) {
            CollectorConsent.NOTIFICATIONS -> hasNotificationAccess()
            CollectorConsent.CALLS -> hasPermission(android.Manifest.permission.READ_CALL_LOG)
            CollectorConsent.SMS -> hasPermission(android.Manifest.permission.READ_SMS)
            else -> false
        }
        if (!ready) {
            pendingRequestId = request.id
            when (request.category) {
                CollectorConsent.NOTIFICATIONS -> {
                    awaitingNotificationAccess = true
                    startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                }
                CollectorConsent.CALLS -> {
                    pendingCategory = CollectorConsent.CALLS
                    requestPermissions(arrayOf(android.Manifest.permission.READ_CALL_LOG), REQUEST_CATEGORY)
                }
                CollectorConsent.SMS -> {
                    pendingCategory = CollectorConsent.SMS
                    requestPermissions(arrayOf(android.Manifest.permission.READ_SMS), REQUEST_CATEGORY)
                }
            }
            details.text = "Android has to grant the permission first. The request stays pending until it does."
            return
        }
        enableCategory(request.category)
        recordDecision(request.id, "approved")
    }

    private fun declineRequest(request: ConfigSync.Request) {
        recordDecision(request.id, "declined")
    }

    private fun recordDecision(id: String, decision: String) {
        Thread {
            val sent = ConfigSync.decide(this, id, decision)
            if (sent) ConfigSync.forget(this, id)
            runOnUiThread {
                if (!sent) details.text = "Could not send the answer. It will be asked again at the next sync."
                renderRequests()
                refreshSharing()
            }
        }.start()
    }

    private fun refreshSharing() {
        if (!::sharingStatus.isInitialized) return
        val notifications = CollectorConsent.isEnabled(this, CollectorConsent.NOTIFICATIONS)
        val calls = CollectorConsent.isEnabled(this, CollectorConsent.CALLS)
        val sms = CollectorConsent.isEnabled(this, CollectorConsent.SMS)
        val queued = try {
            EventOutbox.pendingCount(this)
        } catch (_: Exception) {
            0
        }

        val text = StringBuilder()
        text.append(if (notifications && hasNotificationAccess()) "Notifications: sharing" else if (notifications) "Notifications: on, waiting for notification access" else "Notifications: off")
        text.append("\n")
        text.append(if (calls && hasPermission(android.Manifest.permission.READ_CALL_LOG)) "Call log: sharing" else if (calls) "Call log: on, waiting for permission" else "Call log: off")
        text.append("\n")
        text.append(if (sms && hasPermission(android.Manifest.permission.READ_SMS)) "SMS: sharing" else if (sms) "SMS: on, waiting for permission" else "SMS: off")
        text.append("\n")
        text.append(
            if (hasNotificationAccess()) "Android notification access: granted"
            else "Android notification access: NOT granted (needed to read notifications)"
        )
        text.append("\n\n")
        val online = SyncLoop.online(this)
        text.append(
            when {
                queued == 0 -> "Nothing waiting to upload."
                online -> "$queued item(s) queued. Uploading every 30 seconds; a new item goes within a few seconds."
                else -> "$queued item(s) waiting. No network right now; they upload as soon as one is available."
            }
        )
        text.append("\n")
        text.append(EventUploader.lastStatus(this))
        text.append("\n\n")
        text.append(NotificationStats.summary(this))
        sharingStatus.text = text.toString()

        if (::notificationsButton.isInitialized) {
            notificationsButton.text = "Notifications: " + onOff(notifications)
            callsButton.text = "Call log: " + onOff(calls)
            smsButton.text = "SMS: " + onOff(sms)
        }
    }

    private fun onOff(enabled: Boolean) = if (enabled) "on (tap to stop)" else "off (tap to start)"

    private fun appVersion(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "unknown"
    } catch (_: Exception) {
        "unknown"
    }

    private fun hasPermission(permission: String): Boolean =
        checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun hasNotificationAccess(): Boolean {
        val enabled = Settings.Secure.getString(
            contentResolver, "enabled_notification_listeners"
        ) ?: return false
        return enabled.split(":").any { it.startsWith("$packageName/") }
    }

    private fun toggleNotifications() {
        if (CollectorConsent.isEnabled(this, CollectorConsent.NOTIFICATIONS)) {
            disableCategory(CollectorConsent.NOTIFICATIONS)
            return
        }
        confirmEnable(
            "Share notifications?",
            "FamilyGuard will store the title, text and sender of notifications from this phone in your parent dashboard, including messages from chat apps. " +
                "Notifications from banking, authenticator and password-manager apps are skipped. One-time codes are replaced on the phone before anything is uploaded. " +
                "A permanent notification will remind you that this is on. You can stop it here at any time."
        ) {
            if (!hasNotificationAccess()) {
                awaitingNotificationAccess = true
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                details.text = "Switch on notification access for FamilyGuard in the list, then come back. Sharing starts on its own."
                return@confirmEnable
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                !hasPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            ) {
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), REQUEST_CATEGORY)
            }
            enableCategory(CollectorConsent.NOTIFICATIONS)
        }
    }

    private fun toggleCalls() {
        if (CollectorConsent.isEnabled(this, CollectorConsent.CALLS)) {
            disableCategory(CollectorConsent.CALLS)
            return
        }
        confirmEnable(
            "Share the call log?",
            "FamilyGuard will store call-log entries from this phone: number, saved contact name, call type (incoming, outgoing, missed, rejected, blocked) and duration. " +
                "Entries removed from the phone later are marked as deleted instead of disappearing. You can stop this here at any time."
        ) {
            if (hasPermission(android.Manifest.permission.READ_CALL_LOG)) {
                enableCategory(CollectorConsent.CALLS)
            } else {
                pendingCategory = CollectorConsent.CALLS
                requestPermissions(arrayOf(android.Manifest.permission.READ_CALL_LOG), REQUEST_CATEGORY)
            }
        }
    }

    private fun toggleSms() {
        if (CollectorConsent.isEnabled(this, CollectorConsent.SMS)) {
            disableCategory(CollectorConsent.SMS)
            return
        }
        confirmEnable(
            "Share SMS messages?",
            "FamilyGuard will store SMS text messages on this phone with the sender or recipient number and whether each was sent or received. " +
                "Drafts are not collected. Messages removed from the phone later are marked as deleted instead of disappearing. You can stop this here at any time."
        ) {
            if (hasPermission(android.Manifest.permission.READ_SMS)) {
                enableCategory(CollectorConsent.SMS)
            } else {
                pendingCategory = CollectorConsent.SMS
                requestPermissions(arrayOf(android.Manifest.permission.READ_SMS), REQUEST_CATEGORY)
            }
        }
    }

    private fun confirmEnable(title: String, message: String, onConfirm: () -> Unit) {
        AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(message)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Turn on") { _, _ -> onConfirm() }
            .show()
    }

    private fun enableCategory(category: String) {
        CollectorConsent.setEnabled(this, category, true)
        if (category == CollectorConsent.NOTIFICATIONS) {
            NotificationCollector.showStatus(this)
        }
        EventScheduler.schedule(this)
        EventScheduler.enqueueNow(this)
        refreshSharing()
        renderRequests()
    }

    private fun disableCategory(category: String) {
        CollectorConsent.setEnabled(this, category, false)
        val types = when (category) {
            CollectorConsent.NOTIFICATIONS -> listOf("notification", "notification_dismissed")
            CollectorConsent.CALLS -> listOf("call", "call_deleted")
            CollectorConsent.SMS -> listOf("sms", "sms_deleted")
            else -> emptyList()
        }
        val dropped = try {
            EventOutbox.purgeTypes(this, types)
        } catch (_: Exception) {
            0
        }
        if (!CollectorConsent.anyEnabled(this)) EventScheduler.cancel(this)
        if (category == CollectorConsent.NOTIFICATIONS) {
            NotificationCollector.cancelStatusNotification(this)
        }
        refreshSharing()
        if (dropped > 0) {
            details.text = "Stopped sharing this category and discarded $dropped item(s) that had not been uploaded."
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val category = pendingCategory
        pendingCategory = null
        if (requestCode != REQUEST_CATEGORY || category == null) return
        val granted = grantResults.isNotEmpty() &&
            grantResults.all { it == PackageManager.PERMISSION_GRANTED }
        if (granted) {
            enableCategory(category)
            pendingRequestId?.let { id ->
                pendingRequestId = null
                recordDecision(id, "approved")
            }
        } else {
            refreshSharing()
        }
    }

    private fun isPaired(): Boolean = prefs.getBoolean("paired", false)

    private fun request(path: String, method: String, body: JSONObject, token: String?): JSONObject {
        val c = (URL(API + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 15000; readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
            if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
            doOutput = method != "GET"
        }
        try {
            if (method != "GET") c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val json = JSONObject(raw)
            if (code !in 200..299 || !json.optBoolean("ok", false))
                throw IllegalStateException(json.optString("error", "Server error ($code)"))
            return json
        } finally { c.disconnect() }
    }

    private fun randomToken(): String {
        val bytes = ByteArray(32); SecureRandom().nextBytes(bytes)
        return android.util.Base64.encodeToString(bytes,
            android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING)
    }

    private fun sectionTitle(value: String) = label(value, 20f, true).apply {
        setPadding(0, dp(4), 0, dp(8))
    }

    private fun label(value: String, size: Float, bold: Boolean) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(0xFF172554.toInt())
        if (bold) setTypeface(typeface, Typeface.BOLD)
        setPadding(0, dp(5), 0, dp(5))
        setLineSpacing(dp(3).toFloat(), 1f)
    }

    private fun button(value: String, secondary: Boolean = false, action: () -> Unit) = Button(this).apply {
        text = value
        isAllCaps = false
        textSize = 15f
        minHeight = dp(52)
        setTextColor(if (secondary) 0xFF1E3A8A.toInt() else 0xFFFFFFFF.toInt())
        backgroundTintList = ColorStateList.valueOf(
            if (secondary) 0xFFE2EAF7.toInt() else 0xFF2457A6.toInt()
        )
        setPadding(dp(12), dp(8), dp(12), dp(8))
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(8) }
        setOnClickListener { action() }
    }

    private fun card(title: String, body: String) = card(title, label(body, 14f, false))

    private fun card(title: String, body: View) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(14), dp(16), dp(14))
        background = GradientDrawable().apply {
            setColor(0xFFFFFFFF.toInt())
            cornerRadius = dp(16).toFloat()
            setStroke(dp(1), 0xFFE0E8F3.toInt())
        }
        elevation = dp(2).toFloat()
        addView(label(title, 16f, true))
        addView(body)
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = dp(4) }
    }

    private fun space(h: Int) = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(1, dp(h))
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun duration(ms: Long): String {
        val mins = TimeUnit.MILLISECONDS.toMinutes(ms)
        return "${mins / 60}h ${mins % 60}m"
    }
}
