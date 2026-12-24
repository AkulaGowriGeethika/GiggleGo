package com.gigglego.core.screentime

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.gigglego.core.model.AgeGroup
import com.gigglego.core.model.RecreationalAppPreset

/**
 * Curated recreational apps parents can monitor/interrupt, plus strict safety
 * exemptions ensuring emergency dialers, accessibility services, launchers,
 * and essential OS screens are NEVER interrupted or suspended.
 */
object ScreenTimeCatalog {
    val RECREATIONAL_PRESETS: List<RecreationalAppPreset> = listOf(
        RecreationalAppPreset("com.instagram.android", "Instagram", "Social"),
        RecreationalAppPreset("com.google.android.youtube", "YouTube", "Video"),
        RecreationalAppPreset("com.zhiliaoapp.musically", "TikTok", "Short video"),
        RecreationalAppPreset("com.snapchat.android", "Snapchat", "Social"),
        RecreationalAppPreset("com.roblox.client", "Roblox", "Games"),
        RecreationalAppPreset("com.mojang.minecraftpe", "Minecraft", "Games"),
        RecreationalAppPreset("com.dts.freefireth", "Free Fire", "Games"),
        RecreationalAppPreset("com.kiloo.subwaysurf", "Subway Surfers", "Games"),
        RecreationalAppPreset("com.supercell.brawlstars", "Brawl Stars", "Games"),
        RecreationalAppPreset("com.google.android.apps.youtube.kids", "YouTube Kids", "Video"),
    )

    fun labelFor(packageName: String): String =
        RECREATIONAL_PRESETS.firstOrNull { it.packageName == packageName }?.label
            ?: packageName.substringAfterLast('.').replaceFirstChar { it.uppercase() }

    private val ALWAYS_EXEMPT_PREFIXES = listOf(
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.emergency",
        "com.android.incallui",
        "com.android.server.telecom",
        "com.android.phone",
        "com.android.settings",
        "com.android.systemui",
        "com.google.android.apps.accessibility",
        "com.google.android.marvin.talkback",
        "com.samsung.android.dialer",
        "com.samsung.android.incallui",
        "com.gigglego.kids",
        "com.gigglego.parent",
    )

    fun isSystemOrEmergencyExempt(context: Context, packageName: String): Boolean {
        val lower = packageName.lowercase()
        if (ALWAYS_EXEMPT_PREFIXES.any { lower == it || lower.startsWith("$it.") }) return true
        // Exempt default home launcher so the child can always exit to Home
        val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val homePkg = context.packageManager.resolveActivity(homeIntent, 0)?.activityInfo?.packageName
        if (homePkg != null && homePkg.equals(packageName, ignoreCase = true)) return true
        // Exempt default dialer
        val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:"))
        val dialPkg = context.packageManager.resolveActivity(dialIntent, 0)?.activityInfo?.packageName
        if (dialPkg != null && dialPkg.equals(packageName, ignoreCase = true)) return true
        return false
    }
}

data class AgeAdaptiveBreakMessage(
    val headline: String,
    val message: String,
    val voiceScript: String,
    val primaryCta: String,
    val secondaryCta: String,
    val outdoorCta: String,
    val parentCta: String,
)

object AgeAdaptiveBreakCopy {
    fun forAgeGroup(
        ageGroup: AgeGroup,
        appLabel: String,
        minutesUsed: Int,
        breakIntervalMins: Int,
        reason: String,
    ): AgeAdaptiveBreakMessage = when (ageGroup) {
        AgeGroup.LITTLE_EXPLORERS -> AgeAdaptiveBreakMessage(
            headline = "Time to play!",
            message = "Hello, little explorer! Let's go discover something outside!",
            voiceScript = "Hello, little explorer! Let's pause $appLabel and go discover something fun outside!",
            primaryCta = "Start a Mission",
            secondaryCta = "Take a $breakIntervalMins min Break",
            outdoorCta = "Go Play Outside",
            parentCta = "Ask a Parent",
        )
        AgeGroup.ADVENTURE_SEEKERS -> AgeAdaptiveBreakMessage(
            headline = "Adventure alert!",
            message = if (reason == "DAILY_LIMIT") {
                "You reached today's ${minutesUsed}m screen quest limit. Ready for a real-world mission to earn GiggleCoins?"
            } else {
                "Adventure alert! You've been scrolling for a while. Can you complete a ${breakIntervalMins}-minute real-world challenge?"
            },
            voiceScript = "Adventure alert! Can you complete a $breakIntervalMins minute real-world challenge?",
            primaryCta = "Start an Offline Mission",
            secondaryCta = "Take a Break",
            outdoorCta = "Go Play Outside",
            parentCta = "Ask a Parent",
        )
        AgeGroup.CHALLENGE_MASTERS -> AgeAdaptiveBreakMessage(
            headline = "Screen break due",
            message = "You've logged ${minutesUsed}m today. Take ${breakIntervalMins} minutes to reset and work on something offline.",
            voiceScript = "",
            primaryCta = "Start an Offline Mission",
            secondaryCta = "Take a Break",
            outdoorCta = "Step Outside",
            parentCta = "Message Parent",
        )
    }
}
