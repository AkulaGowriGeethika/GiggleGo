import { FormEvent, useState } from 'react';
import { Check, Coins, Eye, Gift, Trash2, X } from 'lucide-react';
import { ChildProfile, GiftOrder, ProofPhoto, TaskSubmission, WalletLedgerEntry } from '../../../types/gigglego';

interface ApprovalsAndWalletPanelProps {
  mode: 'approvals' | 'wallet';
  child: ChildProfile;
  submissions: TaskSubmission[];
  ledger: WalletLedgerEntry[];
  orders: GiftOrder[];
  onLoadProofPhoto: (submissionId: string) => Promise<ProofPhoto | null>;
  onDeleteProofPhoto: (submissionId: string) => Promise<void>;
  onReviewSubmission: (submissionId: string, decision: 'APPROVED' | 'REJECTED', feedback: string) => Promise<void>;
  onAwardBonus: (amount: number, note: string) => Promise<void>;
  onReviewOrder: (orderId: string, decision: 'PARENT_APPROVED' | 'PARENT_REJECTED', note: string) => Promise<void>;
}

export function ApprovalsAndWalletPanel({
  mode,
  child,
  submissions,
  ledger,
  orders,
  onLoadProofPhoto,
  onDeleteProofPhoto,
  onReviewSubmission,
  onAwardBonus,
  onReviewOrder,
}: ApprovalsAndWalletPanelProps) {
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [activePhoto, setActivePhoto] = useState<{ submissionId: string; url: string } | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [bonusAmount, setBonusAmount] = useState(25);
  const [bonusNote, setBonusNote] = useState('');
  const [awarding, setAwarding] = useState(false);

  const pendingSubs = submissions.filter((s) => s.status === 'PENDING');
  const historySubs = submissions.filter((s) => s.status !== 'PENDING');
  const childOrders = orders.filter((o) => o.childId === child.childId);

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
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{ord.productName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {ord.priceCoins} coins · Status: {ord.status.replaceAll('_', ' ')}
                    </p>
                    {ord.trackingNumber && (
                      <p className="text-xs text-teal-800 mt-1 font-mono">
                        {ord.courierName}: {ord.trackingNumber}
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

        <form onSubmit={handleAwardSubmit} className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">Award bonus coins</h2>
            <Coins className="h-5 w-5 text-amber-600" />
          </div>
          <p className="text-xs text-slate-500">
            Balance: <span className="font-semibold text-slate-900 tabular-nums">{child.coinBalance}</span> · Redeemed:{' '}
            <span className="font-semibold text-slate-900 tabular-nums">{child.redeemedCoins}</span>
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bonus amount (5–500)</label>
            <input
              type="number"
              min={5}
              max={500}
              value={bonusAmount}
              onChange={(e) => setBonusAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason note</label>
            <input
              type="text"
              maxLength={200}
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              placeholder="Great kindness today!"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={awarding}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {awarding ? 'Crediting...' : `Award +${bonusAmount} GiggleCoins`}
          </button>
        </form>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-slate-900">Immutable wallet ledger</h2>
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
