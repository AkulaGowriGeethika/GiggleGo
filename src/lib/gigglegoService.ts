import {
  collection,
  collectionGroup,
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
  AdminNotification,
  AdminNotificationKind,
  AgeGroup,
  AssignedTask,
  AssignedTaskPriority,
  AssignedTaskStatus,
  AuditLog,
  AvatarKey,
  BOOTSTRAPPED_ADMIN_EMAIL,
  ChildLink,
  ChildNotification,
  ChildProfile,
  CreditTransaction,
  DeviceToken,
  getAgeGroupFromAge,
  GiftOrder,
  InterruptionEvent,
  ManagementMode,
  Mission,
  NotificationPreferences,
  OrderStatus,
  PairingCode,
  ParentNotification,
  PlanId,
  Product,
  ProofPhoto,
  RestrictionPolicy,
  RewardType,
  SUBSCRIPTION_PLANS,
  Subscription,
  SubscriptionPlanConfig,
  SupportTicket,
  TaskSubmission,
  UsageLog,
  UserAccount,
  UserRole,
  WalletLedgerEntry,
  WishlistItem,
} from '../types/gigglego';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { buildAgeAdaptiveChildNotification, DEFAULT_NOTIFICATION_PREFS } from './notifications';
import { DEFAULT_SUBSCRIPTION_PLANS, INITIAL_MISSIONS, INITIAL_PRODUCTS } from './seedData';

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
  // Enforce maxChildren from active subscription plan
  const [existingKids, currentSub, plans] = await Promise.all([
    listChildren(parentId),
    getSubscription(parentId),
    listSubscriptionPlans(),
  ]);
  const activePlan =
    plans.find((p) => p.planId === (currentSub?.planId ?? 'EXPLORER_FREE')) ??
    DEFAULT_SUBSCRIPTION_PLANS[0];
  const allowedChildren = currentSub?.maxChildren ?? activePlan.maxChildren;
  if (existingKids.length >= allowedChildren) {
    throw new Error(
      `Your ${currentSub?.planName ?? activePlan.planName} plan supports up to ${allowedChildren} child profile${allowedChildren === 1 ? '' : 's'}. Upgrade your subscription to add more.`,
    );
  }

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
    if (policy.paused) {
      const kidSnap = await getDoc(doc(db, `families/${parentId}/children/${childId}`));
      if (kidSnap.exists()) {
        const kid = kidSnap.data() as ChildProfile;
        await emitChildNotification(parentId, childId, kid.ageGroup, { type: 'PAUSED' }, `paused_${childId}_v${nextVersion}`);
      }
    }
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

