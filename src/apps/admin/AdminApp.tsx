import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity,
  BarChart3,
  Bell,
  Compass,
  CreditCard,
  Database,
  LifeBuoy,
  LogOut,
  Package,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatFriendlyError } from '../../lib/firebase';
import {
  deleteProductAsAdmin,
  ensureUserAccount,
  listAdminNotificationsAsAdmin,
  listAllCreditTransactionsAsAdmin,
  listAllOrdersAsAdmin,
  listAllSupportTicketsAsAdmin,
  listAuditLogsAsAdmin,
  listMissions,
  listProducts,
  listSubscriptionPlans,
  markAdminNotificationRead,
  refundOrderAtomicAsAdmin,
  replySupportTicketAsAdmin,
  seedInitialCatalogAsAdmin,
  updateOrderFulfillmentAsAdmin,
  upsertMissionAsAdmin,
  upsertProductAsAdmin,
  upsertSubscriptionPlanAsAdmin,
} from '../../lib/gigglegoService';
import {
  AdminNotification,
  AGE_GROUP_LABELS,
  AgeGroup,
  AuditLog,
  CreditTransaction,
  Difficulty,
  GIFT_CATEGORIES,
  GiftOrder,
  MISSION_CATEGORIES,
  Mission,
  MissionCategory,
  OrderStatus,
  Product,
  ProofType,
  REWARD_TYPE_LABELS,
  ReportingLevel,
  RewardType,
  SubscriptionPlanConfig,
  SupportTicket,
} from '../../types/gigglego';
import { ProductVisual } from '../../components/ui/ProductVisual';
import { useToast } from '../../components/ui/ToastProvider';

type AdminTab = 'overview' | 'inventory' | 'orders' | 'plans' | 'missions' | 'alerts' | 'support' | 'audit';

const ALL_AGE_GROUPS: AgeGroup[] = ['LITTLE_EXPLORERS', 'ADVENTURE_SEEKERS', 'CHALLENGE_MASTERS'];

