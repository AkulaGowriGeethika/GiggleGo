package com.gigglego.parent.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.FamilyRestroom
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.model.ChildProfile
import com.gigglego.core.model.NotificationItem
import com.gigglego.core.model.NotificationPrefs
import com.gigglego.core.model.TaskSubmission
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
    var activeTab by remember { mutableStateOf(initialTab) }
    var children by remember { mutableStateOf<List<ChildProfile>>(emptyList()) }
    var selectedChild by remember { mutableStateOf<ChildProfile?>(null) }
    var submissions by remember { mutableStateOf<List<TaskSubmission>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<NotificationItem>>(emptyList()) }
    var prefs by remember { mutableStateOf(NotificationPrefs()) }
    var issuedCode by remember { mutableStateOf<String?>(null) }
    var assignTarget by remember { mutableStateOf<ChildProfile?>(null) }
    var assignTitle by remember { mutableStateOf("") }
    var assignDesc by remember { mutableStateOf("") }
    var assignCoins by remember { mutableStateOf("25") }
    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    assignTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { assignTarget = null },
            title = { Text("Assign task to ${target.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = assignTitle, onValueChange = { assignTitle = it }, label = { Text("Task title") })
                    OutlinedTextField(value = assignDesc, onValueChange = { assignDesc = it }, label = { Text("Instructions") })
                    OutlinedTextField(value = assignCoins, onValueChange = { assignCoins = it.filter(Char::isDigit) }, label = { Text("GiggleCoins (5–500)") })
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
        scope.launch {
            loading = true
            errorMsg = null
            runCatching {
                val kids = repo.listChildren(parentUid)
                children = kids
                val active = kids.firstOrNull { it.childId == selectedChild?.childId } ?: kids.firstOrNull()
                selectedChild = active
                submissions = if (active != null) repo.listSubmissions(parentUid, active.childId) else emptyList()
                notifications = repo.listParentNotifications(parentUid)
                prefs = repo.getNotificationPrefs(parentUid)
                repo.registerCurrentFcmToken()
            }.onFailure { errorMsg = it.message ?: "Unable to sync family workspace." }
            loading = false
        }
    }

    LaunchedEffect(uid) {
        if (uid != null) refresh()
    }

    if (uid == null) {
        ParentAuthScreen(repo = repo, onAuthenticated = { uid = repo.currentUid })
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
                    selected = activeTab == "approvals",
                    onClick = { activeTab = "approvals" },
                    icon = { Icon(Icons.Default.CheckCircle, contentDescription = null) },
                    label = { Text("Approvals") },
                )
                NavigationBarItem(
                    selected = activeTab == "children",
                    onClick = { activeTab = "children" },
                    icon = { Icon(Icons.Default.FamilyRestroom, contentDescription = null) },
                    label = { Text("Pair") },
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
                                OutlinedButton(
                                    onClick = { assignTarget = kid },
                                    modifier = Modifier.fillMaxWidth(),
                                ) { Text("Assign task to ${kid.name}") }
                            }
                        }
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
private fun ParentAuthScreen(repo: GiggleGoRepository, onAuthenticated: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("GiggleGo Parent", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Text("Sign in to manage linked children, approvals, and screen-time rules.", style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(18.dp))
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Parent email") }, modifier = Modifier.fillMaxWidth())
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
                        .onSuccess { onAuthenticated() }
                        .onFailure { error = it.message ?: "Sign-in failed." }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (busy) "Signing in..." else "Sign in") }
    }
}
