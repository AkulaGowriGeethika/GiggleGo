package com.gigglego.kids.screentime

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.animation.OvershootInterpolator
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.gigglego.core.model.AgeGroup
import com.gigglego.core.notifications.NotificationChannels
import com.gigglego.core.screentime.AgeAdaptiveBreakCopy
import com.gigglego.kids.MainActivity
import java.util.Locale

/**
 * Displays a clearly branded, age-adaptive GiggleGo screen-break overlay above recreational apps
 * ONLY when the user has explicitly granted SYSTEM_ALERT_WINDOW.
 * Gracefully falls back to a notification reminder if overlay permission is denied or unavailable.
 */
object BreakOverlayManager {
    private var currentOverlay: View? = null
    private var tts: TextToSpeech? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    fun showInterruption(
        context: Context,
        ageGroup: AgeGroup,
        decision: InterruptionDecision,
        breakIntervalMins: Int,
        overlayAllowedByPolicy: Boolean,
        onAction: (String) -> Unit,
    ): String {
        val copy = AgeAdaptiveBreakCopy.forAgeGroup(
            ageGroup = ageGroup,
            appLabel = decision.appLabel,
            minutesUsed = decision.minutesUsed,
            breakIntervalMins = breakIntervalMins,
            reason = decision.reason,
        )

        if (!overlayAllowedByPolicy || !UsageMonitorEngine.hasOverlayPermission(context)) {
            showNotificationFallback(context, copy.headline, copy.message)
            return "NOTIFICATION_FALLBACK"
        }

        mainHandler.post {
            dismiss(context)
            val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                },
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.TRANSLUCENT,
            )

            val palette = when (ageGroup) {
                AgeGroup.LITTLE_EXPLORERS -> Triple("#FEF3C7", "#0F766E", "#1F2937")
                AgeGroup.ADVENTURE_SEEKERS -> Triple("#CCFBF1", "#0D9488", "#0F172A")
                AgeGroup.CHALLENGE_MASTERS -> Triple("#0F172A", "#14B8A6", "#F8FAFC")
            }

            val root = LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(64, 96, 64, 96)
                setBackgroundColor(Color.parseColor(palette.first))
                alpha = 0f
                scaleX = 0.94f
                scaleY = 0.94f
            }

            val badge = TextView(context).apply {
                text = when (ageGroup) {
                    AgeGroup.LITTLE_EXPLORERS -> "GiggleGo Buddy"
                    AgeGroup.ADVENTURE_SEEKERS -> "GiggleGo Quest Break"
                    AgeGroup.CHALLENGE_MASTERS -> "GiggleGo Focus"
                }
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor(palette.second))
                gravity = Gravity.CENTER
            }

            val mascot = TextView(context).apply {
                text = when (ageGroup) {
                    AgeGroup.LITTLE_EXPLORERS -> "🌟"
                    AgeGroup.ADVENTURE_SEEKERS -> "🧭"
                    AgeGroup.CHALLENGE_MASTERS -> "⏱"
                }
                textSize = if (ageGroup == AgeGroup.LITTLE_EXPLORERS) 64f else 48f
                gravity = Gravity.CENTER
                setPadding(0, 20, 0, 20)
            }

            val title = TextView(context).apply {
                text = copy.headline
                textSize = 28f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor(palette.third))
                gravity = Gravity.CENTER
            }

            val body = TextView(context).apply {
                text = copy.message
                textSize = 16f
                setTextColor(Color.parseColor(palette.third))
                gravity = Gravity.CENTER
                setPadding(0, 20, 0, 48)
            }

            val appCaption = TextView(context).apply {
                text = "${decision.appLabel} · ${decision.minutesUsed} min used today"
                textSize = 12f
                setTextColor(Color.parseColor(palette.second))
                gravity = Gravity.CENTER
                setPadding(0, 0, 0, 32)
            }

            fun makeButton(label: String, filled: Boolean, onClick: () -> Unit): Button =
                Button(context).apply {
                    text = label
                    isAllCaps = false
                    textSize = 15f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(if (filled) Color.WHITE else Color.parseColor(palette.third))
                    background = GradientDrawable().apply {
                        cornerRadius = 32f
                        if (filled) {
                            setColor(Color.parseColor(palette.second))
                        } else {
                            setColor(Color.TRANSPARENT)
                            setStroke(3, Color.parseColor(palette.second))
                        }
                    }
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply {
                        setMargins(0, 12, 0, 12)
                    }
                    setPadding(32, 28, 32, 28)
                    setOnClickListener {
                        dismiss(context)
                        onClick()
                    }
                }

            root.addView(badge)
            root.addView(mascot)
            root.addView(title)
            root.addView(body)
            root.addView(appCaption)

            root.addView(
                makeButton(copy.primaryCta, true) {
                    onAction("START_MISSION")
                    openKidsMissions(context)
                },
            )
            root.addView(
                makeButton(copy.secondaryCta, false) {
                    onAction("TAKE_BREAK")
                    goHome(context)
                },
            )
            root.addView(
                makeButton(copy.outdoorCta, false) {
                    onAction("PLAY_OUTSIDE")
                    goHome(context)
                },
            )
            root.addView(
                makeButton(copy.parentCta, false) {
                    onAction("ASK_PARENT")
                    goHome(context)
                },
            )

            runCatching {
                wm.addView(root, params)
                currentOverlay = root
                root.animate()
                    .alpha(1f)
                    .scaleX(1f)
                    .scaleY(1f)
                    .setDuration(260)
                    .setInterpolator(OvershootInterpolator(1.05f))
                    .start()
            }.onFailure {
                showNotificationFallback(context, copy.headline, copy.message)
            }

            // Friendly voice guidance for Little Explorers (ages 4–6)
            if (ageGroup == AgeGroup.LITTLE_EXPLORERS && copy.voiceScript.isNotBlank()) {
                speakGuidance(context, copy.voiceScript)
            }
        }
        return "OVERLAY"
    }

    fun dismiss(context: Context) {
        val view = currentOverlay ?: return
        runCatching {
            val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
            wm.removeView(view)
        }
        currentOverlay = null
        runCatching { tts?.stop() }
    }

    private fun openKidsMissions(context: Context) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("gigglego://kids/missions?source=overlay")).apply {
            setClass(context, MainActivity::class.java)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        context.startActivity(intent)
    }

    private fun goHome(context: Context) {
        val home = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(home) }
    }

    private fun showNotificationFallback(context: Context, title: String, message: String) {
        NotificationChannels.ensureKidsChannels(context)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("gigglego://kids/missions?source=fallback")).apply {
            setClass(context, MainActivity::class.java)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        val pi = PendingIntent.getActivity(
            context,
            9012,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notif = NotificationCompat.Builder(context, NotificationChannels.KIDS_MISSIONS)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(9012, notif)
    }

    private fun speakGuidance(context: Context, script: String) {
        runCatching {
            tts = TextToSpeech(context.applicationContext) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    tts?.language = Locale.getDefault()
                    tts?.setSpeechRate(0.95f)
                    tts?.speak(script, TextToSpeech.QUEUE_FLUSH, null, "gigglego_break_tts")
                }
            }
        }
    }
}
