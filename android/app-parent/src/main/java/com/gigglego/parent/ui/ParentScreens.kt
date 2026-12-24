package com.gigglego.parent.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.model.ChildProfile
import com.gigglego.core.model.InterruptionEvent
import com.gigglego.core.model.NotificationItem
import com.gigglego.core.model.NotificationPrefs
import com.gigglego.core.model.RestrictionPolicy
import com.gigglego.core.model.TaskSubmission
import com.gigglego.core.screentime.ScreenTimeCatalog
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParentAppRoot(
    repo: GiggleGoRepository,
    initialTab: String,
    onConsumeDeepLink: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var uid by remember { mutableStateOf(repo.currentUid) }
    var emailVerified by remember { mutableStateOf(repo.isEmailVerified) }
    var activeTab by remember { mutableStateOf(initialTab) }
    var children by remember { mutableStateOf<List<ChildProfile>>(emptyList()) }
    var selectedChild by remember { mutableStateOf<ChildProfile?>(null) }
    var policy by remember { mutableStateOf<RestrictionPolicy?>(null) }
    var interruptions by remember { mutableStateOf<List<InterruptionEvent>>(emptyList()) }
    var submissions by remember { mutableStateOf<List<TaskSubmission>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<NotificationItem>>(emptyList()) }
    var prefs by remember { mutableStateOf(NotificationPrefs()) }
    var issuedCode by remember { mutableStateOf<String?>(null) }
    var showEnrollmentGuide by remember { mutableStateOf(false) }

    var assignTarget by remember { mutableStateOf<ChildProfile?>(null) }
    var assignTitle by remember { mutableStateOf("") }
    var assignDesc by remember { mutableStateOf("") }
    var assignCoins by remember { mutableStateOf("25") }
    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }

    if (showEnrollmentGuide) {
        AlertDialog(
            onDismissRequest = { showEnrollmentGuide = false },
            title = { Text("Device Owner enrollment") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "For non-bypassable OS-level app suspension using DevicePolicyManager, provision a factory-reset Android device with no Google account added yet:",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Text(
                        "adb shell dpm set-device-owner com.gigglego.kids/.screentime.GiggleGoDeviceAdminReceiver",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "Without Device Owner enrollment, GiggleGo Kids uses Usage Access + explicit Overlay permission (or notification fallback if overlay is denied). Emergency calls and accessibility services always remain exempted.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            },
            confirmButton = {
                Button(onClick = { showEnrollmentGuide = false }) { Text("Close") }
            },
        )
    }

    assignTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { assignTarget = null },
            title = { Text("Assign task to ${target.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = assignTitle, onValueChange = { assignTitle = it }, label = { Text("Task title") })
                    OutlinedTextField(value = assignDesc, onValueChange = { assignDesc = it }, label = { Text("Instructions") })
                    OutlinedTextField(
                        value = assignCoins,
                        onValueChange = { assignCoins = it.filter(Char::isDigit) },
                        label = { Text("GiggleCoins (5–500)") },
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = assignTitle.trim().length >= 2 && assignDesc.trim().length >= 4,
                    onClick = {
                        scope.launch {
                            runCatching {
                                repo.assignTaskToChild(
                                    parentId = uid!!,
                                    child = target,
                                    title = assignTitle,
                                    category = "Personal responsibility",
                                    description = assignDesc,
                                    rewardCoins = assignCoins.toLongOrNull() ?: 25L,
                                )
                            }.onSuccess {
                                assignTarget = null
                                assignTitle = ""
                                assignDesc = ""
                                statusMsg = "Task allotted to ${target.name}."
                                refresh()
                            }.onFailure { errorMsg = it.message }
                        }
                    },
                ) { Text("Assign") }
            },
            dismissButton = {
                TextButton(onClick = { assignTarget = null }) { Text("Cancel") }
            },
        )
    }

    LaunchedEffect(initialTab) {
        if (initialTab != "overview") {
            activeTab = initialTab
            onConsumeDeepLink()
        }
    }

    fun refresh() {
        val parentUid = repo.currentUid ?: return
        if (!repo.isEmailVerified) return
        scope.launch {
            loading = true
            errorMsg = null
            runCatching {
                val kids = repo.listChildren(parentUid)
                children = kids
                val active = kids.firstOrNull { it.childId == selectedChild?.childId } ?: kids.firstOrNull()
                selectedChild = active
                if (active != null) {
                    submissions = repo.listSubmissions(parentUid, active.childId)
                    policy = repo.getPolicy(parentUid, active.childId) ?: RestrictionPolicy()
                    interruptions = repo.listInterruptionEvents(parentUid, active.childId)
                } else {
                    submissions = emptyList()
                    policy = null
                    interruptions = emptyList()
                }
                notifications = repo.listParentNotifications(parentUid)
                prefs = repo.getNotificationPrefs(parentUid)
                repo.registerCurrentFcmToken()
            }.onFailure { errorMsg = it.message ?: "Unable to sync family workspace." }
            loading = false
        }
    }

    LaunchedEffect(uid, emailVerified) {
        if (uid != null && emailVerified) refresh()
    }

    if (uid == null) {
        ParentAuthScreen(
            repo = repo,
            onAuthenticated = {
                uid = repo.currentUid
                emailVerified = repo.isEmailVerified
            },
        )
        return
    }

    if (!emailVerified) {
        ParentVerificationGate(
            repo = repo,
            onVerified = { emailVerified = true },
            onSignOut = {
                scope.launch {
                    repo.signOutAndDeactivateToken()
                    uid = null
                    emailVerified = false
                }
            },
        )
        return
    }

    val unreadCount = notifications.count { !it.read }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("GiggleGo Parent", fontWeight = FontWeight.Bold) },
                actions = {
                    TextButton(
                        onClick = {
                            scope.launch {
                                repo.signOutAndDeactivateToken()
                                uid = null
                                emailVerified = false
                            }
                        },
                    ) { Text("Sign out") }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = activeTab == "overview",
                    onClick = { activeTab = "overview" },
                    icon = { Icon(Icons.Default.Dashboard, contentDescription = null) },
                    label = { Text("Family") },
                )
                NavigationBarItem(
                    selected = activeTab == "screentime",
                    onClick = { activeTab = "screentime" },
                    icon = { Icon(Icons.Default.Timer, contentDescription = null) },
                    label = { Text("Limits") },
                )
                NavigationBarItem(
                    selected = activeTab == "approvals",
                    onClick = { activeTab = "approvals" },
                    icon = { Icon(Icons.Default.CheckCircle, contentDescription = null) },
                    label = { Text("Approve") },
                )
                NavigationBarItem(
                    selected = activeTab == "notifications",
                    onClick = { activeTab = "notifications" },
                    icon = {
                        BadgedBox(badge = { if (unreadCount > 0) Badge { Text("$unreadCount") } }) {
                            Icon(Icons.Default.Notifications, contentDescription = null)
                        }
                    },
                    label = { Text("Alerts") },
                )
                NavigationBarItem(
                    selected = activeTab == "settings",
                    onClick = { activeTab = "settings" },
                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                    label = { Text("Prefs") },
                )
            }
        },
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding).padding(16.dp)) {
            if (loading) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
            }
            statusMsg?.let { msg ->
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFCCFBF1))) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(msg, modifier = Modifier.weight(1f), color = Color(0xFF0F766E))
                        TextButton(onClick = { statusMsg = null }) { Text("OK") }
                    }
                }
                Spacer(Modifier.height(10.dp))
            }
            errorMsg?.let { err ->
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(err, modifier = Modifier.weight(1f))
                        TextButton(onClick = { refresh() }) { Text("Retry") }
                    }
                }
                Spacer(Modifier.height(10.dp))
            }

            when (activeTab) {
                "overview", "children" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    issuedCode?.let { code ->
                        item {
                            Card {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Text("Single-use pairing code", style = MaterialTheme.typography.labelMedium)
                                    Text(code, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                                    Text("Valid for 24 hours. Enter inside GiggleGo Kids.", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    items(children) { kid ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text("${kid.name} (Age ${kid.age})", fontWeight = FontWeight.Bold)
                                Text("${kid.coinBalance} coins · ${kid.dailyScreenLimitMins}m/day limit", style = MaterialTheme.typography.bodySmall)
                                Text(
                                    "Usage Access: ${if (kid.usageAccessGranted) "Granted" else "Needs setup"} · Overlay: ${if (kid.overlayPermissionGranted) "Active" else "Fallback"} · DO: ${if (kid.deviceOwnerEnrolled) "Yes" else "No"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color(0xFF0F766E),
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                runCatching { repo.createPairingCode(uid!!, kid.childId, kid.name) }
                                                    .onSuccess { issuedCode = it }
                                                    .onFailure { errorMsg = it.message }
                                            }
                                        },
                                    ) { Text("Pairing code") }
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                runCatching { repo.setDevicePaused(uid!!, kid.childId, !kid.paused) }
                                                    .onSuccess { refresh() }
                                                    .onFailure { errorMsg = it.message }
                                            }
                                        },
                                    ) { Text(if (kid.paused) "Resume" else "Pause break") }
                                }
                                Spacer(Modifier.height(6.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { assignTarget = kid },
                                        modifier = Modifier.weight(1f),
                                    ) { Text("Assign task") }
                                    OutlinedButton(
                                        onClick = {
                                            selectedChild = kid
                                            activeTab = "screentime"
                                            refresh()
                                        },
                                        modifier = Modifier.weight(1f),
                                    ) { Text("Screen limits") }
                                }
                            }
                        }
                    }
                }

                "screentime" -> {
                    val active = selectedChild
                    val pol = policy
                    if (active == null || pol == null) {
                        Text("Add and select a child profile first to configure active screen-time limits.")
                    } else {
                        ScreenTimeControlTab(
                            child = active,
                            policy = pol,
                            interruptions = interruptions,
                            onShowEnrollmentGuide = { showEnrollmentGuide = true },
                            onSavePolicy = { updated ->
                                scope.launch {
                                    runCatching {
                                        repo.saveRestrictionPolicy(uid!!, active.childId, updated)
                                    }.onSuccess {
                                        statusMsg = "Active policy synced to ${active.name}'s device."
                                        refresh()
                                    }.onFailure { errorMsg = it.message }
                                }
                            },
                        )
                    }
                }

                "approvals" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    val pending = submissions.filter { it.status == "PENDING" }
                    if (pending.isEmpty()) {
                        item { Text("No pending task submissions right now.", style = MaterialTheme.typography.bodyMedium) }
                    }
                    items(pending) { sub ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text(sub.missionTitle, fontWeight = FontWeight.Bold)
                                Text("${sub.childName} · +${sub.rewardCoins} coins", style = MaterialTheme.typography.labelMedium)
                                if (sub.proofNote.isNotBlank()) Text(sub.proofNote, style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                runCatching {
                                                    repo.reviewSubmissionAtomic(uid!!, sub.childId, sub.submissionId, true, "Great work!")
                                                }.onSuccess { refresh() }
                                                    .onFailure { errorMsg = it.message }
                                            }
                                        },
                                    ) { Text("Approve") }
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                runCatching {
                                                    repo.reviewSubmissionAtomic(uid!!, sub.childId, sub.submissionId, false, "Try again with more detail.")
                                                }.onSuccess { refresh() }
                                                    .onFailure { errorMsg = it.message }
                                            }
                                        },
                                    ) { Text("Return") }
                                }
                            }
                        }
                    }
                }

                "notifications" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(notifications) { n ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(n.title, fontWeight = if (n.read) FontWeight.Normal else FontWeight.Bold)
                                    Text(n.body, style = MaterialTheme.typography.bodySmall)
                                    Text("Lock screen preview: ${n.lockScreenSummary}", style = MaterialTheme.typography.labelSmall)
                                }
                                if (!n.read) {
                                    TextButton(
                                        onClick = {
                                            scope.launch {
                                                repo.markNotificationRead("families/${uid!!}/notifications/${n.notificationId}")
                                                refresh()
                                            }
                                        },
                                    ) { Text("Read") }
                                }
                            }
                        }
                    }
                }

                "settings" -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Notification preferences", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Push notifications enabled")
                        Switch(checked = prefs.pushEnabled, onCheckedChange = { prefs = prefs.copy(pushEnabled = it) })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Quiet hours (${prefs.quietStart}–${prefs.quietEnd})")
                        Switch(checked = prefs.quietHoursEnabled, onCheckedChange = { prefs = prefs.copy(quietHoursEnabled = it) })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Hide private details on lock screen")
                        Switch(checked = prefs.hideSensitiveLockScreen, onCheckedChange = { prefs = prefs.copy(hideSensitiveLockScreen = it) })
                    }
                    Button(
                        onClick = {
                            scope.launch {
                                runCatching { repo.saveNotificationPrefs(uid!!, prefs) }
                                    .onSuccess { statusMsg = "Preferences saved." }
                                    .onFailure { errorMsg = it.message }
                            }
                        },
                    ) { Text("Save preferences") }
                }
            }
        }
    }
}

