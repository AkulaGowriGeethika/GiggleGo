package com.gigglego.core.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannels {
    // Kids app channels
    const val KIDS_MISSIONS = "gigglego_kids_missions"
    const val KIDS_REWARDS = "gigglego_kids_rewards"
    const val KIDS_GIFTS = "gigglego_kids_gifts"
    const val KIDS_SCREEN_BREAK = "gigglego_kids_screenbreak"

    // Parent app channels (all configured with VISIBILITY_PRIVATE for lock-screen privacy)
    const val PARENT_APPROVALS = "gigglego_parent_approvals"
    const val PARENT_SCREEN_TIME = "gigglego_parent_screentime"
    const val PARENT_SECURITY = "gigglego_parent_security"

    fun ensureKidsChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannels(
            listOf(
                NotificationChannel(
                    KIDS_MISSIONS,
                    "Missions & Reminders",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "New offline adventures and gentle feedback"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
                NotificationChannel(
                    KIDS_REWARDS,
                    "GiggleCoins & Achievements",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Mission approvals, coins earned, and badges"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
                NotificationChannel(
                    KIDS_GIFTS,
                    "Gift Shop Updates",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "Gift approvals, dispatch, and delivery status"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
                NotificationChannel(
                    KIDS_SCREEN_BREAK,
                    "Screen Break Monitoring",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = "Transparent status indicator while active screen-time monitoring is enabled"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
            ),
        )
    }

    fun ensureParentChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannels(
            listOf(
                NotificationChannel(
                    PARENT_APPROVALS,
                    "Task & Gift Approvals",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Alerts when a child submits proof or requests a gift"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
                NotificationChannel(
                    PARENT_SCREEN_TIME,
                    "Screen Time & Restrictions",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "Daily limit thresholds and restricted activity alerts"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
                NotificationChannel(
                    PARENT_SECURITY,
                    "Account & Subscription",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Pairing events, billing status, and security alerts"
                    lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                },
            ),
        )
    }
}
