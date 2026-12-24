package com.gigglego.kids

import android.app.Notification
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

class KidsMessagingService : FirebaseMessagingService() {

    private val repo by lazy { GiggleGoRepository(BuildConfig.GIGGLEGO_DATABASE_ID, "CHILD") }

    override fun onNewToken(token: String) {
        CoroutineScope(Dispatchers.IO).launch {
            repo.registerCurrentFcmToken(token)
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Strictly ignore messages not targeted at CHILD role
        val role = message.data["recipientRole"]
        if (role != null && role != "CHILD") return

        val prefs = getSharedPreferences("kids_notif_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("pushEnabled", true)) return
        if (QuietHoursChecker.isWithinQuietHours(
                enabled = prefs.getBoolean("quietHoursEnabled", true),
                startHm = prefs.getString("quietStart", "21:00") ?: "21:00",
                endHm = prefs.getString("quietEnd", "07:00") ?: "07:00",
            )
        ) {
            return
        }

        // Duplicate event prevention using server eventKey
        val eventKey = message.data["eventKey"] ?: message.messageId ?: return
        val seenPrefs = getSharedPreferences("kids_seen_events", Context.MODE_PRIVATE)
        if (seenPrefs.getBoolean(eventKey, false)) return
        seenPrefs.edit().putBoolean(eventKey, true).apply()

        NotificationChannels.ensureKidsChannels(this)
        val channelId = message.data["channelId"] ?: NotificationChannels.KIDS_MISSIONS
        val title = message.data["title"] ?: message.notification?.title ?: "GiggleGo Kids"
        val body = message.data["body"] ?: message.notification?.body ?: "Check your latest adventure!"
        val publicText = message.data["lockScreenSummary"] ?: "New GiggleGo Kids update"
        val deepLink = message.data["deepLink"] ?: "gigglego://kids/home"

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
            .setSmallIcon(R.drawable.ic_launcher_kids)
            .setContentTitle("GiggleGo Kids")
            .setContentText(publicText)
            .build()

        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_kids)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent)
            .build()

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(eventKey.hashCode(), notification)
    }
}