export async function listInterruptionEvents(
  parentId: string,
  childId: string,
): Promise<InterruptionEvent[]> {
  const path = `families/${parentId}/children/${childId}/interruptionEvents`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((d) => d.data() as InterruptionEvent);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordInterruptionEvent(
  parentId: string,
  childId: string,
  event: Omit<InterruptionEvent, 'eventId' | 'parentId' | 'childId' | 'createdAt'>,
): Promise<void> {
  const eventId = `int_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `families/${parentId}/children/${childId}/interruptionEvents/${eventId}`;
  try {
    await setDoc(doc(db, path), {
      ...event,
      eventId,
      parentId,
      childId,
      createdAt: serverTimestamp(),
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
    if (decision === 'APPROVED') {
      const [subSnapPre, subPlan, ledPre] = await Promise.all([
        getDoc(subRef),
        getSubscription(parentId),
        listWalletLedger(parentId, childId).catch(() => []),
      ]);
      if (subSnapPre.exists() && subPlan?.monthlyEarningLimit) {
        const subData = subSnapPre.data() as TaskSubmission;
        const { earnedThisCycle } = computeMonthlyCoinUsage(ledPre, subPlan.cycleStartDate);
        if (earnedThisCycle + subData.rewardCoins > subPlan.monthlyEarningLimit) {
          throw new Error(
            `Approving +${subData.rewardCoins} coins would exceed your ${subPlan.planName} monthly earning limit (${earnedThisCycle}/${subPlan.monthlyEarningLimit}). Upgrade your plan or wait for the next billing cycle.`,
          );
        }
      }
    }

    let approvedMeta: { ageGroup: AgeGroup; missionTitle: string; rewardCoins: number } | null = null;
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

      approvedMeta = {
        ageGroup: child.ageGroup,
        missionTitle: sub.missionTitle,
        rewardCoins: sub.rewardCoins,
      };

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

    if (approvedMeta) {
      const meta = approvedMeta as { ageGroup: AgeGroup; missionTitle: string; rewardCoins: number };
      // Sync matching parent-assigned task (if this submission came from an allotment)
      try {
        const asgSnap = await getDocs(
          query(
            collection(db, `families/${parentId}/children/${childId}/assignedTasks`),
            where('submissionId', '==', submissionId),
            limit(5),
          ),
        );
        for (const asgDoc of asgSnap.docs) {
          await updateDoc(asgDoc.ref, {
            status: decision === 'APPROVED' ? 'APPROVED' : 'ASSIGNED',
            submissionId: decision === 'APPROVED' ? submissionId : '',
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal: core submission approval and coin ledger already committed atomically
      }
      await emitChildNotification(
        parentId,
        childId,
        meta.ageGroup,
        decision === 'APPROVED'
          ? { type: 'APPROVED', missionTitle: meta.missionTitle, coins: meta.rewardCoins }
          : { type: 'REJECTED', missionTitle: meta.missionTitle, feedback: parentFeedback },
        `sub_${decision.toLowerCase()}_${submissionId}`,
      );
    }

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
    let bonusAgeGroup: AgeGroup | null = null;
    await runTransaction(db, async (tx) => {
      const childSnap = await tx.get(childRef);
      if (!childSnap.exists()) throw new Error('Child profile not found.');
      const child = childSnap.data() as ChildProfile;
      bonusAgeGroup = child.ageGroup;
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
    if (bonusAgeGroup) {
      await emitChildNotification(
        parentId,
        childId,
        bonusAgeGroup,
        { type: 'BONUS', coins: cleanAmount, note },
        `bonus_${entryId}`,
      );
    }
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

export async function listSubscriptionPlans(): Promise<SubscriptionPlanConfig[]> {
  try {
    const snap = await getDocs(query(collection(db, 'subscriptionPlans'), limit(10)));
    if (snap.empty) {
      return DEFAULT_SUBSCRIPTION_PLANS as SubscriptionPlanConfig[];
    }
    const order: Record<PlanId, number> = {
      EXPLORER_FREE: 0,
      FAMILY_PLUS: 1,
      FAMILY_PRO: 2,
    };
    return snap.docs
      .map((d) => d.data() as SubscriptionPlanConfig)
      .sort((a, b) => (order[a.planId] ?? 9) - (order[b.planId] ?? 9));
  } catch {
    return DEFAULT_SUBSCRIPTION_PLANS as SubscriptionPlanConfig[];
  }
}

export async function upsertSubscriptionPlanAsAdmin(
  plan: Omit<SubscriptionPlanConfig, 'updatedAt'>,
): Promise<void> {
  const path = `subscriptionPlans/${plan.planId}`;
  try {
    await setDoc(doc(db, path), {
      ...plan,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'ADMIN',
      'SUBSCRIPTION_PLAN_UPDATED',
      path,
      `Updated ${plan.planName}: $${plan.monthlyPriceUsd}/mo, allowance ${plan.monthlyCoinAllowance}, max ${plan.maxChildren} kids`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function getCycleDates(): { start: string; end: string } {
  const now = new Date();
  const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    start: now.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export async function updateSubscriptionPlan(
  parentId: string,
  planId: Subscription['planId'],
): Promise<Subscription> {
  const plans = await listSubscriptionPlans();
  const plan =
    plans.find((p) => p.planId === planId) ??
    SUBSCRIPTION_PLANS.find((p) => p.planId === planId);
  if (!plan) throw new Error('Invalid subscription plan.');

  const subPath = `families/${parentId}/subscriptions/current`;
  const txId = makeShortId('crtx');
  const txPath = `families/${parentId}/creditTransactions/${txId}`;
  const { start, end } = getCycleDates();

  const data = {
    parentId,
    planId: plan.planId,
    planName: plan.planName,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    monthlyCoinAllowance: plan.monthlyCoinAllowance,
    maxChildren: plan.maxChildren,
    monthlyEarningLimit: plan.monthlyEarningLimit,
    monthlyRedemptionLimit: plan.monthlyRedemptionLimit,
    allowanceUsed: 0,
    allowanceRemaining: plan.monthlyCoinAllowance,
    cycleStartDate: start,
    cycleEndDate: end,
    reportingLevel: plan.reportingLevel,
    premiumMissionsEnabled: plan.premiumMissionsEnabled,
    status: 'ACTIVE' as const,
    billingProviderStatus:
      plan.monthlyPriceUsd === 0
        ? 'No payment required (Free tier)'
        : 'Live billing unconfigured — Stripe/Play Billing keys needed',
    nextRenewalDate: end,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, subPath), data);
    batch.set(doc(db, txPath), {
      txId,
      parentId,
      type: 'PLAN_CHANGE',
      amount: plan.monthlyCoinAllowance,
      balanceAfter: plan.monthlyCoinAllowance,
      planId: plan.planId,
      referenceId: subPath,
      note: `Switched to ${plan.planName} · allowance set to ${plan.monthlyCoinAllowance} credits (${start}–${end})`.slice(0, 240),
      createdBy: auth.currentUser?.uid || parentId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog('PARENT', 'SUBSCRIPTION_CHANGED', subPath, `Selected plan ${plan.planName}`);
    return data as unknown as Subscription;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, subPath);
  }
}

export async function renewSubscriptionAllowance(parentId: string): Promise<Subscription> {
  const subRef = doc(db, `families/${parentId}/subscriptions/current`);
  const txId = makeShortId('crtx');
  const txRef = doc(db, `families/${parentId}/creditTransactions/${txId}`);
  const { start, end } = getCycleDates();

  try {
    let result: Subscription | null = null;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(subRef);
      if (!snap.exists()) throw new Error('No active subscription found.');
      const current = snap.data() as Subscription;
      const allowance = current.monthlyCoinAllowance ?? 0;

      const updatedFields = {
        allowanceUsed: 0,
        allowanceRemaining: allowance,
        cycleStartDate: start,
        cycleEndDate: end,
        nextRenewalDate: end,
        status: 'ACTIVE' as const,
        updatedAt: serverTimestamp(),
      };
      tx.update(subRef, updatedFields);
      tx.set(txRef, {
        txId,
        parentId,
        type: 'ALLOWANCE_RESET',
        amount: allowance,
        balanceAfter: allowance,
        planId: current.planId,
        referenceId: txId,
        note: `Monthly allowance cycle renewed (${start}–${end})`.slice(0, 240),
        createdBy: auth.currentUser?.uid || parentId,
        createdAt: serverTimestamp(),
      });
      result = {
        ...current,
        ...updatedFields,
      } as unknown as Subscription;
    });
    await writeAuditLog('PARENT', 'ALLOWANCE_RENEWED', subRef.path, `Renewed subscription credit cycle`);
    return result!;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, subRef.path);
  }
}

export async function grantAllowanceCreditToChild(
  parentId: string,
  childId: string,
  amount: number,
  note: string,
): Promise<void> {
  const cleanAmount = Math.round(amount);
  if (cleanAmount < 5 || cleanAmount > 500) {
    throw new Error('Grant amount must be between 5 and 500 credits.');
  }
  const subRef = doc(db, `families/${parentId}/subscriptions/current`);
  const childRef = doc(db, `families/${parentId}/children/${childId}`);
  const txId = makeShortId('crtx');
  const crTxRef = doc(db, `families/${parentId}/creditTransactions/${txId}`);
  const ledgerId = makeShortId('allow');
  const ledgerRef = doc(db, `families/${parentId}/children/${childId}/walletLedger/${ledgerId}`);

  try {
    let notifyAgeGroup: AgeGroup | null = null;
    await runTransaction(db, async (tx) => {
      const [subSnap, childSnap] = await Promise.all([tx.get(subRef), tx.get(childRef)]);
      if (!subSnap.exists()) {
        throw new Error('Select a subscription plan with a monthly reward allowance first.');
      }
      if (!childSnap.exists()) {
        throw new Error('Child profile not found.');
      }
      const sub = subSnap.data() as Subscription;
      const child = childSnap.data() as ChildProfile;
      const remaining = sub.allowanceRemaining ?? sub.monthlyCoinAllowance ?? 0;
      const used = sub.allowanceUsed ?? 0;

      if (remaining < cleanAmount) {
        throw new Error(
          `Insufficient subscription allowance (${remaining} remaining, ${cleanAmount} requested). Renew cycle or upgrade plan.`,
        );
      }

      const nextRemaining = remaining - cleanAmount;
      const nextUsed = used + cleanAmount;
      const nextChildBalance = child.coinBalance + cleanAmount;
      notifyAgeGroup = child.ageGroup;

      tx.update(subRef, {
        allowanceRemaining: nextRemaining,
        allowanceUsed: nextUsed,
        updatedAt: serverTimestamp(),
      });
      tx.set(crTxRef, {
        txId,
        parentId,
        type: 'ALLOWANCE_GRANTED',
        amount: -cleanAmount,
        balanceAfter: nextRemaining,
        planId: sub.planId,
        referenceId: childId,
        note: `Granted ${cleanAmount} credits to ${child.name}${note.trim() ? `: ${note.trim()}` : ''}`.slice(0, 240),
        createdBy: auth.currentUser?.uid || parentId,
        createdAt: serverTimestamp(),
      });
      tx.update(childRef, {
        coinBalance: nextChildBalance,
        updatedAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        entryId: ledgerId,
        parentId,
        childId,
        type: 'SUBSCRIPTION_ALLOWANCE',
        amount: cleanAmount,
        balanceAfter: nextChildBalance,
        referenceId: txId,
        note: (note.trim() || `Family plan allowance credit`).slice(0, 200),
        createdBy: auth.currentUser?.uid || parentId,
        createdAt: serverTimestamp(),
      });
    });

    if (notifyAgeGroup) {
      await emitChildNotification(
        parentId,
        childId,
        notifyAgeGroup,
        { type: 'BONUS', coins: cleanAmount, note: note.trim() || 'Family reward allowance' },
        `allow_${ledgerId}`,
      );
    }
    await writeAuditLog('PARENT', 'ALLOWANCE_GRANTED', crTxRef.path, `Granted ${cleanAmount} allowance credits to child ${childId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, crTxRef.path);
  }
}

