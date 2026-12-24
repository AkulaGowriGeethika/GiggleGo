package com.gigglego.kids.screentime

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Restarts GiggleGo screen-time monitoring after device reboot ONLY when
 * Android Usage Access remains granted by the parent/user.
 */
class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        if (UsageMonitorEngine.hasUsageAccess(context)) {
            runCatching { ScreenTimeMonitorService.start(context) }
        }
    }
}
