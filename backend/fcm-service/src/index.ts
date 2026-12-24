import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'crypto';
import { z } from 'zod';
import { adminDb, dispatchPushNotification } from './notificationService.js';

const app = express();
app.use(express.json({ limit: '64kb' }));

// Simple per-IP in-memory rate limiter (replace with Redis/Cloud Armor at high scale)
const hitCounts = new Map<string, { count: number; resetAt: number }>();
app.use((req: Request, res: Response, next: NextFunction) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = hitCounts.get(key);
  if (!entry || entry.resetAt < now) {
    hitCounts.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  entry.count += 1;
  if (entry.count > 60) {
    return res.status(429).json({ error: 'Too many requests' });
  }
  next();
});

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

interface AuthedRequest extends Request {
  uid?: string;
  email?: string;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Bearer ID token.' });
  }
  try {
    const decoded = await getAuth().verifyIdToken(header.slice(7));
    req.uid = decoded.uid;
    req.email = decoded.email;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired ID token.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'gigglego-fcm-service' });
});

const tokenRegisterSchema = z.object({
  token: z.string().min(20).max(4096),
  appId: z.enum(['com.gigglego.kids', 'com.gigglego.parent']),
  platform: z.enum(['ANDROID', 'WEB']).default('ANDROID'),
});

function tokenDocId(token: string): string {
  return 'tok_' + createHash('sha256').update(token).digest('hex').slice(0, 24);
}

app.post('/api/tokens/register', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = tokenRegisterSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid token payload.' });

  const uid = req.uid!;
  const derivedRole = parsed.data.appId === 'com.gigglego.kids' ? 'CHILD' : 'PARENT';
  const userSnap = await adminDb.doc(`users/${uid}`).get();
  const storedRole = userSnap.data()?.role;
  if (storedRole && storedRole !== derivedRole && storedRole !== 'ADMIN') {
    return res.status(403).json({ error: 'Token role does not match authenticated account role.' });
  }

  const tokenId = tokenDocId(parsed.data.token);
  await adminDb.doc(`users/${uid}/deviceTokens/${tokenId}`).set({
    tokenId,
    uid,
    token: parsed.data.token,
    role: derivedRole,
    appId: parsed.data.appId,
    platform: parsed.data.platform,
    active: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
  res.json({ tokenId, active: true });
});

const tokenDeactivateSchema = z.object({
  token: z.string().min(20).max(4096),
});

app.post('/api/tokens/deactivate', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = tokenDeactivateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid token payload.' });
  const tokenId = tokenDocId(parsed.data.token);
  await adminDb.doc(`users/${req.uid!}/deviceTokens/${tokenId}`).set(
    { active: false, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  res.json({ tokenId, active: false });
});

const dispatchSchema = z.object({
  eventKey: z.string().min(4).max(128),
  recipientUid: z.string().min(4).max(128),
  recipientRole: z.enum(['CHILD', 'PARENT', 'ADMIN']),
  kind: z.string().min(2).max(40),
  title: z.string().min(2).max(100),
  body: z.string().min(2).max(300),
  lockScreenSummary: z.string().min(2).max(140),
  deepLink: z.string().min(4).max(140),
  channelId: z.string().min(4).max(80),
  urgent: z.boolean().optional(),
});

/**
 * Protected dispatch endpoint. Strictly verifies caller authority:
 * - Admins may dispatch to any valid role.
 * - Parents may ONLY dispatch to a child UID linked to their family.
 * - Children may ONLY dispatch to their own linked parent UID for SUBMISSION/REDEMPTION events.
 * Devices can never target arbitrary third-party UIDs or escalate roles.
 */
app.post('/api/notifications/dispatch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = dispatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid notification dispatch payload.' });

  const callerUid = req.uid!;
  const body = parsed.data;
  const adminSnap = await adminDb.doc(`admins/${callerUid}`).get();
  const isAdmin = adminSnap.exists;

  if (!isAdmin) {
    if (body.recipientRole === 'ADMIN') {
      return res.status(403).json({ error: 'Only backend jobs or admins may target admin alerts.' });
    }
    if (body.recipientRole === 'PARENT') {
      // Child can notify ONLY their own linked parent for submissions or gift requests
      const linkSnap = await adminDb.doc(`childLinks/${callerUid}`).get();
      if (
        !linkSnap.exists ||
        linkSnap.data()?.parentId !== body.recipientUid ||
        !['SUBMISSION', 'REDEMPTION'].includes(body.kind)
      ) {
        return res.status(403).json({ error: 'Not authorized to notify this parent account.' });
      }
    } else if (body.recipientRole === 'CHILD') {
      // Parent can notify ONLY a child currently paired under their own family
      const kidsSnap = await adminDb
        .collection(`families/${callerUid}/children`)
        .where('pairedChildUid', '==', body.recipientUid)
        .limit(1)
        .get();
      if (kidsSnap.empty) {
        return res.status(403).json({ error: 'Not authorized to notify this child account.' });
      }
    }
  }

  try {
    const result = await dispatchPushNotification(body);
    res.json(result);
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'Notification dispatch failed.' });
  }
});

const port = Number(process.env.PORT || 8080);
app.listen(port, () => {
  console.log(`GiggleGo FCM service listening on port ${port}`);
});
