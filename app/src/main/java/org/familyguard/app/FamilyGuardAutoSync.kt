package org.familyguard.app

import android.app.AppOpsManager
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Process
import java.text.DateFormat
import java.util.Date

object FamilyGuardAutoSync {
    private const val JOB_ID = 73104
    private const val PREFS = "familyguard_remote_ui"
    private const val ENABLED_KEY = "automatic_sync_enabled"
    const val INTERVAL_MS = 6L * 60L * 60L * 1000L

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(ENABLED_KEY, false)

    fun setEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putBoolean(ENABLED_KEY, enabled).apply()
        if (enabled) schedule(context) else cancel(context)
    }

    private fun schedule(context: Context) {
        val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
        val component = ComponentName(context, FamilyGuardAutoSyncJobService::class.java)
        val job = JobInfo.Builder(JOB_ID, component)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(INTERVAL_MS)
            .setPersisted(true)
            .setBackoffCriteria(15L * 60L * 1000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .build()
        scheduler.schedule(job)
    }

    private fun cancel(context: Context) {
        context.getSystemService(JobScheduler::class.java)?.cancel(JOB_ID)
    }

    fun hasUsageAccess(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        return appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        ) == AppOpsManager.MODE_ALLOWED
    }

    fun recordSuccessfulSync(context: Context) {
        val time = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT)
            .format(Date())
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString("last_sync", time).apply()
    }
}

class FamilyGuardAutoSyncJobService : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        if (!FamilyGuardAutoSync.isEnabled(this)) return false
        val credentials = FamilyGuardRemote.getCredentials(this) ?: return false
        if (!FamilyGuardAutoSync.hasUsageAccess(this)) return false

        Thread {
            var retry = false
            try {
                val report = FamilyGuardRemote.buildReport(this)
                FamilyGuardRemote.uploadReport(credentials, report)
                FamilyGuardAutoSync.recordSuccessfulSync(this)
            } catch (_: Exception) {
                retry = true
            } finally {
                jobFinished(params, retry)
            }
        }.start()
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true
}
