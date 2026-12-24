package com.gigglego.kids

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.gigglego.core.data.GiggleGoRepository
import com.gigglego.core.notifications.DeepLinkRouter
import com.gigglego.core.notifications.NotificationChannels
import com.gigglego.kids.screentime.ScreenTimeMonitorService
import com.gigglego.kids.screentime.UsageMonitorEngine
import com.gigglego.kids.ui.KidsAppRoot

class MainActivity : ComponentActivity() {
    private val repo by lazy { GiggleGoRepository(BuildConfig.GIGGLEGO_DATABASE_ID, "CHILD") }
    private var pendingDeepLink by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        NotificationChannels.ensureKidsChannels(this)
        pendingDeepLink = intent?.data?.toString()

        setContent {
            MaterialTheme {
                var requestedPermission by remember { mutableStateOf(false) }
                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission(),
                ) { /* User preference respected; app continues normally if denied. */ }

                LaunchedEffect(Unit) {
                    if (!requestedPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        requestedPermission = true
                        val granted = ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.POST_NOTIFICATIONS,
                        ) == PackageManager.PERMISSION_GRANTED
                        if (!granted) {
                            permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                    if (UsageMonitorEngine.hasUsageAccess(this@MainActivity)) {
                        runCatching { ScreenTimeMonitorService.start(this@MainActivity) }
                    }
                }

                KidsAppRoot(
                    repo = repo,
                    initialTab = DeepLinkRouter.resolveKidsDestination(pendingDeepLink),
                    onConsumeDeepLink = { pendingDeepLink = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pendingDeepLink = intent.data?.toString()
    }
}