@Composable
private fun ScreenTimeControlTab(
    child: ChildProfile,
    policy: RestrictionPolicy,
    interruptions: List<InterruptionEvent>,
    onShowEnrollmentGuide: () -> Unit,
    onSavePolicy: (RestrictionPolicy) -> Unit,
) {
    var draft by remember(policy.policyVersion) { mutableStateOf(policy) }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${child.name}'s Device Controls", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(
                        "Usage Access: ${if (child.usageAccessGranted) "Granted" else "Missing"} · Overlay: ${if (child.overlayPermissionGranted) "Active" else "Fallback"} · Device Owner: ${if (child.deviceOwnerEnrolled) "Enrolled" else "Not enrolled"}",
                        style = MaterialTheme.typography.labelMedium,
                        color = Color(0xFF0F766E),
                    )
                    TextButton(onClick = onShowEnrollmentGuide, contentPadding = PaddingValues(0.dp)) {
                        Text("How Device Owner enrollment works")
                    }
                }
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Limits & cooldowns", fontWeight = FontWeight.Bold)
                    Text("Daily limit: ${draft.dailyScreenLimitMins} min", style = MaterialTheme.typography.bodySmall)
                    Slider(
                        value = draft.dailyScreenLimitMins.toFloat(),
                        onValueChange = { draft = draft.copy(dailyScreenLimitMins = it.toInt()) },
                        valueRange = 15f..360f,
                    )
                    Text("Continuous session limit: ${draft.continuousUsageLimitMins} min", style = MaterialTheme.typography.bodySmall)
                    Slider(
                        value = draft.continuousUsageLimitMins.toFloat(),
                        onValueChange = { draft = draft.copy(continuousUsageLimitMins = it.toInt()) },
                        valueRange = 5f..120f,
                    )
                    Text("Cooldown between interruptions: ${draft.cooldownMins} min", style = MaterialTheme.typography.bodySmall)
                    Slider(
                        value = draft.cooldownMins.toFloat(),
                        onValueChange = { draft = draft.copy(cooldownMins = it.toInt()) },
                        valueRange = 5f..90f,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Show branded break overlay", modifier = Modifier.weight(1f))
                        Switch(checked = draft.overlayInterruptionEnabled, onCheckedChange = { draft = draft.copy(overlayInterruptionEnabled = it) })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Device Owner suspend selected apps", modifier = Modifier.weight(1f))
                        Switch(checked = draft.deviceOwnerSuspendEnabled, onCheckedChange = { draft = draft.copy(deviceOwnerSuspendEnabled = it) })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Emergency & dialer always exempt", modifier = Modifier.weight(1f))
                        Switch(checked = draft.emergencyExceptionActive, onCheckedChange = { draft = draft.copy(emergencyExceptionActive = it) })
                    }
                }
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Monitored recreational apps", fontWeight = FontWeight.Bold)
                    Text("Monitors app identity & duration only. Never inspects chats, videos, or screen content.", style = MaterialTheme.typography.bodySmall)
                    ScreenTimeCatalog.RECREATIONAL_PRESETS.forEach { preset ->
                        val checked = draft.monitoredPackages.contains(preset.packageName)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text("${preset.label} (${preset.category})", style = MaterialTheme.typography.bodySmall)
                            Checkbox(
                                checked = checked,
                                onCheckedChange = { isOn ->
                                    val next = if (isOn) {
                                        (draft.monitoredPackages + preset.packageName).distinct().take(30)
                                    } else {
                                        draft.monitoredPackages.filterNot { it == preset.packageName }
                                    }
                                    draft = draft.copy(monitoredPackages = next)
                                },
                            )
                        }
                    }
                    Button(
                        onClick = { onSavePolicy(draft) },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Save & sync policy") }
                }
            }
        }

        item {
            Text("Interruption history (${interruptions.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        if (interruptions.isEmpty()) {
            item { Text("No interruptions logged yet.", style = MaterialTheme.typography.bodySmall) }
        } else {
            items(interruptions) { ev ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("${ev.appLabel} · ${ev.minutesUsed}m", fontWeight = FontWeight.Bold)
                        Text("${ev.reason} · ${ev.mode}", style = MaterialTheme.typography.labelSmall)
                        Text("Child action: ${ev.actionTaken}", style = MaterialTheme.typography.bodySmall, color = Color(0xFF0F766E))
                    }
                }
            }
        }
    }
}

