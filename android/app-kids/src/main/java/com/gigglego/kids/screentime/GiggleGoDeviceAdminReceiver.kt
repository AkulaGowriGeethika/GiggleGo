package com.gigglego.kids.screentime

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/**
 * Optional Android Enterprise Device Owner receiver.
 * Requires factory-reset provisioning via QR or ADB:
 * adb shell dpm set-device-owner com.gigglego.kids/.screentime.GiggleGoDeviceAdminReceiver
 */
class GiggleGoDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
    }
}
