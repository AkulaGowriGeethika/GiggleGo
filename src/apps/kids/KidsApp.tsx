import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Flame,
  Gift,
  Heart,
  LogOut,
  PauseCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatFriendlyError } from '../../lib/firebase';
import {
  claimPairingCodeAtomic,
  getChildProfile,
  getNotificationPrefs,
  getRestrictionPolicy,
  listAssignedTasks,
  listChildNotifications,
  listDeviceTokens,
  listMissions,
  listOrdersForChild,
  listProducts,
  listSubmissions,
  listWalletLedger,
  listWishlist,
  markAllChildNotificationsRead,
  markChildNotificationRead,
  requestGiftRedemption,
  saveNotificationPrefs,
  submitMissionProof,
  toggleWishlistItem,
  updateChildAvatar,
} from '../../lib/gigglegoService';
import {
  AGE_GROUP_LABELS,
  AssignedTask,
  AvatarKey,
  ChildNotification,
  ChildProfile,
  DeviceToken,
  GENERATED_ASSETS,
  GIFT_CATEGORIES,
  GiftOrder,
  MISSION_CATEGORIES,
  Mission,
  MissionCategory,
  NotificationPreferences,
  Product,
  REWARD_TYPE_LABELS,
  RestrictionPolicy,
  RewardType,
  TaskSubmission,
  WalletLedgerEntry,
} from '../../types/gigglego';
import { AVATAR_OPTIONS, AvatarBadge } from '../../components/ui/AvatarBadge';
import { NotificationPreferencesPanel } from '../../components/ui/NotificationPreferencesPanel';
import { ProductVisual } from '../../components/ui/ProductVisual';
import { useToast } from '../../components/ui/ToastProvider';
import { GiftDetailModal } from './components/GiftDetailModal';
import { MissionModal } from './components/MissionModal';

type KidsTab = 'home' | 'missions' | 'rewards' | 'shop' | 'avatar';

