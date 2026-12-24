package com.gigglego.kids.ui

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.model.AgeGroup
import com.gigglego.core.model.AssignedTask
import com.gigglego.core.model.ChildLink
import com.gigglego.core.model.ChildProfile
import com.gigglego.core.model.Mission
import com.gigglego.core.model.NotificationItem
import com.gigglego.core.model.Product
import com.gigglego.core.model.RestrictionPolicy
import com.gigglego.kids.screentime.BreakOverlayManager
import com.gigglego.kids.screentime.DeviceOwnerController
import com.gigglego.kids.screentime.InterruptionDecision
import com.gigglego.kids.screentime.ScreenTimeMonitorService
import com.gigglego.kids.screentime.UsageMonitorEngine
import kotlinx.coroutines.launch

/**
 * Strictly child-only UI root. Contains zero parent or admin login routes,
 * billing screens, or parent management controls.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KidsAppRoot(
    repo: GiggleGoRepository,
    initialTab: String,
    onConsumeDeepLink: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var uid by remember { mutableStateOf(repo.currentUid) }
    var childLink by remember { mutableStateOf<ChildLink?>(null) }
    var profile by remember { mutableStateOf<ChildProfile?>(null) }
    var policy by remember { mutableStateOf<RestrictionPolicy?>(null) }
    var missions by remember { mutableStateOf<List<Mission>>(emptyList()) }
    var assignedTasks by remember { mutableStateOf<List<AssignedTask>>(emptyList()) }
    var products by remember { mutableStateOf<List<Product>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<NotificationItem>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var activeTab by remember { mutableStateOf(initialTab) }

    var hasUsageAccess by remember { mutableStateOf(UsageMonitorEngine.hasUsageAccess(context)) }
    var hasOverlay by remember { mutableStateOf(UsageMonitorEngine.hasOverlayPermission(context)) }
    var isDeviceOwner by remember { mutableStateOf(DeviceOwnerController.isDeviceOwner(context)) }

    LaunchedEffect(initialTab) {
        if (initialTab != "home") {
            activeTab = initialTab
            onConsumeDeepLink()
        }
    }

    fun refreshPermissionsAndReport(link: ChildLink?) {
        hasUsageAccess = UsageMonitorEngine.hasUsageAccess(context)
        hasOverlay = UsageMonitorEngine.hasOverlayPermission(context)
        isDeviceOwner = DeviceOwnerController.isDeviceOwner(context)
        if (link != null) {
            scope.launch {
                repo.reportDevicePermissionState(link.parentId, link.childId, hasUsageAccess, hasOverlay, isDeviceOwner)
            }
            if (hasUsageAccess) {
                runCatching { ScreenTimeMonitorService.start(context) }
            }
        }
    }

    fun loadAll() {
        val currentUid = repo.currentUid ?: return
        scope.launch {
            loading = true
            errorMsg = null
            runCatching {
                val link = repo.getChildLink(currentUid)
                childLink = link
                if (link != null) {
                    val p = repo.getChildProfile(link.parentId, link.childId)
                    profile = p
                    policy = repo.getPolicy(link.parentId, link.childId)
                    val ag = p?.resolvedAgeGroup?.name
                    missions = repo.listActiveMissions().filter { ag == null || it.ageGroups.contains(ag) }
                    assignedTasks = repo.listAssignedTasks(link.parentId, link.childId)
                        .filter { it.status == "ASSIGNED" || it.status == "SUBMITTED" }
                    products = repo.listActiveProducts().filter { ag == null || it.ageSuitability.contains(ag) }
                    notifications = repo.listChildNotifications(link.parentId, link.childId)
                    repo.registerCurrentFcmToken()
                    refreshPermissionsAndReport(link)
                }
            }.onFailure { errorMsg = it.message ?: "Unable to connect. Please try again." }
            loading = false
        }
    }

    LaunchedEffect(uid) {
        if (uid != null) loadAll()
    }

    if (uid == null) {
        KidsSignInScreen(
            onSignedIn = { uid = repo.currentUid },
            repo = repo,
        )
        return
    }

    if (childLink == null && !loading) {
        KidsPairingScreen(
            repo = repo,
            childUid = uid!!,
            onPaired = { loadAll() },
            onSignOut = {
                scope.launch {
                    ScreenTimeMonitorService.stop(context)
                    repo.signOutAndDeactivateToken()
                    uid = null
                }
            },
        )
        return
    }

    val ageGroup = profile?.resolvedAgeGroup ?: AgeGroup.ADVENTURE_SEEKERS
    val unreadCount = notifications.count { !it.read }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("GiggleGo Kids", fontWeight = FontWeight.Bold)
                        profile?.let {
                            Text("${it.coinBalance} GiggleCoins · ${ageGroup.label}", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                },
                actions = {
                    IconButton(onClick = { activeTab = "safety" }) {
                        Icon(Icons.Default.Shield, contentDescription = "Screen-time setup")
                    }
                    IconButton(onClick = { activeTab = "notifications" }) {
                        BadgedBox(badge = { if (unreadCount > 0) Badge { Text("$unreadCount") } }) {
                            Icon(Icons.Default.Notifications, contentDescription = "Notifications")
                        }
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = activeTab == "home",
                    onClick = { activeTab = "home" },
                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                    label = { Text(if (ageGroup == AgeGroup.LITTLE_EXPLORERS) "Today" else "Home") },
                )
                NavigationBarItem(
                    selected = activeTab == "missions",
                    onClick = { activeTab = "missions" },
                    icon = { Icon(Icons.Default.Explore, contentDescription = null) },
                    label = { Text("Missions") },
                )
                NavigationBarItem(
                    selected = activeTab == "shop",
                    onClick = { activeTab = "shop" },
                    icon = { Icon(Icons.Default.CardGiftcard, contentDescription = null) },
                    label = { Text("Gifts") },
                )
                NavigationBarItem(
                    selected = activeTab == "safety",
                    onClick = {
                        refreshPermissionsAndReport(childLink)
                        activeTab = "safety"
                    },
                    icon = { Icon(Icons.Default.Shield, contentDescription = null) },
                    label = { Text("Balance") },
                )
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
        ) {
            if (loading) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(12.dp))
            }
            errorMsg?.let { err ->
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(err, modifier = Modifier.weight(1f))
                        TextButton(onClick = { loadAll() }) { Text("Retry") }
                    }
                }
                Spacer(Modifier.height(12.dp))
            }

            if (profile?.paused == true) {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF3C7))) {
                    Text(
                        when (ageGroup) {
                            AgeGroup.LITTLE_EXPLORERS -> "Hello, little explorer! It's outdoor play time right now!"
                            AgeGroup.CHALLENGE_MASTERS -> "Screen break is active. Take a quick offline reset."
                            AgeGroup.ADVENTURE_SEEKERS -> "Adventure break active! Complete a real-world quest while your phone rests."
                        },
                        modifier = Modifier.padding(14.dp),
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                Spacer(Modifier.height(12.dp))
            }

            when (activeTab) {
                "missions", "home" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        Text(
                            text = when (ageGroup) {
                                AgeGroup.LITTLE_EXPLORERS -> "Hi ${profile?.name ?: "Explorer"}! Pick a fun adventure!"
                                AgeGroup.CHALLENGE_MASTERS -> "Hey ${profile?.name ?: "Challenger"} · Active challenges"
                                AgeGroup.ADVENTURE_SEEKERS -> "Welcome back, ${profile?.name ?: "Adventurer"}!"
                            },
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    if (assignedTasks.isNotEmpty()) {
                        item {
                            Text("Assigned by your parent", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        }
                        items(assignedTasks) { task ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Text(task.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    Text(
                                        "${task.category} · +${task.rewardCoins} coins${if (task.dueDate.isNotBlank()) " · Due ${task.dueDate}" else ""}",
                                        style = MaterialTheme.typography.labelMedium,
                                    )
                                    if (task.parentNote.isNotBlank()) Text(task.parentNote, style = MaterialTheme.typography.bodySmall)
                                    Spacer(Modifier.height(8.dp))
                                    Button(
                                        enabled = task.status == "ASSIGNED",
                                        onClick = {
                                            val link = childLink ?: return@Button
                                            val name = profile?.name ?: "Explorer"
                                            scope.launch {
                                                runCatching {
                                                    repo.submitMissionProof(
                                                        link = link,
                                                        childName = name,
                                                        mission = Mission(
                                                            missionId = task.missionId,
                                                            title = task.title,
                                                            category = task.category,
                                                            description = task.description,
                                                            rewardCoins = task.rewardCoins,
                                                            proofType = task.proofType,
                                                        ),
                                                        proofNote = "Completed parent-assigned task!",
                                                        assignmentId = task.assignmentId,
                                                    )
                                                }.onSuccess { loadAll() }
                                                    .onFailure { errorMsg = it.message }
                                            }
                                        },
                                    ) {
                                        Text(if (task.status == "SUBMITTED") "Sent to parent" else "Mark done")
                                    }
                                }
                            }
                        }
                    }
                    items(missions) { m ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text(m.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                Text(
                                    "${m.category} · ${m.estimatedMinutes} min · +${m.rewardCoins} coins",
                                    style = MaterialTheme.typography.labelMedium,
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(m.description, style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(8.dp))
                                Button(
                                    onClick = {
                                        val link = childLink ?: return@Button
                                        val name = profile?.name ?: "Explorer"
                                        scope.launch {
                                            runCatching {
                                                repo.submitMissionProof(link, name, m, "Completed offline adventure!")
                                            }.onSuccess { loadAll() }
                                                .onFailure { errorMsg = it.message }
                                        }
                                    },
                                ) {
                                    Text("Submit completion")
                                }
                            }
                        }
                    }
                }

                "shop" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(products) { p ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text(p.name, fontWeight = FontWeight.Bold)
                                Text("${p.priceCoins} GiggleCoins · ${p.stockQuantity} in stock", style = MaterialTheme.typography.labelMedium)
                                Text(p.description, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }

                "safety" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        Text("Screen-time balance setup", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            "GiggleGo monitors only selected app durations with parental consent. It never reads chats, videos, Reels, or game screens, and emergency calls always stay accessible.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    item {
                        PermissionCard(
                            title = "1. Usage Access",
                            status = if (hasUsageAccess) "Active" else "Not granted",
                            description = "Needed to measure daily & continuous minutes inside parent-selected recreational apps.",
                            actionLabel = if (hasUsageAccess) "Open Settings" else "Grant Usage Access",
                            onClick = {
                                context.startActivity(
                                    Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                )
                            },
                        )
                    }
                    item {
                        PermissionCard(
                            title = "2. Overlay Break Screen",
                            status = if (hasOverlay) "Active" else "Fallback notifications only",
                            description = "Allows GiggleGo to display the friendly animated break reminder over recreational apps when limits are reached.",
                            actionLabel = if (hasOverlay) "Manage Overlay" else "Grant Overlay",
                            onClick = {
                                val intent = Intent(
                                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                    Uri.parse("package:${context.packageName}"),
                                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                context.startActivity(intent)
                            },
                        )
                    }
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("3. Android Enterprise Device Owner", fontWeight = FontWeight.Bold)
                                Text(
                                    if (isDeviceOwner) {
                                        "Enrolled — DevicePolicyManager can suspend selected apps when limits are reached."
                                    } else {
                                        "Not enrolled — standard Android install uses reminders & optional overlay only (stronger app suspension requires factory-reset enrollment)."
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                policy?.let {
                                    Text(
                                        "Daily limit: ${it.dailyScreenLimitMins}m · Continuous: ${it.continuousUsageLimitMins}m · Cooldown: ${it.cooldownMins}m",
                                        style = MaterialTheme.typography.labelSmall,
                                    )
                                }
                            }
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { refreshPermissionsAndReport(childLink) },
                                modifier = Modifier.weight(1f),
                            ) { Text("Re-check status") }
                            OutlinedButton(
                                onClick = {
                                    val demoDecision = InterruptionDecision(
                                        packageName = "com.google.android.youtube",
                                        appLabel = "YouTube",
                                        reason = "CONTINUOUS_LIMIT",
                                        minutesUsed = 25,
                                        cooldownUntilMs = System.currentTimeMillis() + 60_000L,
                                    )
                                    BreakOverlayManager.showInterruption(
                                        context = context,
                                        ageGroup = ageGroup,
                                        decision = demoDecision,
                                        breakIntervalMins = policy?.breakIntervalMins ?: 15,
                                        overlayAllowedByPolicy = true,
                                    ) { /* preview only */ }
                                },
                                modifier = Modifier.weight(1f),
                            ) { Text("Preview break") }
                        }
                    }
                }

                "notifications" -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(notifications) { n ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.Top,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(n.title, fontWeight = if (n.read) FontWeight.Normal else FontWeight.Bold)
                                    Text(n.body, style = MaterialTheme.typography.bodySmall)
                                }
                                if (!n.read) {
                                    TextButton(
                                        onClick = {
                                            val link = childLink ?: return@TextButton
                                            scope.launch {
                                                repo.markNotificationRead(
                                                    "families/${link.parentId}/children/${link.childId}/notifications/${n.notificationId}",
                                                )
                                                loadAll()
                                            }
                                        },
                                    ) { Text("Read") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PermissionCard(
    title: String,
    status: String,
    description: String,
    actionLabel: String,
    onClick: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(title, fontWeight = FontWeight.Bold)
                Text(status, style = MaterialTheme.typography.labelMedium, color = Color(0xFF0F766E))
            }
            Text(description, style = MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick = onClick) { Text(actionLabel) }
        }
    }
}

