package org.familyguard.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Keeps the queue moving without waiting for WorkManager's 15-minute window.
 *
 * A capture triggers a flush two seconds later, so a burst of notifications leaves as one
 * request instead of twenty. While the process is alive a 30-second heartbeat flushes
 * again, refreshes the parent's configuration, and re-posts the silent status
 * notification. WorkManager stays in place as the offline and after-reboot backstop.
 */
object SyncLoop {
    private const val TICK_SECONDS = 30L
    private const val DEBOUNCE_SECONDS = 2L
    private const val PROVIDER_EVERY = 4
    private const val REPORT_EVERY = 20

    private val worker = Executors.newSingleThreadScheduledExecutor { runnable ->
        Thread(runnable, "familyguard-sync").apply { isDaemon = true }
    }
    private val busy = AtomicBoolean(false)

    private var heartbeat: ScheduledFuture<*>? = null
    private var pending: ScheduledFuture<*>? = null
    private var ticks = 0

    @Synchronized
    fun start(context: Context) {
        if (heartbeat != null) return
        val app = context.applicationContext
        heartbeat = worker.scheduleWithFixedDelay(
            { tick(app) },
            0L,
            TICK_SECONDS,
            TimeUnit.SECONDS,
        )
    }

    /** Called right after an event lands in the outbox, and on every new capture. */
    @Synchronized
    fun nudge(context: Context) {
        start(context)
        val app = context.applicationContext
        pending?.cancel(false)
        pending = worker.schedule({ tick(app) }, DEBOUNCE_SECONDS, TimeUnit.SECONDS)
    }

    fun online(context: Context): Boolean {
        val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE)
            as? ConnectivityManager ?: return false
        val capabilities = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    // Nothing may escape: one throw would cancel the fixed-delay schedule for good.
    private fun tick(app: Context) {
        try {
            run(app)
        } catch (e: Exception) {
            EventUploader.recordFailure(app, e.message ?: "Sync failed")
        }
    }

    private fun run(app: Context) {
        if (!online(app)) return
        if (!busy.compareAndSet(false, true)) return
        try {
            ticks += 1
            // Provider reads are heavier than a POST, so they keep a slower cadence.
            if (ticks % PROVIDER_EVERY == 0) {
                try {
                    EventSync.run(app)
                } catch (e: Exception) {
                    EventUploader.recordFailure(app, e.message ?: "Sync failed")
                }
            } else {
                EventUploader.upload(app)
            }
            try {
                ConfigSync.refresh(app)
            } catch (_: Exception) {
                // The next tick retries; the upload above already did its work.
            }
            if (ticks % REPORT_EVERY == 0) {
                try {
                    SyncScheduler.enqueueNow(app)
                } catch (_: Exception) {
                    // Usage reporting is best effort.
                }
            }
            refreshStatus(app)
        } finally {
            busy.set(false)
        }
    }

    private fun refreshStatus(app: Context) {
        try {
            if (CollectorConsent.isEnabled(app, CollectorConsent.NOTIFICATIONS)) {
                NotificationCollector.showStatus(app)
            }
        } catch (_: Exception) {
            // A status refresh must never stop the loop.
        }
    }
}