export async function listCreditTransactions(parentId: string): Promise<CreditTransaction[]> {
  const path = `families/${parentId}/creditTransactions`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((d) => d.data() as CreditTransaction);
  } catch {
    return [];
  }
}

export async function listAllCreditTransactionsAsAdmin(): Promise<CreditTransaction[]> {
  try {
    const snap = await getDocs(query(collectionGroup(db, 'creditTransactions'), limit(80)));
    return snap.docs
      .map((d) => d.data() as CreditTransaction)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch {
    return [];
  }
}

export function computeMonthlyCoinUsage(
  ledger: WalletLedgerEntry[],
  cycleStartDate?: string,
): { earnedThisCycle: number; redeemedThisCycle: number; allowanceThisCycle: number } {
  const cutoffMs = cycleStartDate
    ? new Date(`${cycleStartDate}T00:00:00Z`).getTime()
    : Date.now() - 30 * 24 * 60 * 60 * 1000;

  let earnedThisCycle = 0;
  let redeemedThisCycle = 0;
  let allowanceThisCycle = 0;

  for (const entry of ledger) {
    const ms = entry.createdAt?.toMillis?.() ?? Date.now();
    if (ms < cutoffMs) continue;
    if (entry.type === 'MISSION_REWARD' || entry.type === 'PARENT_BONUS') {
      earnedThisCycle += Math.max(0, entry.amount);
    } else if (entry.type === 'SUBSCRIPTION_ALLOWANCE') {
      allowanceThisCycle += Math.max(0, entry.amount);
    } else if (entry.type === 'REDEMPTION_DEBIT') {
      redeemedThisCycle += Math.abs(entry.amount);
    } else if (entry.type === 'REDEMPTION_REFUND') {
      redeemedThisCycle = Math.max(0, redeemedThisCycle - Math.max(0, entry.amount));
    }
  }

  return { earnedThisCycle, redeemedThisCycle, allowanceThisCycle };
}

// ---------------- CHILD WISHLIST ----------------

export async function listWishlist(parentId: string, childId: string): Promise<WishlistItem[]> {
  const path = `families/${parentId}/children/${childId}/wishlist`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as WishlistItem);
  } catch {
    return [];
  }
}

