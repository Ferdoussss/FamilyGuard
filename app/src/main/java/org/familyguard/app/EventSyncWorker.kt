package org.familyguard.app

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Collects what the phone user enabled, then drains the queue. */
object EventSync {
    fun run(context: Context): EventUploader.Result {
        try {
            CallLogCollector.sync(context)
        } catch (_: Exception) {
            // A provider failure must not stop the upload of what is already queued.
        }
        try {
            SmsCollector.sync(context)
        } catch (_: Exception) {
            // Ignore.
        }
        return EventUploader.upload(context)
    }
}

/**
 * Uploads queued activity every 30 minutes when a network is available.
 * WorkManager keeps the request across reboots and defers it while offline,
 * which is what makes "store now, upload later" work without a live connection.
 */
class EventSyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        SyncLoop.start(applicationContext)
        val accepted = try {
            SetupConsentStore.readDecision(applicationContext) == true
        } catch (_: Exception) {
            false
        }
        if (!accepted) return Result.success()
        // With the launcher icon hidden, this notification is the way back into the app.
        // Re-posting it on every sync means it returns even if something cleared it.
        if (CollectorConsent.isEnabled(applicationContext, CollectorConsent.NOTIFICATIONS)) {
            try {
                NotificationCollector.showStatus(applicationContext)
            } catch (_: Exception) {
                // Best effort; the upload below still matters.
            }
        }
        return try {
            if (isStopped) return Result.success()
            ConfigSync.refresh(applicationContext)
            EventSync.run(applicationContext)
            Result.success()
        } catch (e: Exception) {
            EventUploader.recordFailure(applicationContext, e.message ?: "Upload failed")
            if (runAttemptCount < 5) Result.retry() else Result.failure()
        }
    }
}

object EventScheduler {
    private const val PERIODIC = "familyguard-events-sync"
    private const val NOW = "familyguard-events-sync-now"
    private const val SOON = "familyguard-events-sync-soon"

    fun schedule(context: Context) {
        val work = PeriodicWorkRequestBuilder<EventSyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            )
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            PERIODIC, ExistingPeriodicWorkPolicy.KEEP, work
        )
    }

    fun enqueueNow(context: Context) {
        val work = OneTimeWorkRequestBuilder<EventSyncWorker>()
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            )
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, work)
    }

    /**
     * Uploads shortly after something is captured instead of waiting for the next
     * periodic run. KEEP collapses a burst of notifications into one upload.
     */
    fun enqueueSoon(context: Context) {
        val work = OneTimeWorkRequestBuilder<EventSyncWorker>()
            .setInitialDelay(5, TimeUnit.SECONDS)
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            )
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(SOON, ExistingWorkPolicy.REPLACE, work)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC)
        WorkManager.getInstance(context).cancelUniqueWork(NOW)
        WorkManager.getInstance(context).cancelUniqueWork(SOON)
    }
}
