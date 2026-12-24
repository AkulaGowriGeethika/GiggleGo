package com.gigglego.kids.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.model.AgeGroup
import com.gigglego.core.model.AssignedTask
import com.gigglego.core.model.ChildLink
import com.gigglego.core.model.ChildProfile
import com.gigglego.core.model.Mission
import com.gigglego.core.model.NotificationItem
import com.gigglego.core.model.Product
import kotlinx.coroutines.launch

/**
 * Strictly child-only UI root. Contains zero parent or admin navigation, routes, or screens.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KidsAppRoot(
    repo: GiggleGoRepository,
    initialTab: String,
    onConsumeDeepLink: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var uid by remember { mutableStateOf(repo.currentUid) }
    var childLink by remember { mutableStateOf<ChildLink?>(null) }
    var profile by remember { mutableStateOf<ChildProfile?>(null) }
    var missions by remember { mutableStateOf<List<Mission>>(emptyList()) }
    var assignedTasks by remember { mutableStateOf<List<AssignedTask>>(emptyList()) }
    var products by remember { mutableStateOf<List<Product>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<NotificationItem>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var activeTab by remember { mutableStateOf(initialTab) }

    LaunchedEffect(initialTab) {
        if (initialTab != "home") {
            activeTab = initialTab
            onConsumeDeepLink()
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
                    val ag = p?.resolvedAgeGroup?.name
                    missions = repo.listActiveMissions().filter { ag == null || it.ageGroups.contains(ag) }
                    assignedTasks = repo.listAssignedTasks(link.parentId, link.childId).filter { it.status == "ASSIGNED" || it.status == "SUBMITTED" }
                    products = repo.listActiveProducts().filter { ag == null || it.ageSuitability.contains(ag) }
                    notifications = repo.listChildNotifications(link.parentId, link.childId)
                    repo.registerCurrentFcmToken()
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
            onSignedIn = {
                uid = repo.currentUid
            },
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
                    IconButton(onClick = { activeTab = "notifications" }) {
                        BadgedBox(
                            badge = {
                                if (unreadCount > 0) Badge { Text("$unreadCount") }
                            },
                        ) {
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
                    selected = activeTab == "notifications",
                    onClick = { activeTab = "notifications" },
                    icon = { Icon(Icons.Default.Notifications, contentDescription = null) },
                    label = { Text("Alerts") },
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
                Card {
                    Text(
                        "Screen break active. Enjoy a real-world adventure and check back later!",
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
                                    Text("${task.category} · +${task.rewardCoins} coins${if (task.dueDate.isNotBlank()) " · Due ${task.dueDate}" else ""}", style = MaterialTheme.typography.labelMedium)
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
private fun KidsSignInScreen(repo: GiggleGoRepository, onSignedIn: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("GiggleGo Kids", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Text("Less scrolling. More doing.", style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(20.dp))
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Child account email") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password") }, modifier = Modifier.fillMaxWidth())
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Spacer(Modifier.height(16.dp))
        Button(
            enabled = !busy,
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
        ) { Text(if (busy) "Signing in..." else "Start Adventure") }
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
        Text("Ask your parent for the 6-character code.", style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            value = code,
            onValueChange = { code = it.uppercase().take(6) },
            label = { Text("6-character code") },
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
