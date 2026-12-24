# GiggleGo Android Build, Signing & Installation Guide

This repository contains two **independent native Kotlin + Jetpack Compose Android applications** plus a shared `:core` module under `/android/`:

| Module | Application ID | Purpose |
| --- | --- | --- |
| `:app-kids` | `com.gigglego.kids` | Child-only app (age-adaptive 4–6, 7–10, 11–14; zero parent/admin screens) |
| `:app-parent` | `com.gigglego.parent` | Parent app (pairing codes, approvals, pause control, alerts, preferences) |
| `:core` | `com.gigglego.core` | Shared models, Firestore repository, notification channels, quiet hours, deep links |

> **Honest environment note:** The AI Studio preview container is a Node.js environment without JDK, Android SDK, or Gradle installed. Therefore `.apk` and `.aab` binaries cannot be compiled inside this container. Run the steps below on your workstation (Android Studio Ladybug+ or CLI with JDK 17+) or in CI.

## 1. Prerequisites

1. **JDK 17** (`java -version`)
2. **Android Studio** (or Android command-line tools with `compileSdk = 35`, `build-tools = 35.0.0`)
3. **Firebase project** with Authentication (Email/Password enabled), Cloud Firestore, and Cloud Messaging (FCM) enabled.

## 2. Place `google-services.json` Files

In the Firebase Console, register **two separate Android apps** in your project:

1. Package name `com.gigglego.kids` → download `google-services.json` to:
   ```
   android/app-kids/google-services.json
   ```
2. Package name `com.gigglego.parent` → download `google-services.json` to:
   ```
   android/app-parent/google-services.json
   ```

Do **not** reuse a single `google-services.json` across both apps; keeping separate registrations enforces independent app identities and FCM tokens.

## 3. Generate Separate Upload Keystores (Release Signing)

Never commit `.jks` files or real passwords to Git.

```bash
mkdir -p android/keystores

keytool -genkeypair -v \
  -keystore android/keystores/gigglego-kids-release.jks \
  -alias gigglego_kids \
  -keyalg RSA -keysize 2048 -validity 10000

keytool -genkeypair -v \
  -keystore android/keystores/gigglego-parent-release.jks \
  -alias gigglego_parent \
  -keyalg RSA -keysize 2048 -validity 10000
```

Copy `android/keystore.properties.example` to `android/keystore.properties` and fill in your passwords and database ID (`ai-studio-53495e04-4fa8-4d1c-acc3-86fd9c933156` or your own project's database ID).

In CI, you can instead export:
- `GIGGLEGO_KIDS_STORE_FILE`, `GIGGLEGO_KIDS_STORE_PASSWORD`, `GIGGLEGO_KIDS_KEY_ALIAS`, `GIGGLEGO_KIDS_KEY_PASSWORD`
- `GIGGLEGO_PARENT_STORE_FILE`, `GIGGLEGO_PARENT_STORE_PASSWORD`, `GIGGLEGO_PARENT_KEY_ALIAS`, `GIGGLEGO_PARENT_KEY_PASSWORD`
- `GIGGLEGO_DATABASE_ID`
- `GIGGLEGO_FCM_BACKEND_URL`

## 4. Build Debug APKs, Signed Release APKs & Play Store AABs

From the `android/` directory (generate the Gradle wrapper once via Android Studio sync or `gradle wrapper --gradle-version 8.9`):

```bash
# Installable debug APKs
./gradlew :app-kids:assembleDebug :app-parent:assembleDebug

# Signed release APKs (sideloading / QA)
./gradlew :app-kids:assembleRelease :app-parent:assembleRelease

# Signed release App Bundles (Google Play Store upload)
./gradlew :app-kids:bundleRelease :app-parent:bundleRelease
```

Output locations:
- Kids APK: `android/app-kids/build/outputs/apk/release/app-kids-release.apk`
- Kids AAB: `android/app-kids/build/outputs/bundle/release/app-kids-release.aab`
- Parent APK: `android/app-parent/build/outputs/apk/release/app-parent-release.apk`
- Parent AAB: `android/app-parent/build/outputs/bundle/release/app-parent-release.aab`

## 5. Install on Physical Android Devices

```bash
adb install -r android/app-kids/build/outputs/apk/release/app-kids-release.apk
adb install -r android/app-parent/build/outputs/apk/release/app-parent-release.apk
```

On Android 13+ (API 33+), both apps prompt for `POST_NOTIFICATIONS` permission on first launch. If denied, the apps remain fully functional and users can read all alerts inside the in-app notification centre.

## 6. Device Control Honesty & Optional Device Owner Enrollment

Standard Android installs cannot forcibly block other apps or prevent uninstallation. On ordinary phones, GiggleGo Kids honestly uses **Usage Access** (duration & package name only—zero accessibility scraping, zero video/chat/screen capture) plus explicit **Overlay permission** (`SYSTEM_ALERT_WINDOW`) to display an interactive, age-adaptive break screen, falling back to notifications when overlay permission is denied.

Non-bypassable OS-level app suspension (`DevicePolicyManager.setPackagesSuspended()`) requires provisioning a factory-reset Android device with no Google account added yet:

```bash
adb shell dpm set-device-owner com.gigglego.kids/.screentime.GiggleGoDeviceAdminReceiver
```

Emergency dialers, launchers, TalkBack/accessibility services, and essential system screens are always exempted in code.

See [`REAL_DEVICE_QA_CHECKLIST.md`](./REAL_DEVICE_QA_CHECKLIST.md) for the mandatory physical-device testing checklist before release.

