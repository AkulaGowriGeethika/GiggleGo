package com.gigglego.core.notifications

import com.gigglego.core.model.AgeGroup

data class AdaptiveNotificationCopy(
    val title: String,
    val body: String,
    val lockScreenSummary: String,
    val channelId: String,
    val deepLink: String,
)

/**
 * Generates positive, non-manipulative, age-adaptive notification messages matching
 * the TypeScript helper in /src/lib/notifications.ts.
 */
object AgeAdaptiveCopy {

    fun childMissionApproved(ageGroup: AgeGroup, missionTitle: String, coins: Long): AdaptiveNotificationCopy =
        when (ageGroup) {
            AgeGroup.LITTLE_EXPLORERS -> AdaptiveNotificationCopy(
                title = "Yay! Shiny GiggleCoins!",
                body = "Your adventure \"$missionTitle\" got a gold star and +$coins coins!",
                lockScreenSummary = "You earned GiggleCoins!",
                channelId = NotificationChannels.KIDS_REWARDS,
                deepLink = "gigglego://kids/rewards",
            )
            AgeGroup.CHALLENGE_MASTERS -> AdaptiveNotificationCopy(
                title = "Approved · +$coins GiggleCoins",
                body = "\"$missionTitle\" verified. Balance updated.",
                lockScreenSummary = "Challenge approved (+$coins coins)",
                channelId = NotificationChannels.KIDS_REWARDS,
                deepLink = "gigglego://kids/rewards",
            )
            AgeGroup.ADVENTURE_SEEKERS -> AdaptiveNotificationCopy(
                title = "Mission Complete! +$coins coins",
                body = "Awesome job on \"$missionTitle\" — your coins are ready in your wallet!",
                lockScreenSummary = "Mission approved · +$coins coins",
                channelId = NotificationChannels.KIDS_REWARDS,
                deepLink = "gigglego://kids/rewards",
            )
        }

    fun childMissionRejected(ageGroup: AgeGroup, missionTitle: String, feedback: String): AdaptiveNotificationCopy {
        val note = feedback.ifBlank { "Ask your parent for a quick tip." }
        return when (ageGroup) {
            AgeGroup.LITTLE_EXPLORERS -> AdaptiveNotificationCopy(
                title = "Almost there, explorer!",
                body = "Let's try \"$missionTitle\" together again. $note",
                lockScreenSummary = "Try your adventure again",
                channelId = NotificationChannels.KIDS_MISSIONS,
                deepLink = "gigglego://kids/missions",
            )
            AgeGroup.CHALLENGE_MASTERS -> AdaptiveNotificationCopy(
                title = "Revision requested",
                body = "\"$missionTitle\" needs another pass. Note: $note",
                lockScreenSummary = "A challenge needs a quick update",
                channelId = NotificationChannels.KIDS_MISSIONS,
                deepLink = "gigglego://kids/missions",
            )
            AgeGroup.ADVENTURE_SEEKERS -> AdaptiveNotificationCopy(
                title = "One more try on this mission",
                body = "\"$missionTitle\" isn't quite done yet. $note",
                lockScreenSummary = "Check feedback on your mission",
                channelId = NotificationChannels.KIDS_MISSIONS,
                deepLink = "gigglego://kids/missions",
            )
        }
    }

    fun parentTaskSubmitted(childName: String, missionTitle: String): AdaptiveNotificationCopy =
        AdaptiveNotificationCopy(
            title = "$childName submitted a mission",
            body = "\"$missionTitle\" is ready for review.",
            // Never leak proof photos or private descriptions to the lock screen
            lockScreenSummary = "A task submission is ready for your review.",
            channelId = NotificationChannels.PARENT_APPROVALS,
            deepLink = "gigglego://parent/approvals",
        )
}
