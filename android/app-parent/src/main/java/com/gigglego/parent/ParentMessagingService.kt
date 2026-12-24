package com.gigglego.parent

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.notifications.NotificationChannels
import com.gigglego.core.notifications.QuietHoursChecker
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class ParentMessagingService : FirebaseMessagingService() {

    private val repo by lazy { GiggleGoRepository(BuildConfig.GIGGLEGO_DATABASE_ID, "PARENT") }

    override fun onNewToken(token: String) {
        CoroutineScope(Dispatchers.IO).launch {
            repo.registerCurrentFcmToken(token)
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Strictly ignore messages not targeted at PARENT role
        val role = message.data["recipientRole"]
        if (role != null && role != "PARENT") return

        val prefs = getSharedPreferences("parent_notif_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("pushEnabled", true)) return

        val kind = message.data["kind"] ?: "GENERAL"
        val isUrgentSecurity = kind == "SECURITY"
        if (!isUrgentSecurity && QuietHoursChecker.isWithinQuietHours(
                enabled = prefs.getBoolean("quietHoursEnabled", true),
                startHm = prefs.getString("quietStart", "21:00") ?: "21:00",
                endHm = prefs.getString("quietEnd", "07:00") ?: "07:00",
            )
        ) {
            return
        }

        // Duplicate event prevention using server eventKey
        val eventKey = message.data["eventKey"] ?: message.messageId ?: return
        val seenPrefs = getSharedPreferences("parent_seen_events", Context.MODE_PRIVATE)
        if (seenPrefs.getBoolean(eventKey, false)) return
        seenPrefs.edit().putBoolean(eventKey, true).apply()

        NotificationChannels.ensureParentChannels(this)
        val channelId = message.data["channelId"] ?: NotificationChannels.PARENT_APPROVALS
        val title = message.data["title"] ?: message.notification?.title ?: "GiggleGo Parent"
        val body = message.data["body"] ?: message.notification?.body ?: "An update is ready for your review."
        // Strict lock-screen redaction: never display proof photo URLs or private notes on lock screen
        val publicText = message.data["lockScreenSummary"] ?: "New update waiting in GiggleGo Parent."
        val deepLink = message.data["deepLink"] ?: "gigglego://parent/overview"

        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink), this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            eventKey.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val publicVersion = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_parent)
            .setContentTitle("GiggleGo Parent")
            .setContentText(publicText)
            .build()

        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_parent)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion)
            .setPriority(if (isUrgentSecurity) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent)
            .build()

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(eventKey.hashCode(), notification)
    }
}
