# GiggleGo Real Android Device QA Checklist

> **Important honesty note:** Because this web workspace does not have physical Android devices, JDK, or Android SDK attached, none of the checks below have been executed on real hardware yet. Complete every check on at least two physical Android devices (recommended: Android 13+ and Android 14/15, including one OEM skin such as Samsung One UI or Xiaomi MIUI/HyperOS) before shipping.

## A. Separate Login Systems & Role Isolation
- [ ] Install both APKs (`com.gigglego.kids` and `com.gigglego.parent`) side by side and verify separate icons, splash screens, and launcher names.
- [ ] Confirm **GiggleGo Kids** shows only child login + pairing code flow and contains zero parent/admin/subscription screens.
- [ ] Confirm **GiggleGo Parent** supports Sign In, Registration, Forgot Password recovery email, and Email Verification gate.
- [ ] Attempt to sign into **GiggleGo Kids** with a Parent account → verify immediate rejection message and automatic sign-out.
- [ ] Attempt to sign into **GiggleGo Parent** with a Child account → verify immediate rejection message and automatic sign-out.
- [ ] Confirm Firestore Security Rules block a child token from reading `/families/{parentId}/subscriptions/current`, `/creditTransactions`, or updating `coinBalance` / `policies/current`.

## B. Usage Access & Overlay Interruption (Standard Android Install)
- [ ] Open GiggleGo Kids → **Balance** tab → tap **Grant Usage Access** and enable in system Settings.
- [ ] Return to Kids app, tap **Re-check status**, and confirm Parent app shows `Usage Access: Granted`.
- [ ] Tap **Grant Overlay** (`SYSTEM_ALERT_WINDOW`) and enable; confirm Parent app shows `Overlay: Active`.
- [ ] Revoke Overlay permission and verify GiggleGo Kids does **not** crash and falls back cleanly to a high-priority break notification.
- [ ] Tap **Preview break** in Kids app for each age tier (4–6 with TTS voice prompt, 7–10 adventure alert, 11–14 mature focus break).
- [ ] Select recreational apps (e.g. YouTube, Instagram) in Parent app, set continuous limit to `5 min` and cooldown to `5 min`, sync policy.
- [ ] Open YouTube on the child phone for >5 minutes → verify branded GiggleGo overlay appears cleanly above YouTube.
- [ ] Tap **Start an Offline Mission** → verify GiggleGo Kids opens directly to the Missions screen and Parent Interruption History logs `START_MISSION`.
- [ ] Tap **Ask a Parent** → verify Parent receives a `SCREEN_TIME` notification and Interruption History logs `ASK_PARENT`.
- [ ] Reopen YouTube during the cooldown window → verify GiggleGo does **not** spam repeated overlays.
- [ ] Confirm Dialer / Emergency Call (`tel:`), TalkBack/Accessibility, Settings, and Home launcher are **never** interrupted.

## C. Optional Android Enterprise Device Owner Mode
- [ ] Factory-reset a spare test Android phone (no Google account added yet).
- [ ] Install `app-kids-release.apk` and run:
  ```bash
  adb shell dpm set-device-owner com.gigglego.kids/.screentime.GiggleGoDeviceAdminReceiver
  ```
- [ ] Confirm Parent app reports `Device Owner: Enrolled`.
- [ ] Enable **Device Owner suspend selected apps** in Parent app and trigger limit or manual pause.
- [ ] Confirm selected recreational apps become greyed out/suspended by Android OS while Dialer & emergency functions stay usable.
- [ ] Resume monitoring from Parent app and confirm apps are unsuspended.

## D. Background Execution, Reboot & Battery Behaviour
- [ ] Lock phone screen for 15+ minutes and verify monitoring service stays lightweight (skips polling while screen off).
- [ ] Reboot device and verify `BootCompletedReceiver` restarts the transparent foreground notification when Usage Access remains granted.
- [ ] Test OEM battery optimization ("Unrestricted" vs "Optimized") on Samsung/Xiaomi/OnePlus devices and document any OS-specific keep-alive steps for parents.