private enum class ParentAuthMode { SIGN_IN, REGISTER, FORGOT_PASSWORD }

@Composable
private fun ParentAuthScreen(repo: GiggleGoRepository, onAuthenticated: () -> Unit) {
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf(ParentAuthMode.SIGN_IN) }
    var displayName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var info by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF8FAFC))
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = Color(0xFF0F172A),
            modifier = Modifier.size(56.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(Icons.Default.Shield, contentDescription = null, tint = Color.White, modifier = Modifier.size(28.dp))
            }
        }
        Spacer(Modifier.height(14.dp))
        Text("GiggleGo Parent", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Text(
            when (mode) {
                ParentAuthMode.SIGN_IN -> "Separate parent login for child controls, approvals, and device safety."
                ParentAuthMode.REGISTER -> "Create a verified parent account for your family."
                ParentAuthMode.FORGOT_PASSWORD -> "Enter your parent email to receive a password reset link."
            },
            style = MaterialTheme.typography.bodySmall,
            color = Color(0xFF475569),
        )
        Spacer(Modifier.height(18.dp))

        if (mode == ParentAuthMode.REGISTER) {
            OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it },
                label = { Text("Your full name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
        }

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Parent email") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        if (mode != ParentAuthMode.FORGOT_PASSWORD) {
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
            )
        }

        info?.let { Text(it, color = Color(0xFF0F766E), modifier = Modifier.padding(top = 8.dp)) }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Spacer(Modifier.height(16.dp))

        Button(
            enabled = !busy && email.isNotBlank() && (mode == ParentAuthMode.FORGOT_PASSWORD || password.isNotBlank()),
            onClick = {
                scope.launch {
                    busy = true
                    error = null
                    info = null
                    runCatching {
                        when (mode) {
                            ParentAuthMode.SIGN_IN -> {
                                repo.signInEmailPassword(email, password)
                                onAuthenticated()
                            }
                            ParentAuthMode.REGISTER -> {
                                repo.registerParentAccount(email, password, displayName.ifBlank { "Parent" })
                                onAuthenticated()
                            }
                            ParentAuthMode.FORGOT_PASSWORD -> {
                                repo.sendPasswordResetEmail(email)
                                info = "Password reset email sent. Check your inbox."
                            }
                        }
                    }.onFailure { error = it.message ?: "Request failed." }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                when {
                    busy -> "Please wait..."
                    mode == ParentAuthMode.SIGN_IN -> "Sign in"
                    mode == ParentAuthMode.REGISTER -> "Create parent account"
                    else -> "Send reset link"
                },
            )
        }

        Spacer(Modifier.height(10.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            if (mode == ParentAuthMode.SIGN_IN) {
                TextButton(onClick = { mode = ParentAuthMode.REGISTER; error = null; info = null }) { Text("Create account") }
                TextButton(onClick = { mode = ParentAuthMode.FORGOT_PASSWORD; error = null; info = null }) { Text("Forgot password?") }
            } else {
                TextButton(onClick = { mode = ParentAuthMode.SIGN_IN; error = null; info = null }) { Text("Back to sign in") }
            }
        }
    }
}

@Composable
private fun ParentVerificationGate(
    repo: GiggleGoRepository,
    onVerified: () -> Unit,
    onSignOut: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var message by remember { mutableStateOf("We sent a verification link to ${repo.currentEmail ?: "your email"}. Verify it to unlock parent controls.") }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(Icons.Default.Shield, contentDescription = null, modifier = Modifier.size(48.dp), tint = Color(0xFF0F766E))
        Spacer(Modifier.height(12.dp))
        Text("Verify your parent email", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text(message, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(18.dp))
        Button(
            enabled = !busy,
            onClick = {
                scope.launch {
                    busy = true
                    runCatching { repo.refreshVerificationStatus() }
                        .onSuccess { verified ->
                            if (verified) onVerified() else message = "Not verified yet. Open the email link, then tap again."
                        }
                        .onFailure { message = it.message ?: "Check failed." }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("I've verified my email") }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            enabled = !busy,
            onClick = {
                scope.launch {
                    runCatching { repo.resendEmailVerification() }
                        .onSuccess { message = "Verification email resent." }
                        .onFailure { message = it.message ?: "Could not resend email." }
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Resend verification email") }
        TextButton(onClick = onSignOut) { Text("Sign out") }
    }
}