export function KidsApp() {
  const { user, authReady, childLink, signInGoogle, signingIn, logOut, refreshRoleClaims } = useAuth();
  const { notify } = useToast();

  const [pairingInput, setPairingInput] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState('');

  const [child, setChild] = useState<ChildProfile | null>(null);
  const [policy, setPolicy] = useState<RestrictionPolicy | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<AssignedTask[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [orders, setOrders] = useState<GiftOrder[]>([]);
  const [notifications, setNotifications] = useState<ChildNotification[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences | null>(null);
  const [deviceTokens, setDeviceTokens] = useState<DeviceToken[]>([]);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [notifTab, setNotifTab] = useState<'inbox' | 'settings'>('inbox');
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [activeTab, setActiveTab] = useState<KidsTab>('home');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MissionCategory>('ALL');
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | undefined>(undefined);
  const [requestingGiftId, setRequestingGiftId] = useState<string | null>(null);
  const [celebrationText, setCelebrationText] = useState<string | null>(null);

  // Marketplace state
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [giftSearch, setGiftSearch] = useState('');
  const [giftCategory, setGiftCategory] = useState<string>('ALL');
  const [giftTypeFilter, setGiftTypeFilter] = useState<'ALL' | RewardType>('ALL');
  const [giftSort, setGiftSort] = useState<'FEATURED' | 'PRICE_ASC' | 'PRICE_DESC' | 'NAME'>('FEATURED');
  const [ageMatchOnly, setAgeMatchOnly] = useState(true);
  const [selectedGift, setSelectedGift] = useState<Product | null>(null);

  const loadKidsData = useCallback(async () => {
    if (!user || !childLink) return;
    setLoadingData(true);
    setLoadError('');
    try {
      const [profile, pol, mList, pList, subs, led, ord, notifs, prefs, tokens, asg, wish] = await Promise.all([
        getChildProfile(childLink.parentId, childLink.childId),
        getRestrictionPolicy(childLink.parentId, childLink.childId),
        listMissions(),
        listProducts(),
        listSubmissions(childLink.parentId, childLink.childId),
        listWalletLedger(childLink.parentId, childLink.childId),
        listOrdersForChild(user.uid),
        listChildNotifications(childLink.parentId, childLink.childId).catch(() => []),
        getNotificationPrefs(user.uid),
        listDeviceTokens(user.uid),
        listAssignedTasks(childLink.parentId, childLink.childId).catch(() => []),
        listWishlist(childLink.parentId, childLink.childId).catch(() => []),
      ]);
      setChild(profile);
      setPolicy(pol);
      setMissions(mList.filter((m) => m.active));
      setProducts(pList.filter((p) => p.active));
      setSubmissions(subs);
      setLedger(led);
      setOrders(ord);
      setNotifications(notifs);
      setNotifPrefs(prefs);
      setDeviceTokens(tokens);
      setAssignedTasks(asg.filter((t) => t.status !== 'CANCELLED'));
      setWishlistIds(new Set(wish.map((w) => w.productId)));
    } catch (err) {
      setLoadError(formatFriendlyError(err));
    } finally {
      setLoadingData(false);
    }
  }, [user, childLink]);

  useEffect(() => {
    if (authReady && user && childLink) {
      void loadKidsData();
    }
  }, [authReady, user, childLink, loadKidsData]);

  const handlePairingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const clean = pairingInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 6 || clean.length > 8) {
      setPairingError('Enter the 6-character code from your parent.');
      return;
    }
    setPairingBusy(true);
    setPairingError('');
    try {
      await claimPairingCodeAtomic(user.uid, clean);
      await refreshRoleClaims();
      notify('Device paired! Welcome to GiggleGo.', 'success');
    } catch (err) {
      setPairingError(formatFriendlyError(err));
    } finally {
      setPairingBusy(false);
    }
  };

  const ageGroup = child?.ageGroup ?? 'ADVENTURE_SEEKERS';
  const isLittle = ageGroup === 'LITTLE_EXPLORERS';
  const isMaster = ageGroup === 'CHALLENGE_MASTERS';

  const ageMissions = useMemo(
    () => missions.filter((m) => m.ageGroups.includes(ageGroup)),
    [missions, ageGroup],
  );

  const filteredMissions = useMemo(
    () => (categoryFilter === 'ALL' ? ageMissions : ageMissions.filter((m) => m.category === categoryFilter)),
    [ageMissions, categoryFilter],
  );

  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const submittedTodaySet = useMemo(() => {
    const s = new Set<string>();
    for (const sub of submissions) {
      if (sub.idempotencyKey.endsWith(todayKey)) {
        s.add(sub.missionId);
      }
    }
    return s;
  }, [submissions, todayKey]);

  const pendingCoins = useMemo(
    () => submissions.filter((s) => s.status === 'PENDING').reduce((sum, s) => sum + s.rewardCoins, 0),
    [submissions],
  );

  const approvedCount = useMemo(
    () => submissions.filter((s) => s.status === 'APPROVED').length,
    [submissions],
  );

  const filteredProducts = useMemo(() => {
    const q = giftSearch.trim().toLowerCase();
    const list = products.filter((p) => {
      if (ageMatchOnly && !p.ageSuitability.includes(ageGroup)) return false;
      if (giftCategory === 'WISHLIST' && !wishlistIds.has(p.productId)) return false;
      if (giftCategory !== 'ALL' && giftCategory !== 'WISHLIST' && p.category !== giftCategory) return false;
      if (giftTypeFilter !== 'ALL' && (p.rewardType ?? 'PHYSICAL') !== giftTypeFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.category} ${p.voucherProvider ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (giftSort === 'PRICE_ASC') return a.priceCoins - b.priceCoins;
      if (giftSort === 'PRICE_DESC') return b.priceCoins - a.priceCoins;
      if (giftSort === 'NAME') return a.name.localeCompare(b.name);
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || a.priceCoins - b.priceCoins;
    });
  }, [products, ageGroup, ageMatchOnly, giftCategory, giftTypeFilter, giftSearch, giftSort, wishlistIds]);

  const handleToggleWishlist = async (product: Product) => {
    if (!childLink) return;
    const isSaved = wishlistIds.has(product.productId);
    setWishlistIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(product.productId);
      else next.add(product.productId);
      return next;
    });
    try {
      await toggleWishlistItem(childLink.parentId, childLink.childId, product.productId, !isSaved);
      notify(isSaved ? 'Removed from wishlist.' : 'Saved to your wishlist!', 'info');
    } catch (err) {
      // Revert optimistic toggle
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(product.productId);
        else next.delete(product.productId);
        return next;
      });
      notify(formatFriendlyError(err), 'error');
    }
  };

  const triggerCelebration = (msg: string) => {
    setCelebrationText(msg);
    window.setTimeout(() => setCelebrationText(null), 3200);
  };

  const openAssignedTask = (task: AssignedTask) => {
    setSelectedAssignmentId(task.assignmentId);
    setSelectedMission({
      missionId: task.missionId || 'custom',
      title: task.title,
      category: task.category,
      ageGroups: [ageGroup],
      description: task.parentNote ? `${task.description} (${task.parentNote})` : task.description,
      voicePrompt: task.voicePrompt || task.description,
      rewardCoins: task.rewardCoins,
      estimatedMinutes: task.estimatedMinutes,
      proofType: task.proofType,
      difficulty: task.priority === 'PRIORITY' ? 'CHALLENGE' : 'EASY',
      active: true,
    });
  };

  const handleSubmitProof = async (
    mission: Mission,
    proofNote: string,
    photo: { dataUrl: string; mimeType: 'image/jpeg' | 'image/webp' } | null,
  ) => {
    if (!user || !child || !childLink) return;
    try {
      await submitMissionProof({
        parentId: childLink.parentId,
        childId: childLink.childId,
        childName: child.name,
        childUid: user.uid,
        mission,
        proofNote,
        photo,
        assignmentId: selectedAssignmentId,
      });
      setSelectedMission(null);
      setSelectedAssignmentId(undefined);
      triggerCelebration(`Woohoo! Sent to your parent for +${mission.rewardCoins} GiggleCoins!`);
      await loadKidsData();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  const handleRequestGift = async (product: Product) => {
    if (!user || !child || !childLink) return;
    setRequestingGiftId(product.productId);
    try {
      await requestGiftRedemption({
        parentId: childLink.parentId,
        childId: childLink.childId,
        childName: child.name,
        childUid: user.uid,
        product,
      });
      triggerCelebration(`Gift request sent for ${product.name}!`);
      await loadKidsData();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    } finally {
      setRequestingGiftId(null);
    }
  };

  const handleAvatarChange = async (key: AvatarKey) => {
    if (!child || !childLink) return;
    try {
      await updateChildAvatar(childLink.parentId, childLink.childId, key);
      setChild({ ...child, avatarKey: key });
      notify('Avatar updated!', 'success');
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  // ---- AUTH & PAIRING GATE (NO Parent or Admin links anywhere in Kids App!) ----
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-amber-50">
        <p className="text-sm font-medium text-amber-900">Loading your adventure...</p>
      </div>
    );
  }

  if (!user || !childLink) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-emerald-50/60 to-sky-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl shadow-emerald-900/5 border border-amber-100 text-center">
          <img
            src={GENERATED_ASSETS.mascot}
            alt="GiggleGo explorer mascot"
            referrerPolicy="no-referrer"
            className="mx-auto h-28 w-28 rounded-full object-cover ring-4 ring-amber-100 shadow-sm"
          />
          <h1 className="font-display text-3xl font-extrabold text-slate-900 mt-5">GiggleGo Kids</h1>
          <p className="text-sm text-slate-600 mt-2">
            Complete fun offline adventures, earn GiggleCoins, and pick real rewards!
          </p>

          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInGoogle().catch((e) => notify(formatFriendlyError(e), 'error'))}
              className="mt-7 w-full rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-colors disabled:opacity-50"
            >
              {signingIn ? 'Signing in...' : 'Start with Google Account'}
            </button>
          ) : (
            <form onSubmit={handlePairingSubmit} className="mt-7 space-y-4 text-left">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Enter your pairing code
                </label>
                <p className="text-xs text-slate-500 mb-2.5">
                  Ask your parent for the 6-letter code to connect your adventure profile.
                </p>
                <input
                  type="text"
                  maxLength={8}
                  value={pairingInput}
                  onChange={(e) => setPairingInput(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.25em] text-slate-900 uppercase focus:border-emerald-600 focus:outline-none"
                />
                {pairingError && <p className="mt-2 text-xs font-medium text-rose-600">{pairingError}</p>}
              </div>
              <button
                type="submit"
                disabled={pairingBusy}
                className="w-full rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-bold text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {pairingBusy ? 'Connecting...' : 'Join My Adventure'}
              </button>
              <button
                type="button"
                onClick={() => void logOut()}
                className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Switch account
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (loadingData && !child) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">Opening your world...</p>
      </div>
    );
  }

  if (loadError || !child) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="font-display text-lg font-bold text-slate-900">Unable to load your profile</p>
          <p className="mt-2 text-sm text-slate-600">{loadError || 'Your pairing link may have been removed.'}</p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadKidsData()}
              className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Age-adaptive canvas themes
  const canvasClass = isLittle
    ? 'bg-gradient-to-b from-amber-50 via-yellow-50/40 to-emerald-50/50 text-slate-900'
    : isMaster
      ? 'bg-slate-50 text-slate-900'
      : 'bg-[#F4FAF8] text-slate-900';

  const accentBtn = isLittle
    ? 'bg-amber-500 hover:bg-amber-600 text-white'
    : isMaster
      ? 'bg-slate-900 hover:bg-slate-800 text-white'
      : 'bg-teal-700 hover:bg-teal-800 text-white';

  const navItems: Array<{ id: KidsTab; label: string; icon: typeof Compass }> = isLittle
    ? [
        { id: 'home', label: 'Today', icon: Sparkles },
        { id: 'rewards', label: 'Rewards', icon: Coins },
        { id: 'shop', label: 'Gifts', icon: Gift },
        { id: 'avatar', label: 'Avatar', icon: User },
      ]
    : isMaster
      ? [
          { id: 'home', label: 'Goals', icon: Target },
          { id: 'missions', label: 'Challenges', icon: Compass },
          { id: 'rewards', label: 'Progress', icon: Award },
          { id: 'shop', label: 'Rewards', icon: Gift },
          { id: 'avatar', label: 'Profile', icon: User },
        ]
      : [
          { id: 'home', label: 'Home', icon: Compass },
          { id: 'missions', label: 'Missions', icon: Sparkles },
          { id: 'rewards', label: 'Coins', icon: Coins },
          { id: 'shop', label: 'Gift Shop', icon: Gift },
          { id: 'avatar', label: 'Avatar', icon: User },
        ];

  const welcomeHeadline = isLittle
    ? `Hi ${child.name}! Ready to play?`
    : isMaster
      ? `Hey ${child.name}`
      : `Welcome back, ${child.name}`;

  const nextMission = ageMissions.find((m) => !submittedTodaySet.has(m.missionId)) ?? ageMissions[0];

  const readWelcome = () => {
    if (!('speechSynthesis' in window) || !nextMission) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(
      new SpeechSynthesisUtterance(`Hi ${child.name}! Today's adventure is ${nextMission.title}. ${nextMission.voicePrompt}`),
    );
  };

  return (
    <div className={`min-h-screen pb-24 lg:pb-12 ${canvasClass}`}>
      {/* Celebration Overlay */}
      {celebrationText && (
        <div className="fixed inset-x-0 top-5 z-50 flex justify-center px-4 pointer-events-none">
          <div className="animate-pop rounded-2xl bg-emerald-600 px-6 py-3.5 text-white shadow-xl flex items-center gap-2.5 text-sm font-bold">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>{celebrationText}</span>
          </div>
        </div>
      )}

      {/* Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-16">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            GiggleGo
          </span>

          <nav className="hidden lg:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  activeTab === item.id
                    ? isLittle
                      ? 'border-amber-500 text-slate-900'
                      : 'border-teal-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowNotifDrawer(true)}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" />
              {notifications.some((n) => !n.read) && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {notifications.filter((n) => !n.read).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rewards')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100/80 px-3 py-1.5 text-sm font-bold text-amber-900 tabular-nums whitespace-nowrap shrink-0 hover:bg-amber-200/70 transition-colors"
            >
              <Coins className="h-4 w-4 text-amber-600" />
              {child.coinBalance}
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 space-y-8">
        {/* Device Pause Notice */}
        {policy?.paused && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3 text-amber-950">
            <PauseCircle className="h-5 w-5 text-amber-600 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold">Screen break is active.</span>{' '}
              <span>{child.pauseReason || 'Take a real-world break and check back later.'}</span>
            </div>
          </div>
        )}

        {/* Assigned by Parent (shown on Home & Missions views) */}
        {(activeTab === 'home' || activeTab === 'missions') && assignedTasks.some((t) => t.status === 'ASSIGNED' || t.status === 'SUBMITTED') && (
          <section className="rounded-2xl border border-teal-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  {isLittle ? 'Special Adventures for You!' : isMaster ? 'Assigned goals' : 'Assigned by your parent'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Finish these first to earn bonus GiggleCoins.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 tabular-nums shrink-0">
                {assignedTasks.filter((t) => t.status === 'ASSIGNED').length} to do
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {assignedTasks
                .filter((t) => t.status === 'ASSIGNED' || t.status === 'SUBMITTED')
                .map((task) => {
                  const waiting = task.status === 'SUBMITTED';
                  return (
                    <button
                      key={task.assignmentId}
                      type="button"
                      disabled={waiting}
                      onClick={() => openAssignedTask(task)}
                      className={`rounded-2xl border p-4 text-left transition-colors flex flex-col justify-between ${
                        waiting
                          ? 'border-amber-200 bg-amber-50/40 cursor-default'
                          : 'border-slate-200 bg-slate-50/40 hover:border-teal-500'
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-medium text-slate-500 flex flex-wrap items-center gap-1.5">
                          <span>{task.category}</span>
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">Due {task.dueDate}</span>
                            </>
                          )}
                          {task.priority === 'PRIORITY' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-700 font-semibold">Priority</span>
                            </>
                          )}
                        </p>
                        <h3 className="font-display text-base font-bold text-slate-900 mt-1">{task.title}</h3>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{task.description}</p>
                        {task.parentNote && (
                          <p className="text-xs text-teal-800 mt-1.5 font-medium">&ldquo;{task.parentNote}&rdquo;</p>
                        )}
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-800 tabular-nums">
                          <Coins className="h-3.5 w-3.5 text-amber-600" /> +{task.rewardCoins}
                        </span>
                        <span className={`text-xs font-semibold ${waiting ? 'text-amber-700' : 'text-teal-700'}`}>
                          {waiting ? 'Sent to parent' : 'Start task'}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        )}

        {/* HOME VIEW (strictly adapted per age band) */}
        {activeTab === 'home' && (
          <div className="space-y-8">
            {/* LITTLE EXPLORERS (4–6) */}
            {isLittle && (
              <>
                <section className="grid gap-6 lg:grid-cols-12 items-center rounded-3xl bg-white p-6 sm:p-8 border border-amber-100 shadow-sm">
                  <div className="lg:col-span-4 flex justify-center">
                    <img
                      src={GENERATED_ASSETS.mascot}
                      alt="Little Explorer Red Panda"
                      referrerPolicy="no-referrer"
                      className="h-44 w-44 sm:h-52 sm:w-52 rounded-full object-cover ring-4 ring-amber-100"
                    />
                  </div>
                  <div className="lg:col-span-8 text-center lg:text-left">
                    <p className="text-sm font-semibold text-emerald-700">{AGE_GROUP_LABELS[ageGroup]}</p>
                    <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-slate-900 mt-1">
                      {welcomeHeadline}
                    </h1>
                    <p className="mt-3 text-base text-slate-600 max-w-xl mx-auto lg:mx-0">
                      Let us do one fun real-world adventure today and earn shiny GiggleCoins!
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                      {nextMission && (
                        <button
                          type="button"
                          onClick={() => setSelectedMission(nextMission)}
                          className="rounded-2xl bg-emerald-600 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-colors"
                        >
                          Start today&apos;s adventure
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={readWelcome}
                        className="inline-flex items-center gap-2 rounded-2xl bg-amber-100 px-5 py-3.5 text-base font-bold text-amber-950 hover:bg-amber-200 transition-colors"
                      >
                        <Volume2 className="h-5 w-5" /> Read aloud
                      </button>
                    </div>
                  </div>
                </section>

                <section className="grid gap-4 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => nextMission && setSelectedMission(nextMission)}
                    className="rounded-3xl bg-white border border-amber-100 p-6 text-left hover:shadow-md transition-shadow"
                  >
                    <Sparkles className="h-8 w-8 text-amber-500" />
                    <h2 className="font-display text-2xl font-bold text-slate-900 mt-3">Today&apos;s Adventure</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      {nextMission ? nextMission.title : 'Check back soon!'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rewards')}
                    className="rounded-3xl bg-white border border-amber-100 p-6 text-left hover:shadow-md transition-shadow"
                  >
                    <Coins className="h-8 w-8 text-emerald-600" />
                    <h2 className="font-display text-2xl font-bold text-slate-900 mt-3">My Rewards</h2>
                    <p className="text-sm text-slate-600 mt-1 tabular-nums">
                      {child.coinBalance} coins ready to save
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('avatar')}
                    className="rounded-3xl bg-white border border-amber-100 p-6 text-left hover:shadow-md transition-shadow"
                  >
                    <AvatarBadge avatarKey={child.avatarKey} size="sm" />
                    <h2 className="font-display text-2xl font-bold text-slate-900 mt-3">My Avatar</h2>
                    <p className="text-sm text-slate-600 mt-1">Pick your adventure buddy</p>
                  </button>
                </section>

                <section>
                  <h2 className="font-display text-2xl font-bold text-slate-900 mb-4">More fun adventures</h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {ageMissions.slice(0, 6).map((m) => {
                      const done = submittedTodaySet.has(m.missionId);
                      return (
                        <button
                          key={m.missionId}
                          type="button"
                          onClick={() => setSelectedMission(m)}
                          className="rounded-3xl bg-white border border-amber-100 p-6 text-left hover:shadow-md transition-shadow flex flex-col justify-between"
                        >
                          <div>
                            <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
                              <span>{m.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{m.estimatedMinutes} min</span>
                            </div>
                            <h3 className="font-display text-xl font-bold text-slate-900 mt-1.5">{m.title}</h3>
                          </div>
                          <div className="mt-5 flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-base font-extrabold text-amber-700 tabular-nums">
                              <Coins className="h-4 w-4" /> +{m.rewardCoins}
                            </span>
                            <span className={`text-sm font-bold ${done ? 'text-emerald-600' : 'text-teal-700'}`}>
                              {done ? 'Sent!' : 'Let us go'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {/* ADVENTURE SEEKERS (7–10) */}
            {!isLittle && !isMaster && (
              <>
                <section className="relative overflow-hidden rounded-3xl border border-teal-100 bg-slate-900">
                  <img
                    src={GENERATED_ASSETS.adventureHero}
                    alt="Outdoor adventure trail map"
                    referrerPolicy="no-referrer"
                    className="h-64 sm:h-72 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-transparent flex flex-col justify-end p-6 sm:p-8">
                    <div className="flex items-end justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-4">
                        <AvatarBadge avatarKey={child.avatarKey} size="lg" />
                        <div>
                          <p className="text-xs font-medium text-amber-300">{AGE_GROUP_LABELS[ageGroup]}</p>
                          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white mt-0.5">
                            {welcomeHeadline}
                          </h1>
                          <p className="text-sm text-slate-200 mt-1 tabular-nums">
                            {approvedCount} missions finished · {child.streakDays} day streak · {child.xpPoints} XP
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('missions')}
                        className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-amber-950 hover:bg-amber-300 transition-colors"
                      >
                        Explore missions
                      </button>
                    </div>
                  </div>
                </section>

                {/* Achievement Trail */}
                <section className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">GiggleCoins</p>
                    <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">{child.coinBalance}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Pending approval</p>
                    <p className="font-display text-2xl font-bold text-amber-700 mt-1 tabular-nums">{pendingCoins}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Active streak</p>
                    <p className="font-display text-2xl font-bold text-teal-700 mt-1 tabular-nums flex items-center gap-1.5">
                      <Flame className="h-5 w-5 text-orange-500" /> {child.streakDays}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Explorer XP</p>
                    <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">{child.xpPoints}</p>
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-2xl font-bold text-slate-900">Today&apos;s missions</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('missions')}
                      className="text-sm font-semibold text-teal-700 hover:underline"
                    >
                      See all
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {ageMissions.slice(0, 6).map((m) => {
                      const done = submittedTodaySet.has(m.missionId);
                      return (
                        <button
                          key={m.missionId}
                          type="button"
                          onClick={() => setSelectedMission(m)}
                          className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-400 transition-colors flex flex-col justify-between"
                        >
                          <div>
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                              <span>{m.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{m.estimatedMinutes} min</span>
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 mt-1.5">{m.title}</h3>
                            <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{m.description}</p>
                          </div>
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-sm font-bold text-amber-700 tabular-nums">+{m.rewardCoins} coins</span>
                            <span className={`text-xs font-semibold ${done ? 'text-emerald-700' : 'text-teal-700'}`}>
                              {done ? 'Submitted' : 'Start'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {/* CHALLENGE MASTERS (11–14) */}
            {isMaster && (
              <>
                <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <AvatarBadge avatarKey={child.avatarKey} size="lg" />
                    <div>
                      <p className="text-xs font-medium text-slate-500">{AGE_GROUP_LABELS[ageGroup]}</p>
                      <h1 className="font-display text-3xl font-bold text-slate-900 mt-0.5">{welcomeHeadline}</h1>
                      <p className="text-sm text-slate-600 mt-1">
                        Build real-world momentum with focused offline challenges.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('missions')}
                    className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
                  >
                    Open challenges
                  </button>
                </section>

                <section className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Available balance</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1">{child.coinBalance}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Pending review</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1 text-amber-700">{pendingCoins}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Current streak</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1">{child.streakDays} days</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Completed</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1">{approvedCount}</p>
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-xl font-bold text-slate-900">Active challenges</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shop')}
                      className="text-sm font-medium text-teal-700 hover:underline"
                    >
                      View rewards
                    </button>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    {ageMissions.slice(0, 6).map((m) => {
                      const done = submittedTodaySet.has(m.missionId);
                      return (
                        <button
                          key={m.missionId}
                          type="button"
                          onClick={() => setSelectedMission(m)}
                          className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-slate-400 transition-colors flex flex-col justify-between"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                {m.category} · {m.estimatedMinutes} min · {m.difficulty.toLowerCase()}
                              </p>
                              <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">{m.title}</h3>
                              <p className="text-xs text-slate-600 mt-1.5">{m.description}</p>
                            </div>
                            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                              +{m.rewardCoins}
                            </span>
                          </div>
                          <div className="mt-4 flex items-center justify-between text-xs">
                            <span className="text-slate-500">Proof: {m.proofType.replace('_', ' ').toLowerCase()}</span>
                            <span className={`font-semibold ${done ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {done ? 'Submitted today' : 'Start challenge'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {/* MISSIONS CATALOG VIEW */}
        {activeTab === 'missions' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                {isMaster ? 'Skill Challenges' : 'Offline Missions'}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Filtered automatically for {AGE_GROUP_LABELS[ageGroup]}.
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  categoryFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                All categories
              </button>
              {MISSION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredMissions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm text-slate-600">No missions in this category for your age group yet.</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMissions.map((m) => {
                  const done = submittedTodaySet.has(m.missionId);
                  return (
                    <button
                      key={m.missionId}
                      type="button"
                      onClick={() => setSelectedMission(m)}
                      className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-500 transition-colors flex flex-col justify-between"
                    >
                      <div>
                        <div className="text-xs text-slate-500 flex items-center gap-2">
                          <span>{m.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.estimatedMinutes} min</span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-slate-900 mt-1.5">{m.title}</h3>
                        <p className="text-xs text-slate-600 mt-1.5">{m.description}</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-700 tabular-nums">
                          <Coins className="h-4 w-4" /> +{m.rewardCoins}
                        </span>
                        <span className={`text-xs font-semibold ${done ? 'text-emerald-700' : 'text-teal-700'}`}>
                          {done ? 'Submitted' : 'Open mission'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* REWARDS & PROGRESS VIEW */}
        {activeTab === 'rewards' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-xs text-slate-500">Available balance</p>
                <p className="font-display text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {child.coinBalance}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-xs text-slate-500">Waiting for parent approval</p>
                <p className="font-display text-3xl font-extrabold text-amber-700 mt-1 tabular-nums">
                  {pendingCoins}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-xs text-slate-500">Redeemed on gifts</p>
                <p className="font-display text-3xl font-extrabold text-teal-700 mt-1 tabular-nums">
                  {child.redeemedCoins}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h2 className="font-display text-lg font-bold text-slate-900">Recent submissions</h2>
                </div>
                {submissions.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">Complete a mission to see your progress here.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {submissions.slice(0, 12).map((sub) => (
                      <li key={sub.submissionId} className="px-6 py-4 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{sub.missionTitle}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {sub.missionCategory} · +{sub.rewardCoins} coins
                          </p>
                          {sub.parentFeedback && (
                            <p className="text-xs text-teal-800 mt-1.5">Parent note: {sub.parentFeedback}</p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 ${
                            sub.status === 'APPROVED'
                              ? 'text-emerald-700'
                              : sub.status === 'REJECTED'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {sub.status === 'PENDING' ? <Clock className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          {sub.status === 'PENDING' ? 'Pending' : sub.status === 'APPROVED' ? 'Approved' : 'Try again'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h2 className="font-display text-lg font-bold text-slate-900">GiggleCoins history</h2>
                </div>
                {ledger.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">Coins appear here once your parent approves a mission.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {ledger.slice(0, 12).map((entry) => (
                      <li key={entry.entryId} className="px-6 py-4 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-slate-900">{entry.note}</p>
                          <p className="text-xs text-slate-500 tabular-nums">Balance after: {entry.balanceAfter}</p>
                        </div>
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                            entry.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {entry.amount >= 0 ? `+${entry.amount}` : entry.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {/* GIFT MARKETPLACE */}
        {activeTab === 'shop' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  Gifts & Rewards Marketplace
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Explore toys, books, sports, workshops, and family outings. Your parent approves every request.
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-right">
                <p className="text-[11px] font-medium text-amber-800">My Earned GiggleCoins</p>
                <p className="font-mono text-base font-bold text-amber-950 tabular-nums inline-flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-amber-600" /> {child.coinBalance}
                </p>
              </div>
            </div>

            {/* Search, Type, Sort & Age Filter Bar */}
            <div className="grid gap-3 md:grid-cols-12 items-center rounded-2xl border border-slate-200 bg-white p-3.5">
              <div className="md:col-span-5 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={giftSearch}
                  onChange={(e) => setGiftSearch(e.target.value)}
                  placeholder="Search gifts, passes, kits, workshops..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <select
                  value={giftTypeFilter}
                  onChange={(e) => setGiftTypeFilter(e.target.value as 'ALL' | RewardType)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">All reward types</option>
                  <option value="PHYSICAL">Physical gifts</option>
                  <option value="EXPERIENCE">Experience passes</option>
                  <option value="VOUCHER">Vouchers & tickets</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  value={giftSort}
                  onChange={(e) => setGiftSort(e.target.value as 'FEATURED' | 'PRICE_ASC' | 'PRICE_DESC' | 'NAME')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="FEATURED">Sort: Featured first</option>
                  <option value="PRICE_ASC">Price: Low to High</option>
                  <option value="PRICE_DESC">Price: High to Low</option>
                  <option value="NAME">Name: A to Z</option>
                </select>
              </div>
              <div className="md:col-span-2 flex justify-end">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ageMatchOnly}
                    onChange={(e) => setAgeMatchOnly(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600"
                  />
                  My age only
                </label>
              </div>
            </div>

            {/* 9-Category Strip + Wishlist */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setGiftCategory('ALL')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  giftCategory === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                All rewards
              </button>
              <button
                type="button"
                onClick={() => setGiftCategory('WISHLIST')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  giftCategory === 'WISHLIST'
                    ? 'bg-rose-600 text-white'
                    : 'bg-white border border-slate-200 text-rose-700 hover:bg-rose-50'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${giftCategory === 'WISHLIST' ? 'fill-white' : ''}`} />
                Wishlist ({wishlistIds.size})
              </button>
              {GIFT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setGiftCategory(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    giftCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  {giftCategory === 'WISHLIST'
                    ? 'Your wishlist is empty. Tap the heart on any gift to save it for later!'
                    : 'No rewards match these filters right now.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGiftSearch('');
                    setGiftCategory('ALL');
                    setGiftTypeFilter('ALL');
                    setAgeMatchOnly(false);
                  }}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((p) => {
                  const canAfford = child.coinBalance >= p.priceCoins;
                  const outOfStock = p.stockQuantity < 1;
                  const isSaved = wishlistIds.has(p.productId);
                  const isExpired = Boolean(p.expiryDate && p.expiryDate < todayKey);
                  return (
                    <div
                      key={p.productId}
                      className="group rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col hover:border-teal-400 transition-colors"
                    >
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setSelectedGift(p)}
                          className="block w-full text-left"
                        >
                          <ProductVisual product={p} className="aspect-[4/3]" showTypeTag />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleWishlist(p)}
                          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 border border-slate-200 text-slate-600 hover:text-rose-600 transition-colors"
                          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                        >
                          <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <button
                          type="button"
                          onClick={() => setSelectedGift(p)}
                          className="text-left block w-full"
                        >
                          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span>{p.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`tabular-nums ${outOfStock || isExpired ? 'text-rose-700 font-semibold' : ''}`}>
                              {isExpired ? 'Expired' : outOfStock ? 'Out of stock' : `${p.stockQuantity} left`}
                            </span>
                            {p.featured && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700 font-semibold">Featured</span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display text-lg font-bold text-slate-900 mt-1 line-clamp-1">
                            {p.name}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                            {p.description}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-2">
                            {p.rewardType ? REWARD_TYPE_LABELS[p.rewardType] : 'Physical gift'}
                            {p.expiryDate ? ` · Valid until ${p.expiryDate}` : ''}
                          </p>
                        </button>
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                            {p.priceCoins} coins
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedGift(p)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Details
                            </button>
                            <button
                              type="button"
                              disabled={outOfStock || isExpired || !canAfford || requestingGiftId === p.productId}
                              onClick={() => void handleRequestGift(p)}
                              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 ${accentBtn}`}
                            >
                              {isExpired
                                ? 'Expired'
                                : outOfStock
                                  ? 'Sold out'
                                  : !canAfford
                                    ? `+${p.priceCoins - child.coinBalance} needed`
                                    : requestingGiftId === p.productId
                                      ? '...'
                                      : 'Request'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {orders.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h2 className="font-display text-lg font-bold text-slate-900">My gift requests</h2>
                </div>
                <ul className="divide-y divide-slate-100">
                  {orders.map((ord) => (
                    <li key={ord.orderId} className="px-6 py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{ord.productName}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {ord.priceCoins} coins
                          {ord.rewardType ? ` · ${REWARD_TYPE_LABELS[ord.rewardType]}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-700">
                        {ord.status === 'REQUESTED_BY_CHILD'
                          ? 'Waiting for parent'
                          : ord.status === 'PARENT_APPROVED'
                            ? 'Approved by parent'
                            : ord.status === 'PARENT_REJECTED'
                              ? 'Not approved'
                              : ord.status === 'DISPATCHED'
                                ? ord.rewardType === 'EXPERIENCE' || ord.rewardType === 'VOUCHER'
                                  ? 'Pass issued'
                                  : 'On the way'
                                : ord.status === 'DELIVERED'
                                  ? 'Delivered'
                                  : ord.status === 'CANCELLED_REFUNDED'
                                    ? 'Refunded'
                                    : 'Being packed'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* AVATAR PICKER */}
        {activeTab === 'avatar' && (
          <div className="max-w-2xl space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 flex items-center gap-5">
              <AvatarBadge avatarKey={child.avatarKey} size="xl" />
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">{child.name}</h1>
                <p className="text-sm text-slate-600 mt-0.5">{AGE_GROUP_LABELS[ageGroup]}</p>
                <p className="text-xs text-slate-500 mt-2 inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Managed safely by your parent
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void handleAvatarChange(opt.key)}
                  className={`rounded-2xl border p-5 flex flex-col items-center gap-3 transition-colors ${
                    child.avatarKey === opt.key
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <AvatarBadge avatarKey={opt.key} size="lg" />
                  <span className="text-sm font-semibold text-slate-900">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md">
        <div
          className={`grid h-16 items-center ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? (isLittle ? 'text-amber-600' : 'text-teal-700') : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mission Detail & Proof Upload Modal */}
      {selectedMission && (
        <MissionModal
          mission={selectedMission}
          ageGroup={ageGroup}
          alreadySubmittedToday={!selectedAssignmentId && submittedTodaySet.has(selectedMission.missionId)}
          onClose={() => {
            setSelectedMission(null);
            setSelectedAssignmentId(undefined);
          }}
          onSubmit={(note, photo) => handleSubmitProof(selectedMission, note, photo)}
        />
      )}

      {/* Gift Profile Detail Modal */}
      {selectedGift && (
        <GiftDetailModal
          product={selectedGift}
          coinBalance={child.coinBalance}
          wishlisted={wishlistIds.has(selectedGift.productId)}
          requesting={requestingGiftId === selectedGift.productId}
          accentBtnClass={accentBtn}
          onClose={() => setSelectedGift(null)}
          onToggleWishlist={(p) => void handleToggleWishlist(p)}
          onRequestGift={async (p) => {
            await handleRequestGift(p);
            setSelectedGift(null);
          }}
        />
      )}

      {/* Kid-Safe Notification Centre Drawer */}
      {showNotifDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-slate-200">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-teal-700" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  {isLittle ? 'My Messages' : 'Notifications'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNotifDrawer(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close notifications"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 pt-3 flex items-center justify-between border-b border-slate-100">
              <div className="flex gap-5">
                <button
                  type="button"
                  onClick={() => setNotifTab('inbox')}
                  className={`pb-2.5 text-sm font-medium border-b-2 transition-colors ${
                    notifTab === 'inbox' ? 'border-teal-700 text-slate-900' : 'border-transparent text-slate-500'
                  }`}
                >
                  Inbox
                </button>
                <button
                  type="button"
                  onClick={() => setNotifTab('settings')}
                  className={`pb-2.5 text-sm font-medium border-b-2 transition-colors ${
                    notifTab === 'settings' ? 'border-teal-700 text-slate-900' : 'border-transparent text-slate-500'
                  }`}
                >
                  Preferences
                </button>
              </div>
              {notifTab === 'inbox' && notifications.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={async () => {
                    await markAllChildNotificationsRead(childLink.parentId, childLink.childId, notifications);
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                    notify('All messages marked read.', 'info');
                  }}
                  className="pb-2.5 text-xs font-semibold text-teal-700 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {notifTab === 'inbox' ? (
                notifications.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10">
                    {isLittle ? 'No messages yet. Complete an adventure!' : 'You are all caught up.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <li key={n.notificationId} className="py-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!n.read) {
                                await markChildNotificationRead(childLink.parentId, childLink.childId, n.notificationId);
                                setNotifications((prev) =>
                                  prev.map((x) => (x.notificationId === n.notificationId ? { ...x, read: true } : x)),
                                );
                              }
                              const link = n.deepLink || '';
                              if (link.includes('shop')) setActiveTab('shop');
                              else if (link.includes('rewards')) setActiveTab('rewards');
                              else if (link.includes('missions')) setActiveTab('missions');
                              else setActiveTab('home');
                              setShowNotifDrawer(false);
                            }}
                            className="text-left flex-1"
                          >
                            <p className={`text-sm ${n.read ? 'text-slate-700' : 'font-bold text-slate-900'}`}>
                              {n.title}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.body}</p>
                            <p className="text-[11px] text-teal-700 font-medium mt-1">
                              {n.kind.replaceAll('_', ' ')}
                            </p>
                          </button>
                          {!n.read && (
                            <span className="mt-1.5 text-[10px] font-semibold text-amber-700 shrink-0">NEW</span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                notifPrefs && (
                  <NotificationPreferencesPanel
                    prefs={notifPrefs}
                    deviceTokens={deviceTokens}
                    roleLabel="child"
                    onSave={async (next) => {
                      await saveNotificationPrefs(user.uid, next);
                      setNotifPrefs({ ...next, uid: user.uid });
                      notify('Notification preferences saved.', 'success');
                    }}
                  />
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
