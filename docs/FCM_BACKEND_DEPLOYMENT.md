# GiggleGo Standalone FCM Notification Backend & Testing Guide

The `/backend/fcm-service/` package provides a standalone Node.js/TypeScript Express service using `firebase-admin` to send **real Firebase Cloud Messaging (FCM)** push notifications with:

- Server-side Firebase ID token verification (`verifyIdToken`)
- Strict role & parent-child ownership checks (blocks child → parent impersonation, arbitrary UID targeting, and non-admin alerts)
- Duplicate event prevention via `notificationDispatchLog/{eventKey}`
- Quiet-hours enforcement (overnight ranges such as `21:00–07:00`, bypassed only for urgent `SECURITY` alerts)
- Lock-screen privacy (`android.notification.visibility: "private"` with redacted `lockScreenSummary`)
- Transient error retries (up to 3 attempts with backoff)
- Automatic deactivation of unregistered/invalid FCM device tokens

> **Honest environment note:** Google-hosted AI Studio Starter Tier Firebase projects do not grant server-side Admin SDK IAM permissions inside the preview container. Therefore `/backend/fcm-service/` is isolated from the root web `package.json` and must be deployed to your own Firebase/GCP project (e.g., Cloud Run with Application Default Credentials).

## 1. Local Setup

```bash
cd backend/fcm-service
cp .env.example .env
npm install
npm run build
```

Set `GOOGLE_APPLICATION_CREDENTIALS` locally only when testing outside GCP Cloud Run. Never commit service account JSON keys.

## 2. Deploy to Google Cloud Run

```bash
gcloud run deploy gigglego-fcm-service \
  --source backend/fcm-service \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars FIREBASE_PROJECT_ID=YOUR_PROJECT_ID,FIRESTORE_DATABASE_ID=YOUR_DB_ID,ALLOWED_ORIGINS=https://your-web-domain.example
```

Ensure the Cloud Run runtime service account has:
- **Cloud Datastore User** (Firestore read/write for tokens, preferences, dispatch logs)
- **Firebase Cloud Messaging API Admin** (to send FCM payloads)

## 3. API Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/tokens/register` | Bearer ID Token | Registers/refreshes FCM device token bound to caller UID and derived role |
| `POST` | `/api/tokens/deactivate` | Bearer ID Token | Deactivates device token on logout |
| `POST` | `/api/notifications/dispatch` | Bearer ID Token | Verifies caller role + family link, enforces quiet hours/dedup, dispatches FCM |

## 4. End-to-End Verification Checklist

1. **Permission & Token Registration:** Install `com.gigglego.kids` and `com.gigglego.parent`, grant notification permission on Android 13+, sign in, and confirm documents appear under `users/{uid}/deviceTokens/{tokenId}` with `active: true` and matching `role` (`CHILD` / `PARENT`).
2. **Age-Adaptive Copy:** Submit and approve missions for profiles aged 5 (Little Explorers), 9 (Adventure Seekers), and 13 (Challenge Masters) and verify distinct wording in both in-app notification centres and FCM payloads.
3. **Lock-Screen Privacy:** Lock the parent device, submit a mission with a photo proof, and verify the lock-screen preview displays only `"A task submission is ready for your review."` with zero photo URLs or private notes.
4. **Deep Linking:** Tap notifications to confirm:
   - `gigglego://kids/rewards` opens Rewards
   - `gigglego://kids/missions` opens Missions
   - `gigglego://kids/shop` opens Gift Shop
   - `gigglego://parent/approvals` opens Task Approvals
   - `gigglego://parent/wallet` opens Wallet & Gifts
5. **Quiet Hours:** Set quiet hours covering the current time, dispatch a non-urgent event, and verify `skippedReason: "quiet_hours_active"`. Send an urgent `SECURITY` event and verify delivery.
6. **Duplicate Suppression:** Re-send the same `eventKey` twice and verify the second call returns `skippedReason: "duplicate_event"`.
7. **Role Isolation:** Attempt to call `/api/notifications/dispatch` with a `CHILD` ID token targeting `recipientRole: "ADMIN"` or an unlinked parent UID and confirm HTTP `403`.
8. **Logout Token Invalidation:** Sign out on either Android app and confirm `active: false` on that token doc and that subsequent pushes do not reach the signed-out device.
9. **Web Security Rules Reminder:** Review and test `firestore.rules` with the Firebase Emulator Suite before launching broadly, especially `adminNotifications`, `deviceTokens`, and `childLinks` pairing rules.