export function AdminApp({ onExitToLauncher }: { onExitToLauncher: () => void }) {
  const { user, authReady, isAdmin, signInGoogle, signingIn, logOut } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [orders, setOrders] = useState<GiftOrder[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<AdminNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [creditTxs, setCreditTxs] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCategory, setPCategory] = useState<string>(GIFT_CATEGORIES[0]);
  const [pPrice, setPPrice] = useState(200);
  const [pStock, setPStock] = useState(10);
  const [pImageUrl, setPImageUrl] = useState('');
  const [pImageUrlsText, setPImageUrlsText] = useState('');
  const [pArtworkKey, setPArtworkKey] = useState('toys');
  const [pRewardType, setPRewardType] = useState<RewardType>('PHYSICAL');
  const [pFulfillment, setPFulfillment] = useState('');
  const [pConditions, setPConditions] = useState('');
  const [pExpiry, setPExpiry] = useState('');
  const [pProvider, setPProvider] = useState('');
  const [pFeatured, setPFeatured] = useState(false);
  const [pAges, setPAges] = useState<AgeGroup[]>(['ADVENTURE_SEEKERS']);
  const [pActive, setPActive] = useState(true);

  // Mission editor state
  const [editingMissionId, setEditingMissionId] = useState<string | undefined>(undefined);
  const [mTitle, setMTitle] = useState('');
  const [mCategory, setMCategory] = useState<MissionCategory>('Reading');
  const [mDesc, setMDesc] = useState('');
  const [mVoice, setMVoice] = useState('');
  const [mCoins, setMCoins] = useState(25);
  const [mMinutes, setMMinutes] = useState(20);
  const [mProof, setMProof] = useState<ProofType>('PHOTO');
  const [mDiff, setMDiff] = useState<Difficulty>('EASY');
  const [mAges, setMAges] = useState<AgeGroup[]>(['LITTLE_EXPLORERS', 'ADVENTURE_SEEKERS']);
  const [mActive, setMActive] = useState(true);

  // Order courier & experience booking drafts
  const [courierDraft, setCourierDraft] = useState<Record<string, string>>({});
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [bookingDraft, setBookingDraft] = useState<Record<string, string>>({});
  const [voucherDraft, setVoucherDraft] = useState<Record<string, string>>({});
  const [ticketReplyDraft, setTicketReplyDraft] = useState<Record<string, string>>({});

  // Plan editor drafts
  const [planDrafts, setPlanDrafts] = useState<Record<string, SubscriptionPlanConfig>>({});
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    try {
      await ensureUserAccount('ADMIN');
      const [pList, mList, oList, tList, logs, alerts, planList, crList] = await Promise.all([
        listProducts(),
        listMissions(),
        listAllOrdersAsAdmin(),
        listAllSupportTicketsAsAdmin(),
        listAuditLogsAsAdmin(),
        listAdminNotificationsAsAdmin().catch(() => []),
        listSubscriptionPlans(),
        listAllCreditTransactionsAsAdmin().catch(() => []),
      ]);
      setProducts(pList);
      setMissions(mList);
      setOrders(oList);
      setTickets(tList);
      setAuditLogs(logs);
      setAdminAlerts(alerts);
      setPlans(planList);
      setCreditTxs(crList);
      const drafts: Record<string, SubscriptionPlanConfig> = {};
      for (const pl of planList) drafts[pl.planId] = { ...pl };
      setPlanDrafts(drafts);
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin, notify]);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, user, isAdmin, loadAdminData]);

  const orderStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) {
      const key = o.status.replaceAll('_', ' ');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
  }, [orders]);

  const inventoryHealthData = useMemo(
    () =>
      products.slice(0, 8).map((p) => ({
        name: p.name.split(' ').slice(0, 2).join(' '),
        available: p.stockQuantity,
        reserved: p.reservedQuantity,
      })),
    [products],
  );

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const res = await seedInitialCatalogAsAdmin();
      notify(
        `Seeded ${res.missionsAdded} missions, ${res.productsAdded} gifts, and ${res.plansAdded} subscription plans.`,
        'success',
      );
      await loadAdminData();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const resetProductForm = () => {
    setEditingProduct(null);
    setPName('');
    setPDesc('');
    setPCategory(GIFT_CATEGORIES[0]);
    setPPrice(200);
    setPStock(10);
    setPImageUrl('');
    setPImageUrlsText('');
    setPArtworkKey('toys');
    setPRewardType('PHYSICAL');
    setPFulfillment('');
    setPConditions('');
    setPExpiry('');
    setPProvider('');
    setPFeatured(false);
    setPAges(['ADVENTURE_SEEKERS']);
    setPActive(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (pAges.length === 0) {
      notify('Select at least one age group.', 'error');
      return;
    }
    const parsedGallery = pImageUrlsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const primaryImg = pImageUrl.trim() || parsedGallery[0] || '';
    const finalGallery =
      parsedGallery.length > 0 ? parsedGallery : primaryImg ? [primaryImg] : [];

    try {
      await upsertProductAsAdmin(
        {
          name: pName,
          description: pDesc,
          category: pCategory,
          ageSuitability: pAges,
          priceCoins: pPrice,
          stockQuantity: pStock,
          imageUrl: primaryImg,
          imageUrls: finalGallery,
          artworkKey: pArtworkKey,
          rewardType: pRewardType,
          fulfillmentDetails: pFulfillment.trim(),
          redemptionConditions: pConditions.trim(),
          expiryDate: pExpiry.trim(),
          voucherProvider: pProvider.trim(),
          featured: pFeatured,
          active: pActive,
        },
        editingProduct ?? undefined,
      );
      notify(editingProduct ? 'Gift product updated.' : 'Gift product created.', 'success');
      resetProductForm();
      await loadAdminData();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  const resetMissionForm = () => {
    setEditingMissionId(undefined);
    setMTitle('');
    setMCategory('Reading');
    setMDesc('');
    setMVoice('');
    setMCoins(25);
    setMMinutes(20);
    setMProof('PHOTO');
    setMDiff('EASY');
    setMAges(['LITTLE_EXPLORERS', 'ADVENTURE_SEEKERS']);
    setMActive(true);
  };

  const handleSaveMission = async (e: FormEvent) => {
    e.preventDefault();
    if (mAges.length === 0) {
      notify('Select at least one age group.', 'error');
      return;
    }
    try {
      await upsertMissionAsAdmin(
        {
          title: mTitle,
          category: mCategory,
          ageGroups: mAges,
          description: mDesc,
          voicePrompt: mVoice || mDesc.slice(0, 200),
          rewardCoins: mCoins,
          estimatedMinutes: mMinutes,
          proofType: mProof,
          difficulty: mDiff,
          active: mActive,
        },
        editingMissionId,
      );
      notify(editingMissionId ? 'Mission updated.' : 'Mission created.', 'success');
      resetMissionForm();
      await loadAdminData();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  const toggleAge = (list: AgeGroup[], item: AgeGroup, setter: (next: AgeGroup[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  // Independent Admin Login Gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        <p className="text-sm">Verifying admin session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-white">
          <div className="flex items-center justify-between mb-6">
            <span className="font-display text-xl font-extrabold">GiggleGo Admin</span>
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
          </div>
          <h1 className="font-display text-2xl font-bold">Authorized operator sign-in</h1>
          <p className="text-sm text-slate-400 mt-2">
            Restricted operations console for catalog, inventory, fulfillment, missions, and audit logs.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInGoogle().catch((e) => notify(formatFriendlyError(e), 'error'))}
            className="mt-6 w-full rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
          >
            {signingIn ? 'Verifying...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            onClick={onExitToLauncher}
            className="mt-4 w-full text-xs text-slate-400 hover:text-white"
          >
            Back to portal selector
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-900/60 bg-slate-900 p-8 text-center text-white">
          <ShieldAlert className="h-10 w-10 text-rose-400 mx-auto mb-4" />
          <h1 className="font-display text-xl font-bold">Access restricted</h1>
          <p className="text-sm text-slate-400 mt-2">
            {user.email} is not authorized as a GiggleGo administrator. Parents and children cannot access admin consoles.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void logOut()}
              className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
            >
              Sign out
            </button>
            <button
              type="button"
              onClick={onExitToLauncher}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'orders', label: 'Fulfillment', icon: Truck },
    { id: 'plans', label: 'Plans & Credits', icon: CreditCard },
    { id: 'missions', label: 'Missions', icon: Compass },
    { id: 'alerts', label: 'Alerts', icon: Bell },
    { id: 'support', label: 'Support', icon: LifeBuoy },
    { id: 'audit', label: 'Audit Logs', icon: Activity },
  ];

  const awaitingFulfillment = orders.filter(
    (o) => o.status === 'PARENT_APPROVED' || o.status === 'PACKING',
  ).length;
  const lowStockCount = products.filter((p) => p.stockQuantity <= 5).length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'RESOLVED').length;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-slate-950 text-slate-200">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800">
          <button type="button" onClick={onExitToLauncher} className="font-display text-lg font-extrabold text-white">
            GiggleGo
          </button>
          <span className="text-xs font-medium text-emerald-400">Admin</span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-2">
          <p className="text-xs text-slate-400 truncate">{user.email}</p>
          <button
            type="button"
            onClick={() => void logOut()}
            className="flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-slate-200 bg-white px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">Admin</span>
            <span className="text-xs text-slate-300">/</span>
            <h1 className="font-display text-base font-bold text-slate-900">
              {navItems.find((i) => i.id === tab)?.label}
            </h1>
          </div>

          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCatalog()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" />
            {seeding ? 'Seeding...' : 'Seed default catalog'}
          </button>
        </header>

        {/* Mobile tab strip */}
        <div className="lg:hidden flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading && products.length === 0 && missions.length === 0 ? (
            <p className="text-sm text-slate-500">Loading operations console...</p>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Awaiting fulfillment</p>
                      <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-amber-700">
                        {awaitingFulfillment}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Active gift products</p>
                      <p className="font-mono text-2xl font-bold tabular-nums mt-1">
                        {products.filter((p) => p.active).length}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Low stock alerts (&le;5)</p>
                      <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-rose-700">{lowStockCount}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Open support tickets</p>
                      <p className="font-mono text-2xl font-bold tabular-nums mt-1">{openTicketsCount}</p>
                    </div>
                  </div>

                  {products.length === 0 && missions.length === 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-lg font-bold text-slate-900">Initialize the GiggleGo catalog</h2>
                        <p className="text-sm text-slate-600 mt-1">
                          Populate 16 age-adaptive offline missions, 27 marketplace rewards across 9 categories, and 3 subscription plans into Firestore.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={() => void handleSeedCatalog()}
                        className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 shrink-0"
                      >
                        {seeding ? 'Seeding...' : 'Seed catalog now'}
                      </button>
                    </div>
                  )}

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <h2 className="font-display text-base font-bold text-slate-900">Inventory stock vs. reserved</h2>
                      <div className="mt-4 h-64">
                        {inventoryHealthData.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-slate-500">
                            Seed or create products to inspect stock distribution.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={inventoryHealthData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                              <YAxis tick={{ fontSize: 11 }} />
                              <Tooltip />
                              <Bar dataKey="available" name="Available" fill="#0F766E" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="reserved" name="Reserved" fill="#D97706" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <h2 className="font-display text-base font-bold text-slate-900">Orders by fulfillment status</h2>
                      <div className="mt-4 h-64">
                        {orderStatusData.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-slate-500">
                            No gift orders placed yet.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={orderStatusData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                              <Tooltip />
                              <Bar dataKey="count" name="Orders" fill="#0F172A" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* INVENTORY */}
              {tab === 'inventory' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveProduct}
                    className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 space-y-3.5 h-fit"
                  >
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {editingProduct ? 'Edit marketplace reward' : 'Add marketplace reward'}
                    </h2>
                    <input
                      type="text"
                      required
                      placeholder="Gift / experience name"
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={3}
                      required
                      maxLength={800}
                      placeholder="Attractive description"
                      value={pDesc}
                      onChange={(e) => setPDesc(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={pCategory}
                        onChange={(e) => setPCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium"
                      >
                        {GIFT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <select
                        value={pRewardType}
                        onChange={(e) => setPRewardType(e.target.value as RewardType)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium"
                      >
                        <option value="PHYSICAL">Physical gift</option>
                        <option value="EXPERIENCE">Experience pass</option>
                        <option value="VOUCHER">Voucher / ticket</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Price (GiggleCoins)</label>
                        <input
                          type="number"
                          min={10}
                          max={10000}
                          value={pPrice}
                          onChange={(e) => setPPrice(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Stock quantity</label>
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          value={pStock}
                          onChange={(e) => setPStock(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="Primary image URL (https:// or /src/assets/...)"
                      value={pImageUrl}
                      onChange={(e) => setPImageUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                    <textarea
                      rows={2}
                      placeholder="Additional gallery image URLs (one per line, up to 6)"
                      value={pImageUrlsText}
                      onChange={(e) => setPImageUrlsText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      maxLength={400}
                      placeholder="Delivery or experience fulfillment details"
                      value={pFulfillment}
                      onChange={(e) => setPFulfillment(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      maxLength={400}
                      placeholder="Redemption conditions (optional)"
                      value={pConditions}
                      onChange={(e) => setPConditions(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        maxLength={100}
                        placeholder="Partner / provider"
                        value={pProvider}
                        onChange={(e) => setPProvider(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                      <input
                        type="date"
                        value={pExpiry}
                        onChange={(e) => setPExpiry(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                        aria-label="Expiry date"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500">Age suitability</p>
                      {ALL_AGE_GROUPS.map((g) => (
                        <label key={g} className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={pAges.includes(g)}
                            onChange={() => toggleAge(pAges, g, setPAges)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          {AGE_GROUP_LABELS[g]}
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center gap-5">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input type="checkbox" checked={pActive} onChange={(e) => setPActive(e.target.checked)} />
                        Active
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
                        Featured
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {editingProduct ? 'Save changes' : 'Add reward'}
                      </button>
                      {editingProduct && (
                        <button
                          type="button"
                          onClick={resetProductForm}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-medium">Reward</th>
                            <th className="px-4 py-3 font-medium text-right">Coins</th>
                            <th className="px-4 py-3 font-medium text-right">Stock</th>
                            <th className="px-4 py-3 font-medium">Status</th>
                            <th className="px-4 py-3 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {products.map((p) => (
                            <tr key={p.productId} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 flex items-center gap-3">
                                <ProductVisual product={p} className="h-10 w-12 rounded-md shrink-0" />
                                <div>
                                  <p className="font-medium text-slate-900">{p.name}</p>
                                  <p className="text-xs text-slate-500">
                                    {p.category} · {p.rewardType ? REWARD_TYPE_LABELS[p.rewardType] : 'Physical gift'}
                                    {p.featured ? ' · Featured' : ''}
                                  </p>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{p.priceCoins}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                {p.stockQuantity}
                                <span className="text-[11px] text-slate-400 ml-1">({p.reservedQuantity} rsv)</span>
                              </td>
                              <td className="px-4 py-3 text-xs font-semibold">
                                <span className={p.active ? 'text-emerald-700' : 'text-slate-400'}>
                                  {p.active ? 'Active' : 'Hidden'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingProduct(p);
                                      setPName(p.name);
                                      setPDesc(p.description);
                                      setPCategory(p.category);
                                      setPPrice(p.priceCoins);
                                      setPStock(p.stockQuantity);
                                      setPImageUrl(p.imageUrl);
                                      setPImageUrlsText((p.imageUrls ?? []).join('\n'));
                                      setPArtworkKey(p.artworkKey);
                                      setPRewardType(p.rewardType ?? 'PHYSICAL');
                                      setPFulfillment(p.fulfillmentDetails ?? '');
                                      setPConditions(p.redemptionConditions ?? '');
                                      setPExpiry(p.expiryDate ?? '');
                                      setPProvider(p.voucherProvider ?? '');
                                      setPFeatured(Boolean(p.featured));
                                      setPAges(p.ageSuitability);
                                      setPActive(p.active);
                                    }}
                                    className="text-xs font-semibold text-teal-700 hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteProductAsAdmin(p.productId);
                                      notify(`Removed "${p.name}".`, 'info');
                                      await loadAdminData();
                                    }}
                                    className="text-slate-400 hover:text-rose-700"
                                    aria-label={`Delete ${p.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ORDER FULFILLMENT */}
              {tab === 'orders' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Gift, experience & voucher fulfillment queue
                    </h2>
                    <p className="text-xs text-slate-500">
                      Courier tracking numbers, partner booking references, and voucher codes are entered manually until live carrier/provider APIs are connected.
                    </p>
                  </div>
                  {orders.length === 0 ? (
                    <p className="p-8 text-sm text-slate-500 text-center">No gift orders yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {orders.map((ord) => {
                        const isDigital = ord.rewardType === 'EXPERIENCE' || ord.rewardType === 'VOUCHER';
                        return (
                          <div key={ord.orderId} className="p-5 flex flex-col gap-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {ord.productName}{' '}
                                  <span className="font-mono text-xs font-normal text-slate-500">
                                    · {ord.priceCoins} coins · for {ord.childName}
                                  </span>
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  Type: {ord.rewardType ? REWARD_TYPE_LABELS[ord.rewardType] : 'Physical gift'} · Status:{' '}
                                  <strong className="text-slate-800">{ord.status.replaceAll('_', ' ')}</strong>
                                  {ord.trackingNumber ? ` · ${ord.courierName} #${ord.trackingNumber}` : ''}
                                  {ord.bookingRef ? ` · Ref: ${ord.bookingRef}` : ''}
                                  {ord.voucherCode ? ` · Code: ${ord.voucherCode}` : ''}
                                </p>
                              </div>
                            </div>

                            {ord.status !== 'REQUESTED_BY_CHILD' &&
                              ord.status !== 'PARENT_REJECTED' &&
                              ord.status !== 'CANCELLED_REFUNDED' && (
                                <div className="flex flex-wrap items-center gap-2">
                                  {!isDigital ? (
                                    <>
                                      <input
                                        type="text"
                                        placeholder="Courier name"
                                        value={courierDraft[ord.orderId] ?? ord.courierName}
                                        onChange={(e) =>
                                          setCourierDraft((prev) => ({ ...prev, [ord.orderId]: e.target.value }))
                                        }
                                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs w-32"
                                      />
                                      <input
                                        type="text"
                                        placeholder="Tracking #"
                                        value={trackingDraft[ord.orderId] ?? ord.trackingNumber}
                                        onChange={(e) =>
                                          setTrackingDraft((prev) => ({ ...prev, [ord.orderId]: e.target.value }))
                                        }
                                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs w-36 font-mono"
                                      />
                                    </>
                                  ) : (
                                    <>
                                      <input
                                        type="text"
                                        placeholder="Booking ref (manual)"
                                        value={bookingDraft[ord.orderId] ?? ord.bookingRef ?? ''}
                                        onChange={(e) =>
                                          setBookingDraft((prev) => ({ ...prev, [ord.orderId]: e.target.value }))
                                        }
                                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs w-40 font-mono"
                                      />
                                      <input
                                        type="text"
                                        placeholder="Voucher code (manual)"
                                        value={voucherDraft[ord.orderId] ?? ord.voucherCode ?? ''}
                                        onChange={(e) =>
                                          setVoucherDraft((prev) => ({ ...prev, [ord.orderId]: e.target.value }))
                                        }
                                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs w-40 font-mono"
                                      />
                                    </>
                                  )}
                                  {(['PACKING', 'DISPATCHED', 'DELIVERED'] as Array<Extract<OrderStatus, 'PACKING' | 'DISPATCHED' | 'DELIVERED'>>).map(
                                    (next) => (
                                      <button
                                        key={next}
                                        type="button"
                                        onClick={async () => {
                                          await updateOrderFulfillmentAsAdmin(
                                            ord.orderId,
                                            next,
                                            courierDraft[ord.orderId] ?? ord.courierName,
                                            trackingDraft[ord.orderId] ?? ord.trackingNumber,
                                            `Updated to ${next}`,
                                            bookingDraft[ord.orderId] ?? ord.bookingRef ?? '',
                                            voucherDraft[ord.orderId] ?? ord.voucherCode ?? '',
                                          );
                                          notify(`Order marked ${next}.`, 'success');
                                          await loadAdminData();
                                        }}
                                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100"
                                      >
                                        {next}
                                      </button>
                                    ),
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await refundOrderAtomicAsAdmin(ord, 'Order cancelled and refunded by admin');
                                      notify('Order refunded, coins returned, and stock restored.', 'info');
                                      await loadAdminData();
                                    }}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    Refund
                                  </button>
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SUBSCRIPTION PLANS & CREDIT TRANSACTIONS */}
              {tab === 'plans' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                    Changes saved here update Firestore <code className="font-mono">subscriptionPlans</code> immediately and reflect dynamically in the Parent App. Live payment charging requires Stripe or Google Play Billing configuration.
                  </div>

                  <div className="grid gap-5 lg:grid-cols-3">
                    {plans.map((pl) => {
                      const draft = planDrafts[pl.planId] ?? pl;
                      const updateDraft = (patch: Partial<SubscriptionPlanConfig>) => {
                        setPlanDrafts((prev) => ({ ...prev, [pl.planId]: { ...draft, ...patch } }));
                      };
                      return (
                        <div key={pl.planId} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                          <div className="flex items-center justify-between">
                            <h2 className="font-display text-lg font-bold text-slate-900">{draft.planName}</h2>
                            <span className="font-mono text-[11px] text-slate-500">{draft.planId}</span>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">Display name</label>
                            <input
                              type="text"
                              value={draft.planName}
                              onChange={(e) => updateDraft({ planName: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">Price ($/mo)</label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={draft.monthlyPriceUsd}
                                onChange={(e) => updateDraft({ monthlyPriceUsd: Number(e.target.value) })}
                                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">Max children</label>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={draft.maxChildren}
                                onChange={(e) => updateDraft({ maxChildren: Number(e.target.value) })}
                                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm tabular-nums"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">Monthly credit allowance</label>
                            <input
                              type="number"
                              min={0}
                              max={20000}
                              value={draft.monthlyCoinAllowance}
                              onChange={(e) => updateDraft({ monthlyCoinAllowance: Number(e.target.value) })}
                              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm tabular-nums"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">Earn cap / mo</label>
                              <input
                                type="number"
                                min={50}
                                max={50000}
                                value={draft.monthlyEarningLimit}
                                onChange={(e) => updateDraft({ monthlyEarningLimit: Number(e.target.value) })}
                                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">Redeem cap / mo</label>
                              <input
                                type="number"
                                min={50}
                                max={50000}
                                value={draft.monthlyRedemptionLimit}
                                onChange={(e) => updateDraft({ monthlyRedemptionLimit: Number(e.target.value) })}
                                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm tabular-nums"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5 items-center">
                            <select
                              value={draft.reportingLevel}
                              onChange={(e) => updateDraft({ reportingLevel: e.target.value as ReportingLevel })}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                            >
                              <option value="BASIC">Basic reports</option>
                              <option value="STANDARD">Standard reports</option>
                              <option value="ADVANCED">Advanced reports</option>
                            </select>
                            <label className="flex items-center gap-2 text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={draft.premiumMissionsEnabled}
                                onChange={(e) => updateDraft({ premiumMissionsEnabled: e.target.checked })}
                              />
                              Premium missions
                            </label>
                          </div>
                          <button
                            type="button"
                            disabled={savingPlanId === pl.planId}
                            onClick={async () => {
                              setSavingPlanId(pl.planId);
                              try {
                                const { updatedAt: _ignore, ...clean } = draft;
                                void _ignore;
                                await upsertSubscriptionPlanAsAdmin(clean);
                                notify(`Saved ${draft.planName} plan configuration.`, 'success');
                                await loadAdminData();
                              } catch (err) {
                                notify(formatFriendlyError(err), 'error');
                              } finally {
                                setSavingPlanId(null);
                              }
                            }}
                            className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {savingPlanId === pl.planId ? 'Saving...' : 'Save plan config'}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Global Credit Transactions Audit Table */}
                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Global subscription credit ledger
                      </h2>
                      <p className="text-xs text-slate-500">
                        Immutable allowance resets, plan changes, and parent credit grants across all families.
                      </p>
                    </div>
                    {creditTxs.length === 0 ? (
                      <p className="p-6 text-sm text-slate-500">No subscription credit transactions recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-medium">Type</th>
                              <th className="px-4 py-3 font-medium">Plan</th>
                              <th className="px-4 py-3 font-medium">Note</th>
                              <th className="px-4 py-3 font-medium text-right">Amount</th>
                              <th className="px-4 py-3 font-medium text-right">Balance after</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {creditTxs.map((tx) => (
                              <tr key={tx.txId}>
                                <td className="px-4 py-3 text-xs text-slate-600">{tx.type.replaceAll('_', ' ')}</td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-700">{tx.planId}</td>
                                <td className="px-4 py-3 text-slate-900 text-xs">{tx.note}</td>
                                <td
                                  className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                                    tx.amount >= 0 ? 'text-teal-700' : 'text-rose-700'
                                  }`}
                                >
                                  {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                                  {tx.balanceAfter}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* MISSIONS CRUD */}
              {tab === 'missions' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveMission}
                    className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 space-y-3.5 h-fit"
                  >
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {editingMissionId ? 'Edit mission' : 'Create offline mission'}
                    </h2>
                    <input
                      type="text"
                      required
                      placeholder="Mission title"
                      value={mTitle}
                      onChange={(e) => setMTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <select
                      value={mCategory}
                      onChange={(e) => setMCategory(e.target.value as MissionCategory)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      {MISSION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={3}
                      required
                      placeholder="Instructions"
                      value={mDesc}
                      onChange={(e) => setMDesc(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Voice prompt (ages 4–6)"
                      value={mVoice}
                      onChange={(e) => setMVoice(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Coins</label>
                        <input
                          type="number"
                          min={5}
                          max={500}
                          value={mCoins}
                          onChange={(e) => setMCoins(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Minutes</label>
                        <input
                          type="number"
                          min={5}
                          max={180}
                          value={mMinutes}
                          onChange={(e) => setMMinutes(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        value={mProof}
                        onChange={(e) => setMProof(e.target.value as ProofType)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      >
                        <option value="PHOTO">Photo proof</option>
                        <option value="PARENT_CONFIRM">Parent confirm</option>
                        <option value="REFLECTION">Reflection</option>
                      </select>
                      <select
                        value={mDiff}
                        onChange={(e) => setMDiff(e.target.value as Difficulty)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      >
                        <option value="EASY">Easy</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="CHALLENGE">Challenge</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500">Age groups</p>
                      {ALL_AGE_GROUPS.map((g) => (
                        <label key={g} className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={mAges.includes(g)}
                            onChange={() => toggleAge(mAges, g, setMAges)}
                          />
                          {AGE_GROUP_LABELS[g]}
                        </label>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" checked={mActive} onChange={(e) => setMActive(e.target.checked)} />
                      Active
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {editingMissionId ? 'Update mission' : 'Save mission'}
                      </button>
                      {editingMissionId && (
                        <button
                          type="button"
                          onClick={resetMissionForm}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-medium">Mission</th>
                            <th className="px-4 py-3 font-medium">Category</th>
                            <th className="px-4 py-3 font-medium text-right">Coins</th>
                            <th className="px-4 py-3 font-medium text-right">Min</th>
                            <th className="px-4 py-3 font-medium">Proof</th>
                            <th className="px-4 py-3 font-medium text-right">Edit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {missions.map((m) => (
                            <tr key={m.missionId} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-medium text-slate-900">{m.title}</td>
                              <td className="px-4 py-3 text-xs text-slate-600">{m.category}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{m.rewardCoins}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{m.estimatedMinutes}</td>
                              <td className="px-4 py-3 text-xs text-slate-600">{m.proofType}</td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMissionId(m.missionId);
                                    setMTitle(m.title);
                                    setMCategory(m.category);
                                    setMDesc(m.description);
                                    setMVoice(m.voicePrompt);
                                    setMCoins(m.rewardCoins);
                                    setMMinutes(m.estimatedMinutes);
                                    setMProof(m.proofType);
                                    setMDiff(m.difficulty);
                                    setMAges(m.ageGroups);
                                    setMActive(m.active);
                                  }}
                                  className="text-xs font-semibold text-teal-700 hover:underline"
                                >
                                  Edit
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ADMIN OPERATIONAL ALERTS */}
              {tab === 'alerts' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">Operational alerts</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Strictly admin-only queue for new gift orders, low stock, failed payments, and support escalations.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      {adminAlerts.filter((a) => !a.read).length} unread
                    </span>
                  </div>
                  {adminAlerts.length === 0 ? (
                    <p className="p-8 text-sm text-slate-500 text-center">No operational alerts yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {adminAlerts.map((a) => (
                        <li key={a.notificationId} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-mono text-slate-500">
                              <span
                                className={`font-semibold ${
                                  a.severity === 'CRITICAL'
                                    ? 'text-rose-700'
                                    : a.severity === 'WARNING'
                                      ? 'text-amber-700'
                                      : 'text-teal-700'
                                }`}
                              >
                                {a.severity}
                              </span>{' '}
                              · {a.kind}
                            </p>
                            <p className={`text-sm ${a.read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                              {a.title}
                            </p>
                            <p className="text-xs text-slate-600">{a.body}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {a.deepLink && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (a.deepLink.includes('inventory')) setTab('inventory');
                                  else if (a.deepLink.includes('support')) setTab('support');
                                  else setTab('orders');
                                }}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Open
                              </button>
                            )}
                            {!a.read && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await markAdminNotificationRead(a.notificationId);
                                  setAdminAlerts((prev) =>
                                    prev.map((x) => (x.notificationId === a.notificationId ? { ...x, read: true } : x)),
                                  );
                                }}
                                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* SUPPORT */}
              {tab === 'support' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h2 className="font-display text-base font-bold text-slate-900">Parent support tickets</h2>
                  </div>
                  {tickets.length === 0 ? (
                    <p className="p-8 text-sm text-slate-500 text-center">No support requests right now.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {tickets.map((t) => (
                        <div key={t.ticketId} className="p-5 space-y-3">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{t.subject}</p>
                              <p className="text-xs text-slate-600 mt-1">{t.message}</p>
                            </div>
                            <span className="text-xs font-semibold text-teal-700">{t.status}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder="Write reply to parent"
                              value={ticketReplyDraft[t.ticketId] ?? t.adminReply}
                              onChange={(e) =>
                                setTicketReplyDraft((prev) => ({ ...prev, [t.ticketId]: e.target.value }))
                              }
                              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await replySupportTicketAsAdmin(
                                  t.ticketId,
                                  'RESOLVED',
                                  ticketReplyDraft[t.ticketId] ?? t.adminReply,
                                );
                                notify('Ticket resolved and replied.', 'success');
                                await loadAdminData();
                              }}
                              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Resolve
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* AUDIT LOGS */}
              {tab === 'audit' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h2 className="font-display text-base font-bold text-slate-900">Immutable security & operations audit trail</h2>
                  </div>
                  {auditLogs.length === 0 ? (
                    <p className="p-8 text-sm text-slate-500 text-center">No audit events recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-medium">Role</th>
                            <th className="px-4 py-3 font-medium">Action</th>
                            <th className="px-4 py-3 font-medium">Summary</th>
                            <th className="px-4 py-3 font-medium">Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {auditLogs.map((log) => (
                            <tr key={log.logId}>
                              <td className="px-4 py-2.5 font-mono font-semibold">{log.actorRole}</td>
                              <td className="px-4 py-2.5 font-mono text-slate-800">{log.action}</td>
                              <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                              <td className="px-4 py-2.5 font-mono text-slate-500">{log.targetPath}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
