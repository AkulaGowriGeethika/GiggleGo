import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
}

val keystoreProps = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use(::load)
}

android {
    namespace = "com.gigglego.parent"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.gigglego.parent"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField(
            "String",
            "GIGGLEGO_DATABASE_ID",
            "\"${keystoreProps.getProperty("gigglegoDatabaseId") ?: System.getenv("GIGGLEGO_DATABASE_ID") ?: "ai-studio-53495e04-4fa8-4d1c-acc3-86fd9c933156"}\"",
        )
        buildConfigField(
            "String",
            "FCM_BACKEND_URL",
            "\"${keystoreProps.getProperty("gigglegoFcmBackendUrl") ?: System.getenv("GIGGLEGO_FCM_BACKEND_URL") ?: ""}\"",
        )
    }

    signingConfigs {
        create("release") {
            val storePath = System.getenv("GIGGLEGO_PARENT_STORE_FILE") ?: keystoreProps.getProperty("parentStoreFile")
            if (!storePath.isNullOrBlank()) {
                storeFile = rootProject.file(storePath)
                storePassword = System.getenv("GIGGLEGO_PARENT_STORE_PASSWORD") ?: keystoreProps.getProperty("parentStorePassword")
                keyAlias = System.getenv("GIGGLEGO_PARENT_KEY_ALIAS") ?: keystoreProps.getProperty("parentKeyAlias")
                keyPassword = System.getenv("GIGGLEGO_PARENT_KEY_PASSWORD") ?: keystoreProps.getProperty("parentKeyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            val releaseConfig = signingConfigs.getByName("release")
            if (releaseConfig.storeFile?.exists() == true) {
                signingConfig = releaseConfig
            }
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth.ktx)
    implementation(libs.firebase.messaging.ktx)
}
