import { FormEvent, useState } from 'react';
import { Check, Coins, CreditCard, Eye, Gift, Ticket, Trash2, X } from 'lucide-react';
import { computeMonthlyCoinUsage } from '../../../lib/gigglegoService';
import {
  ChildProfile,
  GiftOrder,
  ProofPhoto,
  REWARD_TYPE_LABELS,
  Subscription,
  TaskSubmission,
  WalletLedgerEntry,
} from '../../../types/gigglego';

interface ApprovalsAndWalletPanelProps {
  mode: 'approvals' | 'wallet';
  child: ChildProfile;
  subscription?: Subscription | null;
  submissions: TaskSubmission[];
  ledger: WalletLedgerEntry[];
  orders: GiftOrder[];
  onLoadProofPhoto: (submissionId: string) => Promise<ProofPhoto | null>;
  onDeleteProofPhoto: (submissionId: string) => Promise<void>;
  onReviewSubmission: (submissionId: string, decision: 'APPROVED' | 'REJECTED', feedback: string) => Promise<void>;
  onAwardBonus: (amount: number, note: string) => Promise<void>;
  onGrantAllowance?: (amount: number, note: string) => Promise<void>;
  onReviewOrder: (orderId: string, decision: 'PARENT_APPROVED' | 'PARENT_REJECTED', note: string) => Promise<void>;
}