@Composable
private fun KidsSignInScreen(repo: GiggleGoRepository, onSignedIn: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF0FDFA))
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color(0xFF0F766E),
            modifier = Modifier.size(64.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(Icons.Default.Explore, contentDescription = null, tint = Color.White, modifier = Modifier.size(34.dp))
            }
        }
        Spacer(Modifier.height(14.dp))
        Text("GiggleGo Kids", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = Color(0xFF0F172A))
        Text("Less scrolling. More doing.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFF475569))
        Spacer(Modifier.height(6.dp))
        Text(
            "Child-only sign-in · No parent or admin controls on this app",
            style = MaterialTheme.typography.labelSmall,
            color = Color(0xFF0F766E),
        )
        Spacer(Modifier.height(22.dp))
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Child account email") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
        )
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Spacer(Modifier.height(16.dp))
        Button(
            enabled = !busy && email.isNotBlank() && password.isNotBlank(),
            onClick = {
                scope.launch {
                    busy = true
                    error = null
                    runCatching { repo.signInEmailPassword(email, password) }
                        .onSuccess { onSignedIn() }
                        .onFailure { error = it.message ?: "Sign-in failed." }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (busy) "Starting..." else "Start Adventure") }
    }
}

@Composable
private fun KidsPairingScreen(
    repo: GiggleGoRepository,
    childUid: String,
    onPaired: () -> Unit,
    onSignOut: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Enter your pairing code", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text("Ask your parent for the 6-character code from GiggleGo Parent.", style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            value = code,
            onValueChange = { code = it.uppercase().take(6) },
            label = { Text("6-character code") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Spacer(Modifier.height(16.dp))
        Button(
            enabled = !busy && code.length >= 6,
            onClick = {
                scope.launch {
                    busy = true
                    error = null
                    runCatching { repo.claimPairingCodeAtomic(childUid, code) }
                        .onSuccess { onPaired() }
                        .onFailure { error = it.message ?: "Invalid code." }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (busy) "Connecting..." else "Join My Adventure") }
        TextButton(onClick = onSignOut) { Text("Switch account") }
    }
}
