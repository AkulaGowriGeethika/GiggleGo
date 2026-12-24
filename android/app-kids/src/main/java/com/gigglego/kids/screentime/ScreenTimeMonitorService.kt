package com.gigglego.kids.screentime

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.model.AgeGroup
import com.gigglego.core.model.RestrictionPolicy
import com.gigglego.core.notifications.NotificationChannels
import com.gigglego.kids.BuildConfig
import com.gigglego.kids.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Transparent foreground service that monitors recreational app usage duration
 * strictly when parental consent and Android Usage Access have been granted.
 *
 * Battery-conscious: skips checks while screen is off and refreshes remote policy
 * every 5 minutes instead of hammering Firestore.
 */
class ScreenTimeMonitorService : Service() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var monitorJob: Job? = null
    private val repo by lazy { GiggleGoRepository(BuildConfig.GIGGLEGO_DATABASE_ID, "CHILD") }

    private var cachedPolicy: RestrictionPolicy? = null
    private var lastPolicyFetchMs = 0L
    private var lastUsageSyncMs = 0L
    private var cachedChildName = "Explorer"
    private var cachedAgeGroup = AgeGroup.ADVENTURE_SEEKERS

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            BreakOverlayManager.dismiss(this)
            stopSelf()
            return START_NOT_STICKY
        }

        NotificationChannels.ensureKidsChannels(this)
        startForeground(NOTIF_ID, buildStatusNotification())

        if (monitorJob?.isActive != true) {
            monitorJob = serviceScope.launch {
                runMonitorLoop()
            }
        }
        return START_STICKY
    }

    private suspend fun runMonitorLoop() {
        val power = getSystemService(Context.POWER_SERVICE) as PowerManager
        while (serviceScope.isActive) {
            val uid = repo.currentUid
            if (uid == null) {
                delay(POLL_INTERVAL_MS)
                continue
            }

            if (!power.isInteractive) {
                delay(POLL_INTERVAL_MS)
                continue
            }

            val usageGranted = UsageMonitorEngine.hasUsageAccess(this)
            val overlayGranted = UsageMonitorEngine.hasOverlayPermission(this)
            val isDeviceOwner = DeviceOwnerController.isDeviceOwner(this)

            if (!usageGranted) {
                delay(POLL_INTERVAL_MS)
                continue
            }

            val link = runCatching { repo.getChildLink(uid) }.getOrNull()
            if (link == null) {
                delay(POLL_INTERVAL_MS)
                continue
            }

            val nowMs = System.currentTimeMillis()
            if (cachedPolicy == null || nowMs - lastPolicyFetchMs > POLICY_REFRESH_MS) {
                lastPolicyFetchMs = nowMs
                runCatching {
                    val profile = repo.getChildProfile(link.parentId, link.childId)
                    if (profile != null) {
                        cachedChildName = profile.name
                        cachedAgeGroup = profile.resolvedAgeGroup
                    }
                    cachedPolicy = repo.getPolicy(link.parentId, link.childId)
                    repo.reportDevicePermissionState(
                        parentId = link.parentId,
                        childId = link.childId,
                        usageAccessGranted = usageGranted,
                        overlayPermissionGranted = overlayGranted,
                        deviceOwnerEnrolled = isDeviceOwner,
                    )
                }
            }

            val policy = cachedPolicy
            if (policy != null) {
                // Sync daily monitored usage minutes every 10 minutes
                if (nowMs - lastUsageSyncMs > USAGE_SYNC_MS) {
                    lastUsageSyncMs = nowMs
                    val monitoredMins = UsageMonitorEngine.getTodayMonitoredMinutes(
                        this,
                        policy.monitoredPackages.toSet(),
                    )
                    repo.syncDailyUsageLog(link.parentId, link.childId, entertainmentMinutes = monitoredMins)
                }

                // Device Owner suspension when explicitly enabled by parent & enrolled
                if (isDeviceOwner && policy.deviceOwnerSuspendEnabled) {
                    val shouldSuspend = policy.paused ||
                        UsageMonitorEngine.getTodayMonitoredMinutes(this, policy.monitoredPackages.toSet()) >= policy.dailyScreenLimitMins
                    DeviceOwnerController.applySuspensionState(this, policy.monitoredPackages, shouldSuspend)
                }

                // Active foreground interruption check
                val fgPkg = UsageMonitorEngine.detectCurrentForegroundPackage(this)
                if (!fgPkg.isNullOrBlank()) {
                    val decision = UsageMonitorEngine.evaluateInterruption(this, policy, fgPkg, nowMs)
                    if (decision != null) {
                        UsageMonitorEngine.startCooldown(this, decision.packageName, decision.cooldownUntilMs)

                        val modeUsed = if (isDeviceOwner && policy.deviceOwnerSuspendEnabled) {
                            DeviceOwnerController.applySuspensionState(this, listOf(decision.packageName), true)
                            "DEVICE_OWNER_SUSPEND"
                        } else {
                            BreakOverlayManager.showInterruption(
                                context = this,
                                ageGroup = cachedAgeGroup,
                                decision = decision,
                                breakIntervalMins = policy.breakIntervalMins,
                                overlayAllowedByPolicy = policy.overlayInterruptionEnabled,
                            ) { action ->
                                serviceScope.launch {
                                    if (action == "ASK_PARENT") {
                                        repo.sendAskParentBreakRequest(
                                            parentId = link.parentId,
                                            childName = cachedChildName,
                                            appLabel = decision.appLabel,
                                            reason = decision.reason,
                                        )
                                    }
                                    repo.recordInterruptionEvent(
                                        parentId = link.parentId,
                                        childId = link.childId,
                                        packageName = decision.packageName,
                                        appLabel = decision.appLabel,
                                        reason = decision.reason,
                                        mode = if (overlayGranted && policy.overlayInterruptionEnabled) "OVERLAY" else "NOTIFICATION_FALLBACK",
                                        actionTaken = action,
                                        minutesUsed = decision.minutesUsed,
                                        cooldownUntilMs = decision.cooldownUntilMs,
                                    )
                                }
                            }
                        }

                        if (modeUsed == "DEVICE_OWNER_SUSPEND" || modeUsed == "NOTIFICATION_FALLBACK") {
                            repo.recordInterruptionEvent(
                                parentId = link.parentId,
                                childId = link.childId,
                                packageName = decision.packageName,
                                appLabel = decision.appLabel,
                                reason = decision.reason,
                                mode = modeUsed,
                                actionTaken = if (modeUsed == "DEVICE_OWNER_SUSPEND") "SUSPENDED" else "PENDING",
                                minutesUsed = decision.minutesUsed,
                                cooldownUntilMs = decision.cooldownUntilMs,
                            )
                        }
                    }
                }
            }

            delay(POLL_INTERVAL_MS)
        }
    }

    private fun buildStatusNotification() =
        NotificationCompat.Builder(this, NotificationChannels.KIDS_SCREEN_BREAK)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("GiggleGo screen-time balance active")
            .setContentText("Tracks selected app durations only. Never reads messages or videos.")
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(
                PendingIntent.getActivity(
                    this,
                    4101,
                    Intent(this, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            .build()

    override fun onDestroy() {
        BreakOverlayManager.dismiss(this)
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val NOTIF_ID = 4101
        private const val ACTION_STOP = "com.gigglego.kids.ACTION_STOP_MONITOR"
        private const val POLL_INTERVAL_MS = 15_000L
        private const val POLICY_REFRESH_MS = 5 * 60_000L
        private const val USAGE_SYNC_MS = 10 * 60_000L

        fun start(context: Context) {
            val intent = Intent(context, ScreenTimeMonitorService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.startService(
                Intent(context, ScreenTimeMonitorService::class.java).setAction(ACTION_STOP),
            )
        }
    }
}