export function ApprovalsAndWalletPanel({
  mode,
  child,
  subscription,
  submissions,
  ledger,
  orders,
  onLoadProofPhoto,
  onDeleteProofPhoto,
  onReviewSubmission,
  onAwardBonus,
  onGrantAllowance,
  onReviewOrder,
}: ApprovalsAndWalletPanelProps) {
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [activePhoto, setActivePhoto] = useState<{ submissionId: string; url: string } | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [bonusAmount, setBonusAmount] = useState(25);
  const [bonusNote, setBonusNote] = useState('');
  const [awarding, setAwarding] = useState(false);

  const [allowanceAmount, setAllowanceAmount] = useState(25);
  const [allowanceNote, setAllowanceNote] = useState('');
  const [grantingAllowance, setGrantingAllowance] = useState(false);

  const pendingSubs = submissions.filter((s) => s.status === 'PENDING');
  const historySubs = submissions.filter((s) => s.status !== 'PENDING');
  const childOrders = orders.filter((o) => o.childId === child.childId);

  const { earnedThisCycle, redeemedThisCycle } = computeMonthlyCoinUsage(ledger, subscription?.cycleStartDate);
  const earningLimit = subscription?.monthlyEarningLimit ?? 0;
  const redemptionLimit = subscription?.monthlyRedemptionLimit ?? 0;
  const allowanceTotal = subscription?.monthlyCoinAllowance ?? 0;
  const allowanceRemaining = subscription?.allowanceRemaining ?? allowanceTotal;
  const allowanceUsed = subscription?.allowanceUsed ?? 0;

  const handleOpenPhoto = async (submissionId: string) => {
    setLoadingPhotoId(submissionId);
    try {
      const photo = await onLoadProofPhoto(submissionId);
      if (photo) {
        setActivePhoto({ submissionId, url: photo.dataUrl });
      }
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const handleAwardSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAwarding(true);
    try {
      await onAwardBonus(bonusAmount, bonusNote);
      setBonusNote('');
    } finally {
      setAwarding(false);
    }
  };

  const handleGrantAllowanceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onGrantAllowance) return;
    setGrantingAllowance(true);
    try {
      await onGrantAllowance(allowanceAmount, allowanceNote);
      setAllowanceNote('');
    } finally {
      setGrantingAllowance(false);
    }
  };

  if (mode === 'approvals') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Pending task approvals</h2>
              <p className="text-xs text-slate-500">
                Only you can approve {child.name}&apos;s submissions and credit GiggleCoins.
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-amber-700 tabular-nums">
              {pendingSubs.length} waiting
            </span>
          </div>

          {pendingSubs.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">All caught up! No pending missions to review.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingSubs.map((sub) => (
                <div key={sub.submissionId} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {sub.missionCategory} · {sub.proofType.replace('_', ' ')} · +{sub.rewardCoins} coins
                      </p>
                      <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">{sub.missionTitle}</h3>
                      {sub.proofNote && <p className="text-sm text-slate-700 mt-1.5">&ldquo;{sub.proofNote}&rdquo;</p>}
                    </div>
                    {sub.hasPhoto && (
                      <button
                        type="button"
                        disabled={loadingPhotoId === sub.submissionId}
                        onClick={() => void handleOpenPhoto(sub.submissionId)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {loadingPhotoId === sub.submissionId ? 'Loading...' : 'View private photo'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      maxLength={300}
                      placeholder="Add encouraging feedback (optional)"
                      value={feedbackMap[sub.submissionId] ?? ''}
                      onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [sub.submissionId]: e.target.value }))}
                      className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === sub.submissionId}
                        onClick={async () => {
                          setBusyId(sub.submissionId);
                          try {
                            await onReviewSubmission(sub.submissionId, 'APPROVED', feedbackMap[sub.submissionId] ?? '');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve (+{sub.rewardCoins})
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sub.submissionId}
                        onClick={async () => {
                          setBusyId(sub.submissionId);
                          try {
                            await onReviewSubmission(sub.submissionId, 'REJECTED', feedbackMap[sub.submissionId] ?? '');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-bold text-slate-900">Approval history</h2>
          </div>
          {historySubs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Reviewed submissions appear here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">Mission</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium text-right">Coins</th>
                    <th className="px-6 py-3 font-medium">Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historySubs.map((sub) => (
                    <tr key={sub.submissionId}>
                      <td className="px-6 py-3 font-medium text-slate-900">{sub.missionTitle}</td>
                      <td className="px-6 py-3">
                        <span
                          className={`text-xs font-semibold ${
                            sub.status === 'APPROVED' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-right font-mono tabular-nums">{sub.rewardCoins}</td>
                      <td className="px-6 py-3 text-xs text-slate-600">{sub.parentFeedback || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {activePhoto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">Private proof photograph</h3>
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <img
                src={activePhoto.url}
                alt="Child mission proof"
                className="w-full max-h-96 object-contain rounded-xl bg-slate-100"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Accessible only to linked parent and admin.</span>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteProofPhoto(activePhoto.submissionId);
                    setActivePhoto(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete photo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* SEPARATE WALLETS OVERVIEW (Never mix subscription allowance & earned coins) */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-amber-800">Wallet 1 · Earned GiggleCoins</p>
              <p className="font-display text-3xl font-extrabold text-amber-950 tabular-nums mt-0.5">
                {child.coinBalance}
              </p>
            </div>
            <Coins className="h-7 w-7 text-amber-600" />
          </div>
          <p className="text-xs text-amber-900/80 tabular-nums">
            Earned from approved tasks & bonuses · Total redeemed: <strong>{child.redeemedCoins}</strong>
          </p>
          {earningLimit > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-amber-900 tabular-nums">
                <span>Monthly earning limit</span>
                <span>
                  {earnedThisCycle} / {earningLimit}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                <div
                  className="h-full bg-amber-600 transition-all"
                  style={{ width: `${Math.min(100, Math.round((earnedThisCycle / earningLimit) * 100))}%` }}
                />
              </div>
            </div>
          )}
          {redemptionLimit > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-amber-900 tabular-nums">
                <span>Monthly redemption limit</span>
                <span>
                  {redeemedThisCycle} / {redemptionLimit}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                <div
                  className="h-full bg-teal-600 transition-all"
                  style={{ width: `${Math.min(100, Math.round((redeemedThisCycle / redemptionLimit) * 100))}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-teal-800">
                Wallet 2 · Subscription Reward Allowance
              </p>
              <p className="font-display text-3xl font-extrabold text-teal-950 tabular-nums mt-0.5">
                {allowanceRemaining}
                <span className="text-sm font-semibold text-teal-700 ml-1.5">/ {allowanceTotal} left</span>
              </p>
            </div>
            <CreditCard className="h-7 w-7 text-teal-700" />
          </div>
          <p className="text-xs text-teal-900/80 tabular-nums">
            Plan: <strong>{subscription?.planName ?? 'Explorer Free'}</strong> · Used this cycle:{' '}
            <strong>{allowanceUsed}</strong> · Non-cash, resets monthly
          </p>
          {allowanceTotal > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-teal-900 tabular-nums">
                <span>Allowance remaining</span>
                <span>{Math.round((allowanceRemaining / allowanceTotal) * 100)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-teal-200/70">
                <div
                  className="h-full bg-teal-700 transition-all"
                  style={{ width: `${Math.min(100, Math.round((allowanceRemaining / allowanceTotal) * 100))}%` }}
                />
              </div>
            </div>
          )}
          <p className="text-[11px] text-teal-800">
            {subscription?.cycleEndDate
              ? `Current cycle resets after ${subscription.cycleEndDate}.`
              : 'Select Family Plus or Family Pro in Subscription to unlock monthly allowance credits.'}
          </p>
        </div>
      </div>

      {/* ORDERS + DUAL CREDIT FORMS */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Gift className="h-5 w-5 text-teal-700" /> Gift redemption requests & orders
          </h2>
          {childOrders.length === 0 ? (
            <p className="text-sm text-slate-500">No gift requests from {child.name} yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {childOrders.map((ord) => (
                <div key={ord.orderId} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900">{ord.productName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {ord.priceCoins} coins
                      {ord.rewardType ? ` · ${REWARD_TYPE_LABELS[ord.rewardType]}` : ''}
                      {' · '}Status: {ord.status.replaceAll('_', ' ')}
                    </p>
                    {ord.trackingNumber && (
                      <p className="text-xs text-teal-800 mt-1 font-mono">
                        {ord.courierName}: {ord.trackingNumber}
                      </p>
                    )}
                    {(ord.bookingRef || ord.voucherCode) && (
                      <p className="text-xs text-indigo-800 mt-1 font-mono flex items-center gap-1.5">
                        <Ticket className="h-3.5 w-3.5" />
                        {ord.bookingRef ? `Ref: ${ord.bookingRef}` : ''}
                        {ord.bookingRef && ord.voucherCode ? ' · ' : ''}
                        {ord.voucherCode ? `Voucher: ${ord.voucherCode}` : ''}
                      </p>
                    )}
                  </div>
                  {ord.status === 'REQUESTED_BY_CHILD' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === ord.orderId}
                        onClick={async () => {
                          setBusyId(ord.orderId);
                          try {
                            await onReviewOrder(ord.orderId, 'PARENT_APPROVED', 'Approved by parent');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Approve & debit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ord.orderId}
                        onClick={async () => {
                          setBusyId(ord.orderId);
                          try {
                            await onReviewOrder(ord.orderId, 'PARENT_REJECTED', 'Please save a bit longer');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Form A: Grant from Subscription Reward Allowance */}
          {onGrantAllowance && (
            <form
              onSubmit={handleGrantAllowanceSubmit}
              className="rounded-2xl border border-teal-200 bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Grant from plan allowance
                </h3>
                <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                  {allowanceRemaining} avail.
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Debits your monthly subscription credit wallet and posts separately as a SUBSCRIPTION ALLOWANCE entry.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={allowanceAmount}
                  onChange={(e) => setAllowanceAmount(Number(e.target.value))}
                  className="col-span-1 rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
                <input
                  type="text"
                  maxLength={180}
                  value={allowanceNote}
                  onChange={(e) => setAllowanceNote(e.target.value)}
                  placeholder="Note (e.g. Monthly boost)"
                  className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={grantingAllowance || allowanceRemaining < 5}
                className="w-full rounded-xl bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-45"
              >
                {grantingAllowance
                  ? 'Transferring...'
                  : allowanceRemaining < 5
                    ? 'No plan allowance remaining'
                    : `Grant ${allowanceAmount} allowance credits`}
              </button>
            </form>
          )}

          {/* Form B: Direct Parent Encouragement Bonus */}
          <form onSubmit={handleAwardSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">Award earned bonus coins</h3>
              <Coins className="h-4 w-4 text-amber-600" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={5}
                max={500}
                value={bonusAmount}
                onChange={(e) => setBonusAmount(Number(e.target.value))}
                className="col-span-1 rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
              <input
                type="text"
                maxLength={200}
                value={bonusNote}
                onChange={(e) => setBonusNote(e.target.value)}
                placeholder="Reason (e.g. Great kindness)"
                className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={awarding}
              className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {awarding ? 'Crediting...' : `Award +${bonusAmount} bonus coins`}
            </button>
          </form>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-slate-900">
            Child GiggleCoins ledger (immutable)
          </h2>
        </div>
        {ledger.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No wallet transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Type</th>
                  <th className="px-6 py-3 font-medium">Note</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                  <th className="px-6 py-3 font-medium text-right">Balance after</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((e) => (
                  <tr key={e.entryId}>
                    <td className="px-6 py-3 text-xs text-slate-600">{e.type.replaceAll('_', ' ')}</td>
                    <td className="px-6 py-3 text-slate-900">{e.note}</td>
                    <td
                      className={`px-6 py-3 text-right font-mono font-semibold tabular-nums ${
                        e.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {e.amount >= 0 ? `+${e.amount}` : e.amount}
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-700">{e.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
