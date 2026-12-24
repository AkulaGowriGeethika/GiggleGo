import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AuditLog,
  AvatarKey,
  BOOTSTRAPPED_ADMIN_EMAIL,
  ChildLink,
  ChildProfile,
  getAgeGroupFromAge,
  GiftOrder,
  ManagementMode,
  Mission,
  OrderStatus,
  PairingCode,
  ParentNotification,
  Product,
  ProofPhoto,
  RestrictionPolicy,
  SUBSCRIPTION_PLANS,
  Subscription,
  SupportTicket,
  TaskSubmission,
  UsageLog,
  UserAccount,
  UserRole,
  WalletLedgerEntry,
} from '../types/gigglego';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { INITIAL_MISSIONS, INITIAL_PRODUCTS } from './seedData';

function todayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeShortId(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${Date.now().toString(36)}_${rand[0].toString(36)}${rand[1].toString(36).slice(0, 4)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '',
  );
}

function makePairingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function isBootstrappedAdminEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  return Boolean(email && emailVerified && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase());
}

export async function writeAuditLog(
  actorRole: UserRole,
  action: string,
  targetPath: string,
  summary: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = makeShortId('log');
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorUid: user.uid,
      actorRole,
      action: action.slice(0, 80),
      targetPath: targetPath.slice(0, 160),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: do not block user workflow if audit log write fails
  }
}

export async function ensureUserAccount(desiredRole: UserRole): Promise<UserAccount | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const emailIsAdmin = isBootstrappedAdminEmail(user.email, user.emailVerified);
    const effectiveRole: UserRole =
      desiredRole === 'ADMIN' && emailIsAdmin ? 'ADMIN' : desiredRole === 'CHILD' ? 'CHILD' : 'PARENT';

    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'GiggleGo User').slice(0, 80);
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        role: effectiveRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (user.email) {
        await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
          email: user.email.slice(0, 160),
          consentAcceptedAt: serverTimestamp(),
        });
      }
      return { uid: user.uid, displayName, role: effectiveRole };
    }
    return snap.data() as UserAccount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function checkIsAdmin(uid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) return false;
  if (isBootstrappedAdminEmail(user.email, user.emailVerified)) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---------------- PARENT OPERATIONS ----------------

