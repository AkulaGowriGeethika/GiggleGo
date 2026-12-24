package com.gigglego.kids.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.gigglego.core.model.RestrictionPolicy
import com.gigglego.core.screentime.ScreenTimeCatalog
import java.time.LocalTime
import java.util.Calendar

data class InterruptionDecision(
    val packageName: String,
    val appLabel: String,
    val reason: String, // DAILY_LIMIT | CONTINUOUS_LIMIT | OUTSIDE_PERMITTED_HOURS | BEDTIME | STUDY_TIME | MANUAL_PAUSE
    val minutesUsed: Int,
    val cooldownUntilMs: Long,
)

/**
 * Privacy-respecting screen-time usage evaluator.
 * Reads ONLY foreground app package name and usage duration via UsageStatsManager.
 * ZERO accessibility monitoring, ZERO screenshots, ZERO video/Reels/chat inspection.
 */
object UsageMonitorEngine {
    private const val PREFS_NAME = "gigglego_screentime_state"
    private const val KEY_COOLDOWN_PREFIX = "cooldown_"
    private const val KEY_ACTIVE_PKG = "active_pkg"
    private const val KEY_SESSION_START_MS = "session_start_ms"

    fun hasUsageAccess(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName,
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName,
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun hasOverlayPermission(context: Context): Boolean =
        Settings.canDrawOverlays(context)

    fun detectCurrentForegroundPackage(context: Context): String? {
        if (!hasUsageAccess(context)) return null
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
        val end = System.currentTimeMillis()
        val start = end - 2 * 60 * 1000L // Last 2 minutes only
        val events = usm.queryEvents(start, end)
        val event = UsageEvents.Event()
        var latestPkg: String? = null
        var latestTime = 0L
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val isForegroundEvent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
            } else {
                @Suppress("DEPRECATION")
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            }
            if (isForegroundEvent && event.timeStamp >= latestTime) {
                latestTime = event.timeStamp
                latestPkg = event.packageName
            }
        }
        return latestPkg
    }

    fun getTodayMonitoredMinutes(context: Context, monitoredPackages: Set<String>): Int {
        if (!hasUsageAccess(context) || monitoredPackages.isEmpty()) return 0
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return 0
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, cal.timeInMillis, System.currentTimeMillis())
        val totalMs = stats
            .filter { monitoredPackages.contains(it.packageName) }
            .sumOf { it.totalTimeInForeground }
        return (totalMs / 60_000L).toInt().coerceIn(0, 1440)
    }

    fun evaluateInterruption(
        context: Context,
        policy: RestrictionPolicy,
        foregroundPkg: String,
        nowMs: Long = System.currentTimeMillis(),
    ): InterruptionDecision? {
        // Always exempt emergency dialer, accessibility tools, launchers, and GiggleGo apps
        if (ScreenTimeCatalog.isSystemOrEmergencyExempt(context, foregroundPkg)) return null

        val monitoredSet = policy.monitoredPackages.toSet()
        if (monitoredSet.isEmpty() || !monitoredSet.contains(foregroundPkg)) {
            clearContinuousSession(context)
            return null
        }

        // Respect active cooldown window so we never spam repeated overlays
        if (isInCooldown(context, foregroundPkg, nowMs)) return null

        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val trackedPkg = prefs.getString(KEY_ACTIVE_PKG, null)
        val sessionStartMs = if (trackedPkg == foregroundPkg) {
            prefs.getLong(KEY_SESSION_START_MS, nowMs)
        } else {
            prefs.edit()
                .putString(KEY_ACTIVE_PKG, foregroundPkg)
                .putLong(KEY_SESSION_START_MS, nowMs)
                .apply()
            nowMs
        }

        val continuousMins = ((nowMs - sessionStartMs) / 60_000L).toInt().coerceAtLeast(0)
        val dailyMins = getTodayMonitoredMinutes(context, monitoredSet)
        val label = ScreenTimeCatalog.labelFor(foregroundPkg)
        val cooldownMs = policy.cooldownMins.coerceIn(5, 120) * 60_000L
        val cooldownUntil = nowMs + cooldownMs
        val nowTime = LocalTime.now()

        val reason = when {
            policy.paused -> "MANUAL_PAUSE"
            isInsideTimeWindow(nowTime, policy.bedtimeStart, policy.bedtimeEnd) -> "BEDTIME"
            !isInsideTimeWindow(nowTime, policy.permittedStart, policy.permittedEnd) -> "OUTSIDE_PERMITTED_HOURS"
            policy.studyScheduleEnabled && isInsideTimeWindow(nowTime, policy.studyStart, policy.studyEnd) -> "STUDY_TIME"
            dailyMins >= policy.dailyScreenLimitMins -> "DAILY_LIMIT"
            continuousMins >= policy.continuousUsageLimitMins -> "CONTINUOUS_LIMIT"
            else -> null
        } ?: return null

        return InterruptionDecision(
            packageName = foregroundPkg,
            appLabel = label,
            reason = reason,
            minutesUsed = dailyMins.coerceAtLeast(continuousMins),
            cooldownUntilMs = cooldownUntil,
        )
    }

    fun startCooldown(context: Context, packageName: String, cooldownUntilMs: Long) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong("$KEY_COOLDOWN_PREFIX$packageName", cooldownUntilMs)
            .remove(KEY_SESSION_START_MS)
            .apply()
    }

    private fun isInCooldown(context: Context, packageName: String, nowMs: Long): Boolean {
        val until = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getLong("$KEY_COOLDOWN_PREFIX$packageName", 0L)
        return nowMs < until
    }

    private fun clearContinuousSession(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_ACTIVE_PKG)
            .remove(KEY_SESSION_START_MS)
            .apply()
    }

    private fun isInsideTimeWindow(now: LocalTime, startStr: String, endStr: String): Boolean {
        val start = runCatching { LocalTime.parse(startStr) }.getOrNull() ?: return false
        val end = runCatching { LocalTime.parse(endStr) }.getOrNull() ?: return false
        return if (start <= end) {
            !now.isBefore(start) && !now.isAfter(end)
        } else {
            // Wraps across midnight (e.g. bedtime 21:00 to 07:00)
            !now.isBefore(start) || !now.isAfter(end)
        }
    }
}
