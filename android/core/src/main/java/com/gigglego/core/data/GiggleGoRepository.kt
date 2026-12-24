package com.gigglego.core.data

import com.gigglego.core.model.AssignedTask
import com.gigglego.core.model.ChildLink
import com.gigglego.core.model.ChildProfile
import com.gigglego.core.model.GiftOrder
import com.gigglego.core.model.Mission
import com.gigglego.core.model.NotificationItem
import com.gigglego.core.model.NotificationPrefs
import com.gigglego.core.model.Product
import com.gigglego.core.model.RestrictionPolicy
import com.gigglego.core.model.TaskSubmission
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest
import java.time.LocalDate
import java.util.UUID

/**
 * Shared Firestore + FCM repository used by both GiggleGo Kids and GiggleGo Parent.
 * Uses the exact same database ID and security-rules schema as the web apps.
 */
class GiggleGoRepository(
    databaseId: String,
    private val appRole: String, // "CHILD" or "PARENT"
) {
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(FirebaseApp.getInstance(), databaseId)

    val currentUid: String? get() = auth.currentUser?.uid
    val currentEmail: String? get() = auth.currentUser?.email

    suspend fun signInEmailPassword(email: String, password: String) {
        auth.signInWithEmailAndPassword(email.trim(), password).await()
        ensureUserDocument()
        registerCurrentFcmToken()
    }

    suspend fun registerParentAccount(email: String, password: String, displayName: String) {
        auth.createUserWithEmailAndPassword(email.trim(), password).await()
        ensureUserDocument(displayName)
        registerCurrentFcmToken()
    }

    suspend fun signOutAndDeactivateToken() {
        val uid = currentUid
        if (uid != null) {
            runCatching {
                val token = FirebaseMessaging.getInstance().token.await()
                val tokenId = tokenDocId(token)
                db.document("users/$uid/deviceTokens/$tokenId")
                    .update(mapOf("active" to false, "updatedAt" to FieldValue.serverTimestamp()))
                    .await()
            }
            runCatching { FirebaseMessaging.getInstance().deleteToken().await() }
        }
        auth.signOut()
    }

    suspend fun ensureUserDocument(overrideName: String? = null) {
        val user = auth.currentUser ?: return
        val ref = db.document("users/${user.uid}")
        val snap = ref.get().await()
        if (!snap.exists()) {
            val name = (overrideName ?: user.displayName ?: user.email?.substringBefore("@") ?: "GiggleGo User").take(80)
            ref.set(
                mapOf(
                    "uid" to user.uid,
                    "displayName" to name,
                    "role" to appRole,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            ).await()
        }
    }

    suspend fun registerCurrentFcmToken(explicitToken: String? = null) {
        val uid = currentUid ?: return
        val token = explicitToken ?: runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull() ?: return
        val tokenId = tokenDocId(token)
        val payload = mapOf(
            "tokenId" to tokenId,
            "uid" to uid,
            "token" to token,
            "role" to appRole,
            "platform" to "ANDROID",
            "appId" to if (appRole == "CHILD") "com.gigglego.kids" else "com.gigglego.parent",
            "active" to true,
            "updatedAt" to FieldValue.serverTimestamp(),
        )
        runCatching {
            db.document("users/$uid/deviceTokens/$tokenId").set(payload).await()
        }
    }

    private fun tokenDocId(token: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(token.toByteArray())
        return "tok_" + bytes.take(12).joinToString("") { "%02x".format(it) }
    }

    // --- Pairing & Child Profile ---

    suspend fun getChildLink(childUid: String): ChildLink? {
        val snap = db.document("childLinks/$childUid").get().await()
        return if (snap.exists()) snap.toObject(ChildLink::class.java) else null
    }

    suspend fun claimPairingCodeAtomic(childUid: String, rawCode: String): ChildLink {
        val code = rawCode.trim().uppercase()
        val pairingRef = db.document("pairings/$code")
        val linkRef = db.document("childLinks/$childUid")
        return db.runTransaction { tx ->
            val pSnap = tx.get(pairingRef)
            require(pSnap.exists()) { "Pairing code not found." }
            require(pSnap.getBoolean("used") != true) { "This pairing code was already used." }
            val expiresAt = pSnap.getTimestamp("expiresAt")
            if (expiresAt != null && expiresAt.toDate().time < System.currentTimeMillis()) {
                throw IllegalStateException("This pairing code has expired.")
            }
            val parentId = pSnap.getString("parentId") ?: error("Invalid pairing code.")
            val childId = pSnap.getString("childId") ?: error("Invalid pairing code.")
            val childRef = db.document("families/$parentId/children/$childId")

            tx.update(pairingRef, mapOf("used" to true, "usedByChildUid" to childUid))
            tx.set(
                linkRef,
                mapOf(
                    "childUid" to childUid,
                    "parentId" to parentId,
                    "childId" to childId,
                    "pairingCode" to code,
                    "pairedAt" to FieldValue.serverTimestamp(),
                ),
            )
            tx.update(childRef, mapOf("pairedChildUid" to childUid, "updatedAt" to FieldValue.serverTimestamp()))
            ChildLink(childUid, parentId, childId, code)
        }.await()
    }

    suspend fun getChildProfile(parentId: String, childId: String): ChildProfile? =
        db.document("families/$parentId/children/$childId").get().await().toObject(ChildProfile::class.java)

    suspend fun listChildren(parentId: String): List<ChildProfile> =
        db.collection("families/$parentId/children").limit(20).get().await()
            .documents.mapNotNull { it.toObject(ChildProfile::class.java) }

    suspend fun createPairingCode(parentId: String, childId: String, childName: String): String {
        val alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        val code = (1..6).map { alphabet.random() }.joinToString("")
        val expiresAt = Timestamp(java.util.Date(System.currentTimeMillis() + 24 * 60 * 60 * 1000L))
        db.document("pairings/$code").set(
            mapOf(
                "code" to code,
                "parentId" to parentId,
                "childId" to childId,
                "childName" to childName,
                "used" to false,
                "usedByChildUid" to "",
                "expiresAt" to expiresAt,
                "createdAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
        return code
    }

    // --- Missions, Catalog, Submissions & Orders ---

    suspend fun listActiveMissions(): List<Mission> =
        db.collection("missions").limit(100).get().await()
            .documents.mapNotNull { it.toObject(Mission::class.java) }.filter { it.active }

    suspend fun listActiveProducts(): List<Product> =
        db.collection("products").limit(100).get().await()
            .documents.mapNotNull { it.toObject(Product::class.java) }.filter { it.active }

    suspend fun submitMissionProof(
        link: ChildLink,
        childName: String,
        mission: Mission,
        proofNote: String,
        assignmentId: String? = null,
    ) {
        val dateKey = LocalDate.now().toString()
        val safeAsg = assignmentId?.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val subId = if (!safeAsg.isNullOrBlank()) {
            "sub_asg_${safeAsg}_$dateKey".replace(Regex("[^a-zA-Z0-9_-]"), "")
        } else {
            "sub_${link.childId}_${mission.missionId}_$dateKey".replace(Regex("[^a-zA-Z0-9_-]"), "")
        }
        val subRef = db.document("families/${link.parentId}/children/${link.childId}/submissions/$subId")
        val notifId = "ntf_${UUID.randomUUID().toString().take(12)}"
        val notifRef = db.document("families/${link.parentId}/notifications/$notifId")

        val batch = db.batch()
        batch.set(
            subRef,
            mapOf(
                "submissionId" to subId,
                "parentId" to link.parentId,
                "childId" to link.childId,
                "childName" to childName.take(60),
                "childUid" to link.childUid,
                "missionId" to mission.missionId,
                "missionTitle" to mission.title.take(100),
                "missionCategory" to mission.category,
                "rewardCoins" to mission.rewardCoins,
                "proofType" to mission.proofType,
                "proofNote" to proofNote.trim().take(500),
                "hasPhoto" to false,
                "status" to "PENDING",
                "parentFeedback" to "",
                "reviewedBy" to "",
                "idempotencyKey" to if (!safeAsg.isNullOrBlank()) "asg_${safeAsg}_$dateKey" else "${link.childId}_${mission.missionId}_$dateKey",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            ),
        )
        if (!safeAsg.isNullOrBlank()) {
            val asgRef = db.document("families/${link.parentId}/children/${link.childId}/assignedTasks/$safeAsg")
            batch.update(
                asgRef,
                mapOf(
                    "status" to "SUBMITTED",
                    "submissionId" to subId,
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
        }
        batch.set(
            notifRef,
            mapOf(
                "notificationId" to notifId,
                "parentId" to link.parentId,
                "title" to "$childName submitted a mission",
                "body" to "\"${mission.title}\" is waiting for your approval (+${mission.rewardCoins} coins).",
                "lockScreenSummary" to "A task submission is ready for your review.",
                "deepLink" to "gigglego://parent/approvals",
                "eventKey" to "sub_$subId",
                "kind" to "SUBMISSION",
                "read" to false,
                "createdAt" to FieldValue.serverTimestamp(),
            ),
        )
        batch.commit().await()
    }

    suspend fun listAssignedTasks(parentId: String, childId: String): List<AssignedTask> =
        db.collection("families/$parentId/children/$childId/assignedTasks")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(40)
            .get().await()
            .documents.mapNotNull { it.toObject(AssignedTask::class.java) }

    suspend fun assignTaskToChild(
        parentId: String,
        child: ChildProfile,
        title: String,
        category: String,
        description: String,
        rewardCoins: Long,
        dueDate: String = LocalDate.now().toString(),
        priority: String = "TODAY",
        parentNote: String = "",
        missionId: String = "custom",
    ) {
        val asgId = "asg_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        val safeCoins = rewardCoins.coerceIn(5, 500)
        db.document("families/$parentId/children/${child.childId}/assignedTasks/$asgId").set(
            mapOf(
                "assignmentId" to asgId,
                "parentId" to parentId,
                "childId" to child.childId,
                "missionId" to missionId,
                "title" to title.trim().take(100),
                "category" to category,
                "description" to description.trim().take(400),
                "voicePrompt" to description.trim().take(240),
                "rewardCoins" to safeCoins,
                "estimatedMinutes" to 20,
                "proofType" to "PARENT_CONFIRM",
                "dueDate" to dueDate.take(10),
                "priority" to priority,
                "parentNote" to parentNote.trim().take(240),
                "status" to "ASSIGNED",
                "submissionId" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
    }

    suspend fun listSubmissions(parentId: String, childId: String): List<TaskSubmission> =
        db.collection("families/$parentId/children/$childId/submissions")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(40)
            .get().await()
            .documents.mapNotNull { it.toObject(TaskSubmission::class.java) }

    suspend fun reviewSubmissionAtomic(
        parentId: String,
        childId: String,
        submissionId: String,
        approve: Boolean,
        feedback: String,
    ) {
        val subRef = db.document("families/$parentId/children/$childId/submissions/$submissionId")
        val childRef = db.document("families/$parentId/children/$childId")
        val ledgerRef = db.document("families/$parentId/children/$childId/walletLedger/led_sub_$submissionId")
        db.runTransaction { tx ->
            val subSnap = tx.get(subRef)
            val childSnap = tx.get(childRef)
            require(subSnap.exists() && childSnap.exists()) { "Record missing." }
            require(subSnap.getString("status") == "PENDING") { "Already reviewed." }

            val coins = subSnap.getLong("rewardCoins") ?: 0L
            val title = subSnap.getString("missionTitle") ?: "Mission"
            tx.update(
                subRef,
                mapOf(
                    "status" to if (approve) "APPROVED" else "REJECTED",
                    "parentFeedback" to feedback.trim().take(240),
                    "reviewedBy" to parentId,
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
            if (approve) {
                val nextBal = (childSnap.getLong("coinBalance") ?: 0L) + coins
                val nextXp = (childSnap.getLong("xpPoints") ?: 0L) + (coins * 2)
                tx.update(
                    childRef,
                    mapOf(
                        "coinBalance" to nextBal,
                        "xpPoints" to nextXp,
                        "streakDays" to (childSnap.getLong("streakDays") ?: 0L) + 1L,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    ),
                )
                tx.set(
                    ledgerRef,
                    mapOf(
                        "entryId" to "led_sub_$submissionId",
                        "parentId" to parentId,
                        "childId" to childId,
                        "type" to "MISSION_REWARD",
                        "amount" to coins,
                        "balanceAfter" to nextBal,
                        "referenceId" to submissionId,
                        "note" to "Approved: $title".take(200),
                        "createdBy" to parentId,
                        "createdAt" to FieldValue.serverTimestamp(),
                    ),
                )
            }
        }.await()
    }

    suspend fun listOrdersForParent(parentId: String): List<GiftOrder> =
        db.collection("orders").whereEqualTo("parentId", parentId).limit(40).get().await()
            .documents.mapNotNull { it.toObject(GiftOrder::class.java) }

    suspend fun getPolicy(parentId: String, childId: String): RestrictionPolicy? =
        db.document("families/$parentId/children/$childId/policies/current").get().await()
            .toObject(RestrictionPolicy::class.java)

    suspend fun setDevicePaused(parentId: String, childId: String, paused: Boolean) {
        val policyRef = db.document("families/$parentId/children/$childId/policies/current")
        val childRef = db.document("families/$parentId/children/$childId")
        val snap = policyRef.get().await()
        val version = (snap.getLong("policyVersion") ?: 1L) + 1L
        val batch = db.batch()
        batch.update(policyRef, mapOf("paused" to paused, "policyVersion" to version, "updatedAt" to FieldValue.serverTimestamp()))
        batch.update(childRef, mapOf("paused" to paused, "updatedAt" to FieldValue.serverTimestamp()))
        batch.commit().await()
    }

    // --- Notifications & Preferences ---

    suspend fun listChildNotifications(parentId: String, childId: String): List<NotificationItem> =
        db.collection("families/$parentId/children/$childId/notifications")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(35)
            .get().await()
            .documents.mapNotNull { it.toObject(NotificationItem::class.java) }

    suspend fun listParentNotifications(parentId: String): List<NotificationItem> =
        db.collection("families/$parentId/notifications")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(35)
            .get().await()
            .documents.mapNotNull { it.toObject(NotificationItem::class.java) }

    suspend fun markNotificationRead(path: String) {
        db.document(path).update("read", true).await()
    }

    suspend fun getNotificationPrefs(uid: String): NotificationPrefs {
        val snap = db.document("users/$uid/notificationPrefs/current").get().await()
        return snap.toObject(NotificationPrefs::class.java) ?: NotificationPrefs(uid = uid)
    }

    suspend fun saveNotificationPrefs(uid: String, prefs: NotificationPrefs) {
        db.document("users/$uid/notificationPrefs/current").set(
            mapOf(
                "uid" to uid,
                "pushEnabled" to prefs.pushEnabled,
                "missionReminders" to prefs.missionReminders,
                "approvalsAndCoins" to prefs.approvalsAndCoins,
                "giftUpdates" to prefs.giftUpdates,
                "screenTimeAlerts" to prefs.screenTimeAlerts,
                "billingAndSecurity" to prefs.billingAndSecurity,
                "quietHoursEnabled" to prefs.quietHoursEnabled,
                "quietStart" to prefs.quietStart,
                "quietEnd" to prefs.quietEnd,
                "hideSensitiveLockScreen" to prefs.hideSensitiveLockScreen,
                "updatedAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
    }
}