export async function listChildren(parentId: string): Promise<ChildProfile[]> {
  const path = `families/${parentId}/children`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    return snap.docs.map((d) => d.data() as ChildProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createChildProfile(
  parentId: string,
  input: {
    name: string;
    age: number;
    avatarKey: AvatarKey;
    interests: string[];
    deviceName: string;
    managementMode: ManagementMode;
    dailyScreenLimitMins: number;
    consentGranted: boolean;
  },
): Promise<ChildProfile> {
  const childId = makeShortId('kid');
  const ageGroup = getAgeGroupFromAge(input.age);
  const childPath = `families/${parentId}/children/${childId}`;
  const policyPath = `${childPath}/policies/current`;
  const usagePath = `${childPath}/usageLogs/${todayDateKey()}`;

  try {
    const batch = writeBatch(db);
    const childData = {
      childId,
      parentId,
      name: input.name.trim().slice(0, 60),
      age: input.age,
      ageGroup,
      avatarKey: input.avatarKey,
      interests: input.interests.slice(0, 8),
      pairedChildUid: '',
      deviceName: (input.deviceName || 'Android Device').slice(0, 80),
      managementMode: input.managementMode,
      usageAccessGranted: false,
      consentGranted: input.consentGranted,
      coinBalance: 0,
      pendingCoins: 0,
      redeemedCoins: 0,
      streakDays: 0,
      xpPoints: 0,
      dailyScreenLimitMins: input.dailyScreenLimitMins,
      paused: false,
      pauseReason: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, childPath), childData);
    batch.set(doc(db, policyPath), {
      dailyScreenLimitMins: input.dailyScreenLimitMins,
      bedtimeStart: '21:00',
      bedtimeEnd: '07:00',
      studyScheduleEnabled: true,
      studyStart: '16:00',
      studyEnd: '18:00',
      allowedApps: ['GiggleGo Kids', 'Phone Calls', 'E-Book Reader'],
      restrictedApps: ['Short Video Apps', 'Social Feeds', 'Arcade Games'],
      emergencyExceptionActive: false,
      paused: false,
      policyVersion: 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, usagePath), {
      dateKey: todayDateKey(),
      totalMinutes: 42,
      educationalMinutes: 24,
      entertainmentMinutes: 18,
      offlineMissionMinutes: 35,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog('PARENT', 'CHILD_CREATED', childPath, `Created child profile ${input.name} (age ${input.age})`);
    return childData as unknown as ChildProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, childPath);
  }
}

export async function updateChildProfile(
  parentId: string,
  childId: string,
  updates: Partial<Pick<ChildProfile, 'name' | 'age' | 'avatarKey' | 'interests' | 'deviceName' | 'managementMode' | 'usageAccessGranted' | 'dailyScreenLimitMins' | 'paused' | 'pauseReason'>>,
): Promise<void> {
  const path = `families/${parentId}/children/${childId}`;
  try {
    const payload: Record<string, unknown> = {
      ...updates,
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.age === 'number') {
      payload.ageGroup = getAgeGroupFromAge(updates.age);
    }
    await updateDoc(doc(db, path), payload);
    await writeAuditLog('PARENT', 'CHILD_UPDATED', path, `Updated child profile ${childId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function generatePairingCode(parentId: string, childId: string, childName: string): Promise<PairingCode> {
  const code = makePairingCode();
  const path = `pairings/${code}`;
  const expires = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  try {
    await setDoc(doc(db, path), {
      code,
      parentId,
      childId,
      childName: childName.slice(0, 60),
      used: false,
      usedByChildUid: '',
      expiresAt: expires,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog('PARENT', 'PAIRING_CODE_ISSUED', path, `Issued pairing code for ${childName}`);
    return {
      code,
      parentId,
      childId,
      childName,
      used: false,
      usedByChildUid: '',
      expiresAt: expires,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listActivePairingCodes(parentId: string): Promise<PairingCode[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'pairings'), where('parentId', '==', parentId), limit(25)),
    );
    return snap.docs.map((d) => d.data() as PairingCode);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pairings');
  }
}

export async function revokeChildDeviceLink(parentId: string, childId: string, pairedChildUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    if (pairedChildUid) {
      batch.delete(doc(db, 'childLinks', pairedChildUid));
    }
    batch.update(doc(db, `families/${parentId}/children/${childId}`), {
      pairedChildUid: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog('PARENT', 'DEVICE_UNLINKED', `families/${parentId}/children/${childId}`, `Revoked device link`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${parentId}/children/${childId}`);
  }
}

export async function getRestrictionPolicy(parentId: string, childId: string): Promise<RestrictionPolicy | null> {
  const path = `families/${parentId}/children/${childId}/policies/current`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as RestrictionPolicy) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveRestrictionPolicy(
  parentId: string,
  childId: string,
  policy: Omit<RestrictionPolicy, 'policyVersion' | 'updatedAt'>,
  currentVersion: number,
): Promise<RestrictionPolicy> {
  const path = `families/${parentId}/children/${childId}/policies/current`;
  const nextVersion = Math.max(1, currentVersion + 1);
  try {
    await setDoc(doc(db, path), {
      ...policy,
      policyVersion: nextVersion,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, `families/${parentId}/children/${childId}`), {
      dailyScreenLimitMins: policy.dailyScreenLimitMins,
      paused: policy.paused,
      pauseReason: policy.paused ? 'Temporarily paused by parent' : '',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'PARENT',
      'POLICY_UPDATED',
      path,
      `Synced restriction policy v${nextVersion} (limit ${policy.dailyScreenLimitMins}m, paused=${policy.paused})`,
    );
    return { ...policy, policyVersion: nextVersion };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listUsageLogs(parentId: string, childId: string): Promise<UsageLog[]> {
  const path = `families/${parentId}/children/${childId}/usageLogs`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('dateKey', 'desc'), limit(14)));
    return snap.docs.map((d) => d.data() as UsageLog).reverse();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordUsageLog(
  parentId: string,
  childId: string,
  log: Omit<UsageLog, 'updatedAt'>,
): Promise<void> {
  const path = `families/${parentId}/children/${childId}/usageLogs/${log.dateKey}`;
  try {
    await setDoc(doc(db, path), {
      ...log,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listSubmissions(parentId: string, childId: string): Promise<TaskSubmission[]> {
  const path = `families/${parentId}/children/${childId}/submissions`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as TaskSubmission);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getProofPhoto(parentId: string, childId: string, submissionId: string): Promise<ProofPhoto | null> {
  const path = `families/${parentId}/children/${childId}/proofs/${submissionId}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as ProofPhoto) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteProofPhoto(parentId: string, childId: string, submissionId: string): Promise<void> {
  const path = `families/${parentId}/children/${childId}/proofs/${submissionId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog('PARENT', 'PROOF_PHOTO_DELETED', path, `Deleted proof photo for privacy compliance`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function reviewSubmissionAtomic(
  parentId: string,
  childId: string,
  submissionId: string,
  decision: 'APPROVED' | 'REJECTED',
  parentFeedback: string,
): Promise<void> {
  const subRef = doc(db, `families/${parentId}/children/${childId}/submissions/${submissionId}`);
  const childRef = doc(db, `families/${parentId}/children/${childId}`);
  const ledgerRef = doc(db, `families/${parentId}/children/${childId}/walletLedger/led_${submissionId}`);

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      const childSnap = await tx.get(childRef);
      if (!subSnap.exists() || !childSnap.exists()) {
        throw new Error('Submission or child profile not found.');
      }
      const sub = subSnap.data() as TaskSubmission;
      const child = childSnap.data() as ChildProfile;

      if (sub.status !== 'PENDING') {
        throw new Error('This submission has already been reviewed.');
      }

      tx.update(subRef, {
        status: decision,
        parentFeedback: parentFeedback.trim().slice(0, 300),
        reviewedBy: parentId,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (decision === 'APPROVED') {
        const ledgerSnap = await tx.get(ledgerRef);
        if (ledgerSnap.exists()) {
          throw new Error('Reward already credited for this submission.');
        }
        const nextBalance = child.coinBalance + sub.rewardCoins;
        tx.update(childRef, {
          coinBalance: nextBalance,
          xpPoints: child.xpPoints + sub.rewardCoins * 2,
          streakDays: child.streakDays + 1,
          updatedAt: serverTimestamp(),
        });
        tx.set(ledgerRef, {
          entryId: `led_${submissionId}`,
          parentId,
          childId,
          type: 'MISSION_REWARD',
          amount: sub.rewardCoins,
          balanceAfter: nextBalance,
          referenceId: submissionId,
          note: `Approved: ${sub.missionTitle}`.slice(0, 200),
          createdBy: parentId,
          createdAt: serverTimestamp(),
        });
      }
    });

    await writeAuditLog(
      'PARENT',
      `SUBMISSION_${decision}`,
      `families/${parentId}/children/${childId}/submissions/${submissionId}`,
      `${decision} submission ${submissionId}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${parentId}/children/${childId}/submissions/${submissionId}`);
  }
}

export async function awardParentBonusCoins(
  parentId: string,
  childId: string,
  amount: number,
  note: string,
): Promise<void> {
  const cleanAmount = Math.round(amount);
  if (cleanAmount < 5 || cleanAmount > 500) {
    throw new Error('Bonus amount must be between 5 and 500 GiggleCoins.');
  }
  const entryId = makeShortId('bonus');
  const childRef = doc(db, `families/${parentId}/children/${childId}`);
  const ledgerRef = doc(db, `families/${parentId}/children/${childId}/walletLedger/${entryId}`);

  try {
    await runTransaction(db, async (tx) => {
      const childSnap = await tx.get(childRef);
      if (!childSnap.exists()) throw new Error('Child profile not found.');
      const child = childSnap.data() as ChildProfile;
      const nextBalance = child.coinBalance + cleanAmount;
      tx.update(childRef, {
        coinBalance: nextBalance,
        updatedAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        entryId,
        parentId,
        childId,
        type: 'PARENT_BONUS',
        amount: cleanAmount,
        balanceAfter: nextBalance,
        referenceId: entryId,
        note: (note.trim() || 'Parent encouragement bonus').slice(0, 200),
        createdBy: parentId,
        createdAt: serverTimestamp(),
      });
    });
    await writeAuditLog('PARENT', 'BONUS_COINS_AWARDED', childRef.path, `Awarded +${cleanAmount} coins`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, childRef.path);
  }
}

export async function listWalletLedger(parentId: string, childId: string): Promise<WalletLedgerEntry[]> {
  const path = `families/${parentId}/children/${childId}/walletLedger`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((d) => d.data() as WalletLedgerEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getSubscription(parentId: string): Promise<Subscription | null> {
  const path = `families/${parentId}/subscriptions/current`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as Subscription) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateSubscriptionPlan(
  parentId: string,
  planId: Subscription['planId'],
): Promise<Subscription> {
  const plan = SUBSCRIPTION_PLANS.find((p) => p.planId === planId);
  if (!plan) throw new Error('Invalid subscription plan.');
  const path = `families/${parentId}/subscriptions/current`;
  const renewal = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const data = {
    parentId,
    planId: plan.planId,
    planName: plan.planName,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    monthlyCoinAllowance: plan.monthlyCoinAllowance,
    status: 'ACTIVE' as const,
    billingProviderStatus: 'External payment gateway not configured',
    nextRenewalDate: renewal,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, path), data);
    await writeAuditLog('PARENT', 'SUBSCRIPTION_CHANGED', path, `Selected plan ${plan.planName}`);
    return data as unknown as Subscription;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listParentNotifications(parentId: string): Promise<ParentNotification[]> {
  const path = `families/${parentId}/notifications`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(25)));
    return snap.docs.map((d) => d.data() as ParentNotification);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(parentId: string, notificationId: string): Promise<void> {
  const path = `families/${parentId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, path), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listOrdersForParent(parentId: string): Promise<GiftOrder[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), where('parentId', '==', parentId), limit(50)),
    );
    return snap.docs
      .map((d) => d.data() as GiftOrder)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function listOrdersForChild(childUid: string): Promise<GiftOrder[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), where('childUid', '==', childUid), limit(30)),
    );
    return snap.docs
      .map((d) => d.data() as GiftOrder)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function reviewGiftOrderAtomic(
  parentId: string,
  orderId: string,
  decision: 'PARENT_APPROVED' | 'PARENT_REJECTED',
  parentNote: string,
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const order = orderSnap.data() as GiftOrder;
      if (order.parentId !== parentId) throw new Error('Unauthorized order access.');
      if (order.status !== 'REQUESTED_BY_CHILD') throw new Error('Order already processed.');

      if (decision === 'PARENT_REJECTED') {
        tx.update(orderRef, {
          status: 'PARENT_REJECTED',
          parentNote: parentNote.trim().slice(0, 240),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const childRef = doc(db, `families/${parentId}/children/${order.childId}`);
      const productRef = doc(db, 'products', order.productId);
      const ledgerRef = doc(db, `families/${parentId}/children/${order.childId}/walletLedger/led_ord_${orderId}`);

      const [childSnap, productSnap] = await Promise.all([tx.get(childRef), tx.get(productRef)]);
      if (!childSnap.exists()) throw new Error('Child profile not found.');
      if (!productSnap.exists()) throw new Error('Product no longer exists.');

      const child = childSnap.data() as ChildProfile;
      const product = productSnap.data() as Product;

      if (child.coinBalance < order.priceCoins) {
        throw new Error(`Not enough GiggleCoins (${child.coinBalance} available, ${order.priceCoins} required).`);
      }
      if (product.stockQuantity < 1) {
        throw new Error('This gift is currently out of stock.');
      }

      const nextBalance = child.coinBalance - order.priceCoins;
      tx.update(orderRef, {
        status: 'PARENT_APPROVED',
        parentNote: parentNote.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      tx.update(childRef, {
        coinBalance: nextBalance,
        redeemedCoins: child.redeemedCoins + order.priceCoins,
        updatedAt: serverTimestamp(),
      });
      tx.update(productRef, {
        stockQuantity: product.stockQuantity - 1,
        reservedQuantity: product.reservedQuantity + 1,
        updatedAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        entryId: `led_ord_${orderId}`,
        parentId,
        childId: order.childId,
        type: 'REDEMPTION_DEBIT',
        amount: -order.priceCoins,
        balanceAfter: nextBalance,
        referenceId: orderId,
        note: `Redeemed: ${order.productName}`.slice(0, 200),
        createdBy: parentId,
        createdAt: serverTimestamp(),
      });
    });

    await writeAuditLog('PARENT', `ORDER_${decision}`, `orders/${orderId}`, `${decision} gift redemption ${orderId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function createSupportTicket(parentId: string, subject: string, message: string): Promise<void> {
  const ticketId = makeShortId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', ticketId), {
      ticketId,
      parentId,
      subject: subject.trim().slice(0, 120),
      message: message.trim().slice(0, 600),
      status: 'OPEN',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('PARENT', 'SUPPORT_TICKET_CREATED', `supportTickets/${ticketId}`, subject.slice(0, 120));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ticketId}`);
  }
}

export async function listParentSupportTickets(parentId: string): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets'), where('parentId', '==', parentId), limit(20)),
    );
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

// ---------------- CHILD OPERATIONS ----------------

export async function getChildLinkForUid(childUid: string): Promise<ChildLink | null> {
  const path = `childLinks/${childUid}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as ChildLink) : null;
  } catch {
    return null;
  }
}

export async function claimPairingCodeAtomic(childUid: string, rawCode: string): Promise<ChildLink> {
  const code = rawCode.trim().toUpperCase();
  const pairingRef = doc(db, 'pairings', code);
  const childLinkRef = doc(db, 'childLinks', childUid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const pairingSnap = await tx.get(pairingRef);
      if (!pairingSnap.exists()) {
        throw new Error('Pairing code not found. Ask your parent for a valid code.');
      }
      const pairing = pairingSnap.data() as PairingCode;
      if (pairing.used) {
        throw new Error('This pairing code has already been used.');
      }
      if (pairing.expiresAt && pairing.expiresAt.toMillis() < Date.now()) {
        throw new Error('This pairing code has expired. Ask your parent for a new one.');
      }

      const childRef = doc(db, `families/${pairing.parentId}/children/${pairing.childId}`);
      tx.update(pairingRef, {
        used: true,
        usedByChildUid: childUid,
      });
      tx.set(childLinkRef, {
        childUid,
        parentId: pairing.parentId,
        childId: pairing.childId,
        pairingCode: code,
        pairedAt: serverTimestamp(),
      });
      tx.update(childRef, {
        pairedChildUid: childUid,
        updatedAt: serverTimestamp(),
      });

      return {
        childUid,
        parentId: pairing.parentId,
        childId: pairing.childId,
        pairingCode: code,
      } as ChildLink;
    });

    await ensureUserAccount('CHILD');
    await writeAuditLog('CHILD', 'DEVICE_PAIRED', `childLinks/${childUid}`, `Paired using code ${code}`);
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `pairings/${code}`);
  }
}

export async function getChildProfile(parentId: string, childId: string): Promise<ChildProfile | null> {
  const path = `families/${parentId}/children/${childId}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as ChildProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateChildAvatar(parentId: string, childId: string, avatarKey: AvatarKey): Promise<void> {
  const path = `families/${parentId}/children/${childId}`;
  try {
    await updateDoc(doc(db, path), {
      avatarKey,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitMissionProof(input: {
  parentId: string;
  childId: string;
  childName: string;
  childUid: string;
  mission: Mission;
  proofNote: string;
  photo?: { dataUrl: string; mimeType: 'image/jpeg' | 'image/webp' } | null;
}): Promise<string> {
  const dateKey = todayDateKey();
  const safeMission = input.mission.missionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const safeChild = input.childId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const submissionId = `sub_${safeChild}_${safeMission}_${dateKey}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const subPath = `families/${input.parentId}/children/${input.childId}/submissions/${submissionId}`;

  try {
    const existingSnap = await getDoc(doc(db, subPath));
    if (existingSnap.exists()) {
      throw new Error('You already sent proof for this mission today!');
    }

    const batch = writeBatch(db);
    batch.set(doc(db, subPath), {
      submissionId,
      parentId: input.parentId,
      childId: input.childId,
      childName: input.childName.slice(0, 60),
      childUid: input.childUid,
      missionId: input.mission.missionId,
      missionTitle: input.mission.title.slice(0, 100),
      missionCategory: input.mission.category,
      rewardCoins: input.mission.rewardCoins,
      proofType: input.mission.proofType,
      proofNote: input.proofNote.trim().slice(0, 500),
      hasPhoto: Boolean(input.photo),
      status: 'PENDING',
      parentFeedback: '',
      reviewedBy: '',
      idempotencyKey: `${input.childId}_${input.mission.missionId}_${dateKey}`.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.photo) {
      batch.set(doc(db, `families/${input.parentId}/children/${input.childId}/proofs/${submissionId}`), {
        submissionId,
        parentId: input.parentId,
        childId: input.childId,
        childUid: input.childUid,
        mimeType: input.photo.mimeType,
        dataUrl: input.photo.dataUrl,
        createdAt: serverTimestamp(),
      });
    }

    const notifId = makeShortId('ntf');
    batch.set(doc(db, `families/${input.parentId}/notifications/${notifId}`), {
      notificationId: notifId,
      parentId: input.parentId,
      title: `${input.childName} submitted a mission`,
      body: `"${input.mission.title}" is waiting for your approval (+${input.mission.rewardCoins} coins).`.slice(0, 300),
      kind: 'SUBMISSION',
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog('CHILD', 'SUBMISSION_CREATED', subPath, `Submitted proof for ${input.mission.title}`);
    return submissionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, subPath);
  }
}

export async function requestGiftRedemption(input: {
  parentId: string;
  childId: string;
  childName: string;
  childUid: string;
  product: Product;
}): Promise<string> {
  if (input.product.stockQuantity < 1) {
    throw new Error('This gift is currently out of stock.');
  }
  const orderId = makeShortId('ord');
  const orderPath = `orders/${orderId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, orderPath), {
      orderId,
      parentId: input.parentId,
      childId: input.childId,
      childName: input.childName.slice(0, 60),
      childUid: input.childUid,
      productId: input.product.productId,
      productName: input.product.name.slice(0, 100),
      priceCoins: input.product.priceCoins,
      status: 'REQUESTED_BY_CHILD',
      parentNote: '',
      courierName: '',
      trackingNumber: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifId = makeShortId('ntf');
    batch.set(doc(db, `families/${input.parentId}/notifications/${notifId}`), {
      notificationId: notifId,
      parentId: input.parentId,
      title: `${input.childName} requested a gift`,
      body: `${input.product.name} (${input.product.priceCoins} GiggleCoins) needs parent approval.`.slice(0, 300),
      kind: 'REDEMPTION',
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog('CHILD', 'GIFT_REQUESTED', orderPath, `Requested ${input.product.name}`);
    return orderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, orderPath);
  }
}

// ---------------- SHARED CATALOG ----------------

export async function listMissions(): Promise<Mission[]> {
  try {
    const snap = await getDocs(query(collection(db, 'missions'), limit(100)));
    return snap.docs.map((d) => d.data() as Mission);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'missions');
  }
}

export async function listProducts(): Promise<Product[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(100)));
    return snap.docs.map((d) => d.data() as Product);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

// ---------------- ADMIN OPERATIONS ----------------

export async function seedInitialCatalogAsAdmin(): Promise<{ missionsAdded: number; productsAdded: number }> {
  try {
    const batch = writeBatch(db);
    let missionsAdded = 0;
    let productsAdded = 0;

    for (const m of INITIAL_MISSIONS) {
      const mRef = doc(db, 'missions', m.missionId);
      const snap = await getDoc(mRef);
      if (!snap.exists()) {
        batch.set(mRef, {
          ...m,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        missionsAdded += 1;
      }
    }

    for (const p of INITIAL_PRODUCTS) {
      const pRef = doc(db, 'products', p.productId);
      const snap = await getDoc(pRef);
      if (!snap.exists()) {
        batch.set(pRef, {
          ...p,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        productsAdded += 1;
      }
    }

    if (missionsAdded > 0 || productsAdded > 0) {
      await batch.commit();
      await writeAuditLog(
        'ADMIN',
        'CATALOG_SEEDED',
        'missions,products',
        `Seeded ${missionsAdded} missions and ${productsAdded} marketplace products`,
      );
    }

    return { missionsAdded, productsAdded };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'missions/products');
  }
}

export async function upsertMissionAsAdmin(
  mission: Omit<Mission, 'missionId' | 'createdAt' | 'updatedAt'>,
  existingMissionId?: string,
): Promise<void> {
  const missionId = existingMissionId || makeShortId('mis');
  const ref = doc(db, 'missions', missionId);
  try {
    if (existingMissionId) {
      await updateDoc(ref, {
        ...mission,
        missionId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...mission,
        missionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog('ADMIN', existingMissionId ? 'MISSION_UPDATED' : 'MISSION_CREATED', `missions/${missionId}`, mission.title);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `missions/${missionId}`);
  }
}

export async function upsertProductAsAdmin(
  product: Omit<Product, 'productId' | 'reservedQuantity' | 'createdAt' | 'updatedAt'>,
  existingProduct?: Product,
): Promise<void> {
  const productId = existingProduct?.productId || makeShortId('prod');
  const ref = doc(db, 'products', productId);
  try {
    if (existingProduct) {
      await updateDoc(ref, {
        ...product,
        productId,
        reservedQuantity: existingProduct.reservedQuantity,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...product,
        productId,
        reservedQuantity: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog('ADMIN', existingProduct ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', `products/${productId}`, product.name);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${productId}`);
  }
}

export async function listAllOrdersAsAdmin(): Promise<GiftOrder[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(100)));
    return snap.docs
      .map((d) => d.data() as GiftOrder)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function updateOrderFulfillmentAsAdmin(
  orderId: string,
  status: Extract<OrderStatus, 'PACKING' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED_REFUNDED'>,
  courierName: string,
  trackingNumber: string,
  note: string,
): Promise<void> {
  const ref = doc(db, 'orders', orderId);
  try {
    await updateDoc(ref, {
      status,
      courierName: courierName.trim().slice(0, 80),
      trackingNumber: trackingNumber.trim().slice(0, 80),
      parentNote: note.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('ADMIN', 'ORDER_FULFILLMENT_UPDATED', `orders/${orderId}`, `Moved order to ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function refundOrderAtomicAsAdmin(order: GiftOrder, reason: string): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Admin session required.');
  const orderRef = doc(db, 'orders', order.orderId);
  const childRef = doc(db, `families/${order.parentId}/children/${order.childId}`);
  const productRef = doc(db, 'products', order.productId);
  const ledgerRef = doc(db, `families/${order.parentId}/children/${order.childId}/walletLedger/ref_${order.orderId}`);

  try {
    await runTransaction(db, async (tx) => {
      const [orderSnap, childSnap, productSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(childRef),
        tx.get(productRef),
      ]);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const currentOrder = orderSnap.data() as GiftOrder;
      if (currentOrder.status === 'CANCELLED_REFUNDED') {
        throw new Error('Order already refunded.');
      }

      tx.update(orderRef, {
        status: 'CANCELLED_REFUNDED',
        parentNote: reason.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });

      if (childSnap.exists()) {
        const child = childSnap.data() as ChildProfile;
        const nextBalance = child.coinBalance + order.priceCoins;
        tx.update(childRef, {
          coinBalance: nextBalance,
          redeemedCoins: Math.max(0, child.redeemedCoins - order.priceCoins),
          updatedAt: serverTimestamp(),
        });
        tx.set(ledgerRef, {
          entryId: `ref_${order.orderId}`,
          parentId: order.parentId,
          childId: order.childId,
          type: 'REDEMPTION_REFUND',
          amount: order.priceCoins,
          balanceAfter: nextBalance,
          referenceId: order.orderId,
          note: `Refund: ${order.productName}`.slice(0, 200),
          createdBy: adminUid,
          createdAt: serverTimestamp(),
        });
      }

      if (productSnap.exists()) {
        const product = productSnap.data() as Product;
        tx.update(productRef, {
          stockQuantity: product.stockQuantity + 1,
          reservedQuantity: Math.max(0, product.reservedQuantity - 1),
          updatedAt: serverTimestamp(),
        });
      }
    });
    await writeAuditLog('ADMIN', 'ORDER_REFUNDED', `orders/${order.orderId}`, `Refunded ${order.priceCoins} coins`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${order.orderId}`);
  }
}

export async function listAuditLogsAsAdmin(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)));
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export async function listAllSupportTicketsAsAdmin(): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function replySupportTicketAsAdmin(
  ticketId: string,
  status: SupportTicket['status'],
  adminReply: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      adminReply: adminReply.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('ADMIN', 'TICKET_UPDATED', `supportTickets/${ticketId}`, `Marked ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}