export async function toggleWishlistItem(
  parentId: string,
  childId: string,
  productId: string,
  shouldAdd: boolean,
): Promise<void> {
  const safeProd = productId.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `families/${parentId}/children/${childId}/wishlist/${safeProd}`;
  try {
    if (shouldAdd) {
      await setDoc(doc(db, path), {
        productId: safeProd,
        parentId,
        childId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, path));
    }
  } catch (err) {
    handleFirestoreError(err, shouldAdd ? OperationType.CREATE : OperationType.DELETE, path);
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
    let notifyMeta: {
      childId: string;
      ageGroup: AgeGroup;
      productName: string;
      nextStock: number;
    } | null = null;
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const order = orderSnap.data() as GiftOrder;
      if (order.parentId !== parentId) throw new Error('Unauthorized order access.');
      if (order.status !== 'REQUESTED_BY_CHILD') throw new Error('Order already processed.');

      const childRef = doc(db, `families/${parentId}/children/${order.childId}`);
      if (decision === 'PARENT_REJECTED') {
        const cSnap = await tx.get(childRef);
        tx.update(orderRef, {
          status: 'PARENT_REJECTED',
          parentNote: parentNote.trim().slice(0, 240),
          updatedAt: serverTimestamp(),
        });
        if (cSnap.exists()) {
          const c = cSnap.data() as ChildProfile;
          notifyMeta = { childId: order.childId, ageGroup: c.ageGroup, productName: order.productName, nextStock: 999 };
        }
        return;
      }

      const productRef = doc(db, 'products', order.productId);
      const ledgerRef = doc(db, `families/${parentId}/children/${order.childId}/walletLedger/led_ord_${orderId}`);
      const subRef = doc(db, `families/${parentId}/subscriptions/current`);

      const [childSnap, productSnap, ledgerSnap, subSnap] = await Promise.all([
        tx.get(childRef),
        tx.get(productRef),
        tx.get(ledgerRef),
        tx.get(subRef),
      ]);
      if (!childSnap.exists()) throw new Error('Child profile not found.');
      if (!productSnap.exists()) throw new Error('Product no longer exists.');
      if (ledgerSnap.exists()) throw new Error('This redemption has already been debited.');

      const child = childSnap.data() as ChildProfile;
      const product = productSnap.data() as Product;
      const sub = subSnap.exists() ? (subSnap.data() as Subscription) : null;

      if (child.coinBalance < order.priceCoins) {
        throw new Error(`Not enough GiggleCoins (${child.coinBalance} available, ${order.priceCoins} required).`);
      }
      if (product.stockQuantity < 1) {
        throw new Error('This gift is currently out of stock.');
      }
      if (product.expiryDate && product.expiryDate < todayDateKey()) {
        throw new Error('This reward voucher has expired and cannot be redeemed.');
      }
      // Enforce monthly redemption cap configured on parent's subscription plan
      if (sub?.monthlyRedemptionLimit && order.priceCoins > sub.monthlyRedemptionLimit) {
        throw new Error(
          `This reward (${order.priceCoins} coins) exceeds your ${sub.planName} monthly redemption limit (${sub.monthlyRedemptionLimit} coins).`,
        );
      }

      const nextBalance = child.coinBalance - order.priceCoins;
      const nextStock = product.stockQuantity - 1;
      notifyMeta = { childId: order.childId, ageGroup: child.ageGroup, productName: order.productName, nextStock };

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
        stockQuantity: nextStock,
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

    if (notifyMeta) {
      const m = notifyMeta as { childId: string; ageGroup: AgeGroup; productName: string; nextStock: number };
      await emitChildNotification(
        parentId,
        m.childId,
        m.ageGroup,
        decision === 'PARENT_APPROVED'
          ? { type: 'GIFT_APPROVED', productName: m.productName }
          : { type: 'GIFT_REJECTED', productName: m.productName },
        `ord_${decision.toLowerCase()}_${orderId}`,
      );
      if (decision === 'PARENT_APPROVED') {
        await emitAdminNotification(
          'NEW_ORDER',
          'INFO',
          'New gift order ready to pack',
          `Parent approved "${m.productName}" (Order ${orderId}).`,
          'gigglego://admin/orders',
          `adm_ord_${orderId}`,
        );
        if (m.nextStock <= 5) {
          await emitAdminNotification(
            'LOW_INVENTORY',
            m.nextStock === 0 ? 'CRITICAL' : 'WARNING',
            `Low stock: ${m.productName}`,
            `Only ${m.nextStock} unit(s) left in marketplace inventory.`,
            'gigglego://admin/inventory',
            `adm_lowstock_${orderId}`,
          );
        }
      }
    }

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
    await emitAdminNotification(
      'OPERATIONAL_ALERT',
      'INFO',
      'New parent support ticket',
      subject.trim().slice(0, 140),
      'gigglego://admin/support',
      `adm_tkt_${ticketId}`,
    );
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
  assignmentId?: string;
}): Promise<string> {
  const dateKey = todayDateKey();
  const safeMission = input.mission.missionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const safeChild = input.childId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const safeAssignment = input.assignmentId?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const submissionId = safeAssignment
    ? `sub_asg_${safeAssignment}_${dateKey}`.replace(/[^a-zA-Z0-9_-]/g, '')
    : `sub_${safeChild}_${safeMission}_${dateKey}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const subPath = `families/${input.parentId}/children/${input.childId}/submissions/${submissionId}`;

  try {
    const existingSnap = await getDoc(doc(db, subPath));
    if (existingSnap.exists()) {
      throw new Error('You already sent proof for this task today!');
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
      idempotencyKey: safeAssignment
        ? `asg_${safeAssignment}_${dateKey}`.slice(0, 128)
        : `${input.childId}_${input.mission.missionId}_${dateKey}`.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (safeAssignment) {
      batch.update(doc(db, `families/${input.parentId}/children/${input.childId}/assignedTasks/${safeAssignment}`), {
        status: 'SUBMITTED',
        submissionId,
        updatedAt: serverTimestamp(),
      });
    }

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
      lockScreenSummary: 'A task submission is ready for your review.',
      deepLink: 'gigglego://parent/approvals',
      eventKey: `sub_${submissionId}`,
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
  if (input.product.expiryDate && input.product.expiryDate < todayDateKey()) {
    throw new Error('This reward has expired.');
  }
  const orderId = makeShortId('ord');
  const orderPath = `orders/${orderId}`;
  const rewardType: RewardType = input.product.rewardType ?? 'PHYSICAL';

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
      rewardType,
      bookingRef: '',
      voucherCode: '',
      billingSource: 'EARNED_COINS',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifId = makeShortId('ntf');
    batch.set(doc(db, `families/${input.parentId}/notifications/${notifId}`), {
      notificationId: notifId,
      parentId: input.parentId,
      title: `${input.childName} requested a gift`,
      body: `${input.product.name} (${input.product.priceCoins} GiggleCoins) needs parent approval.`.slice(0, 300),
      lockScreenSummary: 'A gift redemption request needs your approval.',
      deepLink: 'gigglego://parent/wallet',
      eventKey: `ord_req_${orderId}`,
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

export async function seedInitialCatalogAsAdmin(): Promise<{
  missionsAdded: number;
  productsAdded: number;
  plansAdded: number;
}> {
  try {
    const batch = writeBatch(db);
    let missionsAdded = 0;
    let productsAdded = 0;
    let plansAdded = 0;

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

    for (const pl of DEFAULT_SUBSCRIPTION_PLANS) {
      const plRef = doc(db, 'subscriptionPlans', pl.planId);
      const snap = await getDoc(plRef);
      if (!snap.exists()) {
        batch.set(plRef, {
          ...pl,
          updatedAt: serverTimestamp(),
        });
        plansAdded += 1;
      }
    }

    if (missionsAdded > 0 || productsAdded > 0 || plansAdded > 0) {
      await batch.commit();
      await writeAuditLog(
        'ADMIN',
        'CATALOG_SEEDED',
        'missions,products,subscriptionPlans',
        `Seeded ${missionsAdded} missions, ${productsAdded} marketplace products, ${plansAdded} plans`,
      );
    }

    return { missionsAdded, productsAdded, plansAdded };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'missions/products/subscriptionPlans');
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

export async function deleteProductAsAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog('ADMIN', 'PRODUCT_DELETED', path, `Removed marketplace product ${productId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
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
  bookingRef = '',
  voucherCode = '',
): Promise<void> {
  const ref = doc(db, 'orders', orderId);
  try {
    await updateDoc(ref, {
      status,
      courierName: courierName.trim().slice(0, 80),
      trackingNumber: trackingNumber.trim().slice(0, 80),
      bookingRef: bookingRef.trim().slice(0, 100),
      voucherCode: voucherCode.trim().slice(0, 120),
      parentNote: note.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    const ordSnap = await getDoc(ref);
    if (ordSnap.exists()) {
      const ord = ordSnap.data() as GiftOrder;
      const kidSnap = await getDoc(doc(db, `families/${ord.parentId}/children/${ord.childId}`));
      if (kidSnap.exists()) {
        const kid = kidSnap.data() as ChildProfile;
        await emitChildNotification(
          ord.parentId,
          ord.childId,
          kid.ageGroup,
          { type: 'GIFT_DELIVERY', productName: ord.productName, status },
          `ord_fulfill_${orderId}_${status.toLowerCase()}`,
        );
      }
      const pNotifId = `ntf_ord_${orderId}_${status.toLowerCase()}`.replace(/[^a-zA-Z0-9_-]/g, '');
      await setDoc(doc(db, `families/${ord.parentId}/notifications/${pNotifId}`), {
        notificationId: pNotifId,
        parentId: ord.parentId,
        title: `Order update: ${ord.productName}`,
        body: `Status updated to ${status.replaceAll('_', ' ')}${trackingNumber ? ` (${courierName} #${trackingNumber})` : ''}.`.slice(0, 300),
        kind: 'REDEMPTION',
        deepLink: 'gigglego://parent/wallet',
        eventKey: pNotifId,
        lockScreenSummary: 'Gift order status updated',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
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

// ---------------- SMART NOTIFICATIONS, PREFERENCES & DEVICE TOKENS ----------------

export async function emitChildNotification(
  parentId: string,
  childId: string,
  ageGroup: AgeGroup,
  event: Parameters<typeof buildAgeAdaptiveChildNotification>[1],
  eventKey: string,
): Promise<void> {
  const safeId = `cn_${eventKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const path = `families/${parentId}/children/${childId}/notifications/${safeId}`;
  const draft = buildAgeAdaptiveChildNotification(ageGroup, event);
  try {
    await setDoc(doc(db, path), {
      notificationId: safeId,
      parentId,
      childId,
      ageGroup,
      title: draft.title.slice(0, 100),
      body: draft.body.slice(0, 260),
      kind: draft.kind,
      deepLink: draft.deepLink.slice(0, 120),
      eventKey: eventKey.slice(0, 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal so core business transactions never roll back over alert writes
  }
}

export async function listChildNotifications(parentId: string, childId: string): Promise<ChildNotification[]> {
  const path = `families/${parentId}/children/${childId}/notifications`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(35)));
    return snap.docs.map((d) => d.data() as ChildNotification);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markChildNotificationRead(
  parentId: string,
  childId: string,
  notificationId: string,
): Promise<void> {
  const path = `families/${parentId}/children/${childId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, path), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllChildNotificationsRead(
  parentId: string,
  childId: string,
  items: ChildNotification[],
): Promise<void> {
  const unread = items.filter((i) => !i.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const item of unread.slice(0, 30)) {
    batch.update(doc(db, `families/${parentId}/children/${childId}/notifications/${item.notificationId}`), {
      read: true,
    });
  }
  await batch.commit();
}

export async function markAllParentNotificationsRead(
  parentId: string,
  items: ParentNotification[],
): Promise<void> {
  const unread = items.filter((i) => !i.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const item of unread.slice(0, 30)) {
    batch.update(doc(db, `families/${parentId}/notifications/${item.notificationId}`), { read: true });
  }
  await batch.commit();
}

export async function emitAdminNotification(
  kind: AdminNotificationKind,
  severity: AdminNotification['severity'],
  title: string,
  body: string,
  deepLink: string,
  eventKey: string,
): Promise<void> {
  const safeId = `an_${eventKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  try {
    await setDoc(doc(db, 'adminNotifications', safeId), {
      notificationId: safeId,
      title: title.slice(0, 100),
      body: body.slice(0, 300),
      kind,
      severity,
      deepLink: deepLink.slice(0, 120),
      eventKey: eventKey.slice(0, 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function listAdminNotificationsAsAdmin(): Promise<AdminNotification[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminNotifications'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminNotification);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminNotifications');
  }
}

export async function markAdminNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'adminNotifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminNotifications/${notificationId}`);
  }
}

export async function getNotificationPrefs(uid: string): Promise<NotificationPreferences> {
  const path = `users/${uid}/notificationPrefs/current`;
  try {
    const snap = await getDoc(doc(db, path));
    if (snap.exists()) return snap.data() as NotificationPreferences;
    return DEFAULT_NOTIFICATION_PREFS(uid);
  } catch {
    return DEFAULT_NOTIFICATION_PREFS(uid);
  }
}

export async function saveNotificationPrefs(
  uid: string,
  prefs: Omit<NotificationPreferences, 'uid' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}/notificationPrefs/current`;
  try {
    await setDoc(doc(db, path), {
      ...prefs,
      uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listDeviceTokens(uid: string): Promise<DeviceToken[]> {
  const path = `users/${uid}/deviceTokens`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(15)));
    return snap.docs.map((d) => d.data() as DeviceToken);
  } catch {
    return [];
  }
}

export async function deactivateDeviceTokenOnLogout(uid: string, tokenId: string): Promise<void> {
  const path = `users/${uid}/deviceTokens/${tokenId}`;
  try {
    await updateDoc(doc(db, path), {
      active: false,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal on logout
  }
}

// ---------------- PARENT TASK ALLOTMENT ----------------

export async function listAssignedTasks(parentId: string, childId: string): Promise<AssignedTask[]> {
  const path = `families/${parentId}/children/${childId}/assignedTasks`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as AssignedTask);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function assignTaskToChild(
  parentId: string,
  child: Pick<ChildProfile, 'childId' | 'name' | 'ageGroup'>,
  input: {
    missionId: string;
    title: string;
    category: AssignedTask['category'];
    description: string;
    voicePrompt?: string;
    rewardCoins: number;
    estimatedMinutes: number;
    proofType: AssignedTask['proofType'];
    dueDate: string;
    priority: AssignedTaskPriority;
    parentNote: string;
  },
): Promise<AssignedTask> {
  const assignmentId = makeShortId('asg');
  const path = `families/${parentId}/children/${child.childId}/assignedTasks/${assignmentId}`;
  const cleanTitle = input.title.trim().slice(0, 100);
  const cleanDesc = input.description.trim().slice(0, 400);
  const cleanVoice = (input.voicePrompt?.trim() || cleanDesc).slice(0, 240);
  const cleanCoins = Math.min(500, Math.max(5, Math.round(input.rewardCoins)));
  const cleanMinutes = Math.min(180, Math.max(5, Math.round(input.estimatedMinutes)));
  const safeMissionId = input.missionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'custom';

  const record = {
    assignmentId,
    parentId,
    childId: child.childId,
    missionId: safeMissionId,
    title: cleanTitle,
    category: input.category,
    description: cleanDesc,
    voicePrompt: cleanVoice,
    rewardCoins: cleanCoins,
    estimatedMinutes: cleanMinutes,
    proofType: input.proofType,
    dueDate: input.dueDate.trim().slice(0, 10),
    priority: input.priority,
    parentNote: input.parentNote.trim().slice(0, 240),
    status: 'ASSIGNED' as AssignedTaskStatus,
    submissionId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), record);
    await emitChildNotification(
      parentId,
      child.childId,
      child.ageGroup,
      { type: 'MISSION_INVITE', missionTitle: cleanTitle, coins: cleanCoins },
      `asg_${assignmentId}`,
    );
    await writeAuditLog('PARENT', 'TASK_ASSIGNED', path, `Allotted "${cleanTitle}" (+${cleanCoins} coins) to ${child.name}`);
    return record as unknown as AssignedTask;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAssignedTaskStatus(
  parentId: string,
  childId: string,
  assignmentId: string,
  status: AssignedTaskStatus,
): Promise<void> {
  const path = `families/${parentId}/children/${childId}/assignedTasks/${assignmentId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      ...(status === 'ASSIGNED' ? { submissionId: '' } : {}),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('PARENT', `ASSIGNED_TASK_${status}`, path, `Updated task status to ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAssignedTask(
  parentId: string,
  childId: string,
  assignmentId: string,
): Promise<void> {
  const path = `families/${parentId}/children/${childId}/assignedTasks/${assignmentId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog('PARENT', 'ASSIGNED_TASK_DELETED', path, `Removed assigned task ${assignmentId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}


