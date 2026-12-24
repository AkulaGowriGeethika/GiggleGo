package com.gigglego.kids.screentime

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import com.gigglego.core.screentime.ScreenTimeCatalog

/**
 * Wrapper around official Android DevicePolicyManager APIs for enrolled Device Owner devices.
 * Honestly checks isDeviceOwnerApp() and never fakes enforcement on unmanaged installs.
 */
object DeviceOwnerController {
    private fun adminComponent(context: Context): ComponentName =
        ComponentName(context, GiggleGoDeviceAdminReceiver::class.java)

    fun isDeviceOwner(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        return runCatching { dpm.isDeviceOwnerApp(context.packageName) }.getOrDefault(false)
    }

    /**
     * Suspends selected recreational packages when enrolled as Device Owner.
     * Emergency dialers, launchers, accessibility services, and GiggleGo itself are ALWAYS exempted.
     */
    fun applySuspensionState(
        context: Context,
        targetPackages: List<String>,
        suspend: Boolean,
    ): List<String> {
        if (!isDeviceOwner(context)) return emptyList()
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return emptyList()
        val safePackages = targetPackages
            .map { it.trim() }
            .filter { it.isNotBlank() && !ScreenTimeCatalog.isSystemOrEmergencyExempt(context, it) }
            .distinct()
            .toTypedArray()

        if (safePackages.isEmpty()) return emptyList()
        return runCatching {
            val failed = dpm.setPackagesSuspended(adminComponent(context), safePackages, suspend)
            val failedSet = failed.toSet()
            safePackages.filterNot { failedSet.contains(it) }
        }.getOrDefault(emptyList())
    }
}
