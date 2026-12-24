package com.gigglego.core.model

import com.google.firebase.Timestamp

enum class AgeGroup(val label: String) {
    LITTLE_EXPLORERS("Little Explorers (4–6)"),
    ADVENTURE_SEEKERS("Adventure Seekers (7–10)"),
    CHALLENGE_MASTERS("Challenge Masters (11–14)");

    companion object {
        fun fromAge(age: Int): AgeGroup = when {
            age <= 6 -> LITTLE_EXPLORERS
            age <= 10 -> ADVENTURE_SEEKERS
            else -> CHALLENGE_MASTERS
        }

        fun fromWire(value: String?): AgeGroup =
            entries.firstOrNull { it.name == value } ?: ADVENTURE_SEEKERS
    }
}

data class ChildLink(
    val childUid: String = "",
    val parentId: String = "",
    val childId: String = "",
    val pairingCode: String = "",
)

data class ChildProfile(
    val childId: String = "",
    val parentId: String = "",
    val name: String = "",
    val age: Int = 8,
    val ageGroup: String = AgeGroup.ADVENTURE_SEEKERS.name,
    val avatarKey: String = "fox",
    val coinBalance: Long = 0,
    val pendingCoins: Long = 0,
    val redeemedCoins: Long = 0,
    val streakDays: Int = 0,
    val xpPoints: Long = 0,
    val dailyScreenLimitMins: Int = 90,
    val paused: Boolean = false,
    val pauseReason: String = "",
    val pairedChildUid: String = "",
    val managementMode: String = "UNMANAGED_MONITORING",
    val usageAccessGranted: Boolean = false,
    val overlayPermissionGranted: Boolean = false,
    val deviceOwnerEnrolled: Boolean = false,
    val deviceName: String = "Android Phone",
) {
    val resolvedAgeGroup: AgeGroup get() = AgeGroup.fromWire(ageGroup)
}

data class Mission(
    val missionId: String = "",
    val title: String = "",
    val category: String = "",
    val description: String = "",
    val voicePrompt: String = "",
    val rewardCoins: Long = 20,
    val estimatedMinutes: Int = 20,
    val proofType: String = "PHOTO",
    val difficulty: String = "EASY",
    val ageGroups: List<String> = emptyList(),
    val active: Boolean = true,
)

data class Product(
    val productId: String = "",
    val name: String = "",
    val description: String = "",
    val category: String = "",
    val priceCoins: Long = 100,
    val stockQuantity: Int = 0,
    val reservedQuantity: Int = 0,
    val ageSuitability: List<String> = emptyList(),
    val active: Boolean = true,
)

data class TaskSubmission(
    val submissionId: String = "",
    val parentId: String = "",
    val childId: String = "",
    val childName: String = "",
    val missionId: String = "",
    val missionTitle: String = "",
    val missionCategory: String = "",
    val rewardCoins: Long = 0,
    val proofNote: String = "",
    val hasPhoto: Boolean = false,
    val status: String = "PENDING",
    val parentFeedback: String = "",
    val createdAt: Timestamp? = null,
)

data class AssignedTask(
    val assignmentId: String = "",
    val parentId: String = "",
    val childId: String = "",
    val missionId: String = "custom",
    val title: String = "",
    val category: String = "Personal responsibility",
    val description: String = "",
    val voicePrompt: String = "",
    val rewardCoins: Long = 20,
    val estimatedMinutes: Int = 20,
    val proofType: String = "PARENT_CONFIRM",
    val dueDate: String = "",
    val priority: String = "TODAY",
    val parentNote: String = "",
    val status: String = "ASSIGNED",
    val submissionId: String = "",
    val createdAt: Timestamp? = null,
)

data class GiftOrder(
    val orderId: String = "",
    val parentId: String = "",
    val childId: String = "",
    val childName: String = "",
    val productId: String = "",
    val productName: String = "",
    val priceCoins: Long = 0,
    val status: String = "REQUESTED_BY_CHILD",
    val courierName: String = "",
    val trackingNumber: String = "",
    val parentNote: String = "",
    val createdAt: Timestamp? = null,
)

data class RestrictionPolicy(
    val dailyScreenLimitMins: Int = 90,
    val continuousUsageLimitMins: Int = 25,
    val breakIntervalMins: Int = 15,
    val cooldownMins: Int = 15,
    val permittedStart: String = "07:00",
    val permittedEnd: String = "21:00",
    val bedtimeStart: String = "21:00",
    val bedtimeEnd: String = "07:00",
    val studyScheduleEnabled: Boolean = true,
    val studyStart: String = "16:00",
    val studyEnd: String = "18:00",
    val allowedApps: List<String> = emptyList(),
    val restrictedApps: List<String> = emptyList(),
    val monitoredPackages: List<String> = listOf(
        "com.instagram.android",
        "com.google.android.youtube",
        "com.zhiliaoapp.musically",
    ),
    val overlayInterruptionEnabled: Boolean = true,
    val deviceOwnerSuspendEnabled: Boolean = false,
    val emergencyExceptionActive: Boolean = true,
    val paused: Boolean = false,
    val policyVersion: Long = 1,
)

data class UsageLog(
    val dateKey: String = "",
    val totalMinutes: Int = 0,
    val educationalMinutes: Int = 0,
    val entertainmentMinutes: Int = 0,
    val offlineMissionMinutes: Int = 0,
    val updatedAt: Timestamp? = null,
)

data class InterruptionEvent(
    val eventId: String = "",
    val parentId: String = "",
    val childId: String = "",
    val packageName: String = "",
    val appLabel: String = "",
    val reason: String = "CONTINUOUS_LIMIT", // DAILY_LIMIT | CONTINUOUS_LIMIT | OUTSIDE_PERMITTED_HOURS | BEDTIME | STUDY_TIME | MANUAL_PAUSE
    val mode: String = "OVERLAY", // OVERLAY | DEVICE_OWNER_SUSPEND | NOTIFICATION_FALLBACK
    val actionTaken: String = "PENDING", // PENDING | START_MISSION | TAKE_BREAK | PLAY_OUTSIDE | ASK_PARENT | DISMISSED | SUSPENDED
    val minutesUsed: Int = 0,
    val cooldownUntilMs: Long = 0L,
    val createdAt: Timestamp? = null,
)

data class RecreationalAppPreset(
    val packageName: String,
    val label: String,
    val category: String,
)

data class NotificationItem(
    val notificationId: String = "",
    val title: String = "",
    val body: String = "",
    val lockScreenSummary: String = "New GiggleGo update",
    val kind: String = "GENERAL",
    val deepLink: String = "",
    val eventKey: String = "",
    val read: Boolean = false,
    val createdAt: Timestamp? = null,
)

data class NotificationPrefs(
    val uid: String = "",
    val pushEnabled: Boolean = true,
    val missionReminders: Boolean = true,
    val approvalsAndCoins: Boolean = true,
    val giftUpdates: Boolean = true,
    val screenTimeAlerts: Boolean = true,
    val billingAndSecurity: Boolean = true,
    val quietHoursEnabled: Boolean = true,
    val quietStart: String = "21:00",
    val quietEnd: String = "07:00",
    val hideSensitiveLockScreen: Boolean = true,
)

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}
