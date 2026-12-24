import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const projectId = process.env.FIREBASE_PROJECT_ID || 'certain-crossing-37jcg';
const databaseId = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-53495e04-4fa8-4d1c-acc3-86fd9c933156';

const app = initializeApp({
  credential: applicationDefault(),
  projectId,
});

export const adminDb = getFirestore(app, databaseId);
export const adminMessaging = getMessaging(app);

export type RecipientRole = 'CHILD' | 'PARENT' | 'ADMIN';

export interface DispatchRequest {
  eventKey: string;
  recipientUid: string;
  recipientRole: RecipientRole;
  kind: string;
  title: string;
  body: string;
  lockScreenSummary: string;
  deepLink: string;
  channelId: string;
  urgent?: boolean;
}

function isWithinQuietHours(
  prefs: { quietHoursEnabled?: boolean; quietStart?: string; quietEnd?: string },
  now = new Date(),
): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const parse = (v?: string): number | null => {
    if (!v || !v.includes(':')) return null;
    const [h, m] = v.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  };
  const start = parse(prefs.quietStart);
  const end = parse(prefs.quietEnd);
  if (start === null || end === null || start === end) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Verifies recipient role, enforces quiet hours and duplicate-event suppression,
 * sends private FCM payloads with retries, and prunes dead/unregistered tokens.
 */
export async function dispatchPushNotification(req: DispatchRequest): Promise<{
  sent: number;
  skippedReason?: string;
  prunedTokens: number;
}> {
  // 1. Duplicate event prevention via idempotency log
  const logRef = adminDb.doc(`notificationDispatchLog/${req.eventKey}`);
  const existing = await logRef.get();
  if (existing.exists) {
    return { sent: 0, skippedReason: 'duplicate_event', prunedTokens: 0 };
  }

  // 2. Verify recipient exists and matches target role on the server
  const userSnap = await adminDb.doc(`users/${req.recipientUid}`).get();
  if (!userSnap.exists) {
    return { sent: 0, skippedReason: 'recipient_not_found', prunedTokens: 0 };
  }
  const actualRole = userSnap.data()?.role as RecipientRole | undefined;
  if (req.recipientRole === 'ADMIN') {
    const adminSnap = await adminDb.doc(`admins/${req.recipientUid}`).get();
    if (!adminSnap.exists) {
      throw new Error('Recipient is not an authorized administrator.');
    }
  } else if (actualRole && actualRole !== req.recipientRole) {
    throw new Error(`Role mismatch: cannot deliver ${req.recipientRole} alert to ${actualRole} account.`);
  }

  // 3. Respect user notification preferences and quiet hours (unless urgent security event)
  const prefsSnap = await adminDb.doc(`users/${req.recipientUid}/notificationPrefs/current`).get();
  const prefs = prefsSnap.exists ? (prefsSnap.data() ?? {}) : { pushEnabled: true, quietHoursEnabled: true, quietStart: '21:00', quietEnd: '07:00' };
  if (prefs.pushEnabled === false && !req.urgent) {
    return { sent: 0, skippedReason: 'push_disabled_by_user', prunedTokens: 0 };
  }
  if (!req.urgent && isWithinQuietHours(prefs)) {
    return { sent: 0, skippedReason: 'quiet_hours_active', prunedTokens: 0 };
  }

  // 4. Load active FCM device tokens scoped to this user AND matching role
  const tokensSnap = await adminDb
    .collection(`users/${req.recipientUid}/deviceTokens`)
    .where('active', '==', true)
    .get();
  const eligibleDocs = tokensSnap.docs.filter((d: QueryDocumentSnapshot) => {
    const data = d.data();
    return !data.role || data.role === req.recipientRole;
  });

  if (eligibleDocs.length === 0) {
    await logRef.set({
      eventKey: req.eventKey,
      recipientUid: req.recipientUid,
      recipientRole: req.recipientRole,
      sent: 0,
      status: 'no_active_tokens',
      createdAt: FieldValue.serverTimestamp(),
    });
    return { sent: 0, skippedReason: 'no_active_tokens', prunedTokens: 0 };
  }

  const tokens = eligibleDocs.map((d: QueryDocumentSnapshot) => d.data().token as string);
  let sent = 0;
  let prunedTokens = 0;

  // 5. Retry transient FCM failures with exponential backoff (up to 3 attempts)
  const hideSensitive = prefs.hideSensitiveLockScreen !== false;
  const visibleTitle = req.recipientRole === 'CHILD' ? 'GiggleGo Kids' : req.recipientRole === 'PARENT' ? 'GiggleGo Parent' : 'GiggleGo Admin';

  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await adminMessaging.sendEachForMulticast({
      tokens,
      data: {
        eventKey: req.eventKey,
        recipientRole: req.recipientRole,
        kind: req.kind,
        title: req.title,
        body: req.body,
        lockScreenSummary: req.lockScreenSummary,
        deepLink: req.deepLink,
        channelId: req.channelId,
      },
      android: {
        priority: req.urgent ? 'high' : 'normal',
        notification: {
          channelId: req.channelId,
          visibility: 'private',
          title: hideSensitive ? visibleTitle : req.title,
          body: hideSensitive ? req.lockScreenSummary : req.body,
        },
      },
    });

    sent = response.successCount;
    const retryTokens: string[] = [];

    for (let i = 0; i < response.responses.length; i++) {
      const res = response.responses[i];
      if (!res.success && res.error) {
        const code = res.error.code;
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          await eligibleDocs[i].ref.update({ active: false, updatedAt: FieldValue.serverTimestamp() });
          prunedTokens += 1;
        } else if (code === 'messaging/internal-error' || code === 'messaging/server-unavailable') {
          retryTokens.push(tokens[i]);
        }
      }
    }

    if (retryTokens.length === 0) break;
    await sleep(300 * attempt);
  }

  await logRef.set({
    eventKey: req.eventKey,
    recipientUid: req.recipientUid,
    recipientRole: req.recipientRole,
    sent,
    prunedTokens,
    status: 'dispatched',
    createdAt: FieldValue.serverTimestamp(),
  });

  return { sent, prunedTokens };
}
