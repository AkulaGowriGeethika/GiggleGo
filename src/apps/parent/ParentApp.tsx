import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  Gift,
  LayoutDashboard,
  Link2,
  ListTodo,
  LogOut,
  Plus,
  Shield,
  Unlink,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatFriendlyError } from '../../lib/firebase';
import {
  assignTaskToChild,
  awardParentBonusCoins,
  createChildProfile,
  createSupportTicket,
  deleteAssignedTask,
  deleteProofPhoto,
  ensureUserAccount,
  generatePairingCode,
  getNotificationPrefs,
  getProofPhoto,
  getRestrictionPolicy,
  getSubscription,
  grantAllowanceCreditToChild,
  listActivePairingCodes,
  listAssignedTasks,
  listChildren,
  listCreditTransactions,
  listDeviceTokens,
  listInterruptionEvents,
  listMissions,
  listOrdersForParent,
  listParentNotifications,
  listParentSupportTickets,
  listSubmissions,
  listSubscriptionPlans,
  listUsageLogs,
  listWalletLedger,
  markAllParentNotificationsRead,
  markNotificationRead,
  recordUsageLog,
  renewSubscriptionAllowance,
  reviewGiftOrderAtomic,
  reviewSubmissionAtomic,
  revokeChildDeviceLink,
  saveNotificationPrefs,
  saveRestrictionPolicy,
  updateAssignedTaskStatus,
  updateChildProfile,
  updateSubscriptionPlan,
} from '../../lib/gigglegoService';
import {
  AGE_GROUP_LABELS,
  AssignedTask,
  AvatarKey,
  ChildProfile,
  CreditTransaction,
  DeviceToken,
  GiftOrder,
  InterruptionEvent,
  Mission,
  NotificationPreferences,
  PairingCode,
  ParentNotification,
  RestrictionPolicy,
  Subscription,
  SubscriptionPlanConfig,
  SupportTicket,
  TaskSubmission,
  UsageLog,
  WalletLedgerEntry,
} from '../../types/gigglego';
import { AVATAR_OPTIONS, AvatarBadge } from '../../components/ui/AvatarBadge';
import { NotificationPreferencesPanel } from '../../components/ui/NotificationPreferencesPanel';
import { useToast } from '../../components/ui/ToastProvider';
import { AssignTasksPanel } from './components/AssignTasksPanel';
import { ScreenTimePanel } from './components/ScreenTimePanel';
import { ApprovalsAndWalletPanel } from './components/ApprovalsAndWalletPanel';

type ParentTab = 'overview' | 'children' | 'assign' | 'screentime' | 'approvals' | 'wallet' | 'notifications' | 'subscription';

export function ParentApp({ onExitToLauncher }: { onExitToLauncher: () => void }) {
  const { user, authReady, signInGoogle, signingIn, logOut } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<ParentTab>('overview');
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [policy, setPolicy] = useState<RestrictionPolicy | null>(null);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [interruptionEvents, setInterruptionEvents] = useState<InterruptionEvent[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<AssignedTask[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [orders, setOrders] = useState<GiftOrder[]>([]);
  const [pairings, setPairings] = useState<PairingCode[]>([]);
  const [notifications, setNotifications] = useState<ParentNotification[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences | null>(null);
  const [deviceTokens, setDeviceTokens] = useState<DeviceToken[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [creditTxs, setCreditTxs] = useState<CreditTransaction[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);

  // Add child form state
  const [showAddChild, setShowAddChild] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState(8);
  const [newAvatar, setNewAvatar] = useState<AvatarKey>('fox');
  const [newInterests, setNewInterests] = useState('Reading, Nature');
  const [newDevice, setNewDevice] = useState('Android Phone');
  const [newConsent, setNewConsent] = useState(false);
  const [creatingChild, setCreatingChild] = useState(false);

  // Support ticket state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  const loadParentWorkspace = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      await ensureUserAccount('PARENT');
      const [kids, ords, codes, notifs, sub, tkts, prefs, tokens, mList, pList, crList] = await Promise.all([
        listChildren(user.uid),
        listOrdersForParent(user.uid),
        listActivePairingCodes(user.uid),
        listParentNotifications(user.uid),
        getSubscription(user.uid),
        listParentSupportTickets(user.uid),
        getNotificationPrefs(user.uid),
        listDeviceTokens(user.uid),
        listMissions(),
        listSubscriptionPlans(),
        listCreditTransactions(user.uid),
      ]);
      setChildren(kids);
      setOrders(ords);
      setPairings(codes);
      setNotifications(notifs);
      setSubscription(sub);
      setTickets(tkts);
      setNotifPrefs(prefs);
      setDeviceTokens(tokens);
      setMissions(mList);
      setPlans(pList);
      setCreditTxs(crList);

      const activeId = selectedChildId && kids.some((k) => k.childId === selectedChildId)
        ? selectedChildId
        : kids[0]?.childId || '';
      setSelectedChildId(activeId);

      if (activeId) {
        const [pol, logs, subs, led, asg, ints] = await Promise.all([
          getRestrictionPolicy(user.uid, activeId),
          listUsageLogs(user.uid, activeId),
          listSubmissions(user.uid, activeId),
          listWalletLedger(user.uid, activeId),
          listAssignedTasks(user.uid, activeId).catch(() => []),
          listInterruptionEvents(user.uid, activeId).catch(() => []),
        ]);
        setPolicy(pol);
        setUsageLogs(logs);
        setSubmissions(subs);
        setLedger(led);
        setAssignedTasks(asg);
        setInterruptionEvents(ints);
      } else {
        setPolicy(null);
        setUsageLogs([]);
        setInterruptionEvents([]);
        setSubmissions([]);
        setLedger([]);
        setAssignedTasks([]);
      }
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, selectedChildId, notify]);

  useEffect(() => {
    if (authReady && user) {
      void loadParentWorkspace();
    }
  }, [authReady, user, loadParentWorkspace]);

  const activeChild = children.find((c) => c.childId === selectedChildId) ?? null;

  const handleCreateChild = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!newConsent) {
      notify('Please confirm parental consent to create a child profile.', 'error');
      return;
    }
    setCreatingChild(true);
    try {
      const created = await createChildProfile(user.uid, {
        name: newName,
        age: newAge,
        avatarKey: newAvatar,
        interests: newInterests
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8),
        deviceName: newDevice,
        managementMode: 'UNMANAGED_MONITORING',
        dailyScreenLimitMins: 90,
        consentGranted: true,
      });
      setNewName('');
      setNewConsent(false);
      setShowAddChild(false);
      setSelectedChildId(created.childId);
      notify(`Added ${created.name}. Generate a pairing code to connect their device.`, 'success');
      await loadParentWorkspace();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    } finally {
      setCreatingChild(false);
    }
  };

  const handleIssuePairing = async (kid: ChildProfile) => {
    if (!user) return;
    try {
      const code = await generatePairingCode(user.uid, kid.childId, kid.name);
      notify(`Pairing code ${code.code} created for ${kid.name}.`, 'success');
      await loadParentWorkspace();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`Copied code ${code}`, 'success');
    } catch {
      notify(`Code: ${code}`, 'info');
    }
  };

  const handleSupportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      await createSupportTicket(user.uid, ticketSubject, ticketMessage);
      setTicketSubject('');
      setTicketMessage('');
      notify('Support request sent to the GiggleGo team.', 'success');
      await loadParentWorkspace();
    } catch (err) {
      notify(formatFriendlyError(err), 'error');
    }
  };

  // Independent Parent Auth Screen
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-600">Checking parent session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8">
          <div className="flex items-center justify-between mb-6">
            <span className="font-display text-xl font-extrabold text-slate-900">GiggleGo Parent</span>
            <Shield className="h-5 w-5 text-teal-700" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Parent portal sign-in</h1>
          <p className="text-sm text-slate-600 mt-2">
            Manage linked children, screen-time rules, task approvals, and gift redemptions securely.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInGoogle().catch((e) => notify(formatFriendlyError(e), 'error'))}
            className="mt-6 w-full rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            onClick={onExitToLauncher}
            className="mt-4 w-full text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Back to portal selector
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: ParentTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'children', label: 'Children', icon: Users },
    { id: 'assign', label: 'Assign Tasks', icon: ListTodo },
    { id: 'screentime', label: 'Screen Time', icon: Clock },
    { id: 'approvals', label: 'Approvals', icon: ClipboardCheck },
    { id: 'wallet', label: 'Wallet & Gifts', icon: Gift },
    { id: 'notifications', label: 'Alerts', icon: Bell },
    { id: 'subscription', label: 'Plan & Support', icon: CreditCard },
  ];

  const openDeepLink = (deepLink?: string) => {
    if (!deepLink) return;
    if (deepLink.includes('approvals')) setTab('approvals');
    else if (deepLink.includes('wallet')) setTab('wallet');
    else if (deepLink.includes('screentime')) setTab('screentime');
    else if (deepLink.includes('subscription')) setTab('subscription');
    else if (deepLink.includes('children')) setTab('children');
  };

  const pendingSubCount = submissions.filter((s) => s.status === 'PENDING').length;
  const pendingOrderCount = orders.filter((o) => o.status === 'REQUESTED_BY_CHILD').length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100">
          <button
            type="button"
            onClick={onExitToLauncher}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900"
          >
            GiggleGo
          </button>
          <span className="text-xs font-medium text-teal-700">Parent</span>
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
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-teal-50 text-teal-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <p className="text-xs text-slate-500 truncate">{user.email}</p>
          <button
            type="button"
            onClick={() => void logOut()}
            className="flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {navItems.find((i) => i.id === tab)?.label}
            </h1>
            {children.length > 0 && (
              <select
                value={selectedChildId}
                onChange={(e) => setSelectedChildId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                aria-label="Select child"
              >
                {children.map((kid) => (
                  <option key={kid.childId} value={kid.childId}>
                    {kid.name} ({kid.age}y)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab('notifications')}
              className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-teal-700 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadNotifs}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('children');
                setShowAddChild(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Add child
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {loading && children.length === 0 ? (
            <p className="text-sm text-slate-500">Loading family dashboard...</p>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Linked children</p>
                      <p className="font-display text-2xl font-bold tabular-nums mt-1">{children.length}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Pending task approvals</p>
                      <p className="font-display text-2xl font-bold tabular-nums mt-1 text-amber-700">{pendingSubCount}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Pending gift requests</p>
                      <p className="font-display text-2xl font-bold tabular-nums mt-1 text-teal-700">{pendingOrderCount}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Active plan</p>
                      <p className="font-display text-lg font-bold mt-1">{subscription?.planName ?? 'Explorer Free'}</p>
                    </div>
                  </div>

                  {children.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
                      <h2 className="font-display text-xl font-bold text-slate-900">Add your first child profile</h2>
                      <p className="text-sm text-slate-600 max-w-md mx-auto">
                        Set their age so GiggleGo Kids automatically adapts, then generate a single-use pairing code to connect their device.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('children');
                          setShowAddChild(true);
                        }}
                        className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                      >
                        Add child profile
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-6 lg:grid-cols-12">
                      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100">
                          <h2 className="font-display text-base font-bold text-slate-900">Family profiles</h2>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {children.map((kid) => (
                            <div key={kid.childId} className="p-5 flex items-center justify-between gap-4">
                              <div className="flex items-center gap-3.5">
                                <AvatarBadge avatarKey={kid.avatarKey} size="md" />
                                <div>
                                  <p className="font-semibold text-slate-900">{kid.name}</p>
                                  <p className="text-xs text-slate-500">
                                    Age {kid.age} · {AGE_GROUP_LABELS[kid.ageGroup]}
                                  </p>
                                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                                    {kid.pairedChildUid ? 'Device paired' : 'Not paired yet'} · Limit {kid.dailyScreenLimitMins}m/day
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                                {kid.coinBalance} coins
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                          <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                            <Bell className="h-4 w-4 text-slate-500" /> Notifications
                          </h2>
                          <span className="text-xs text-slate-500 tabular-nums">{unreadNotifs} unread</span>
                        </div>
                        {notifications.length === 0 ? (
                          <p className="p-6 text-sm text-slate-500">No alerts yet.</p>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {notifications.slice(0, 8).map((n) => (
                              <li key={n.notificationId} className="p-4 flex items-start justify-between gap-3">
                                <div>
                                  <p className={`text-sm ${n.read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                                    {n.title}
                                  </p>
                                  <p className="text-xs text-slate-500 mt-0.5">{n.body}</p>
                                </div>
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await markNotificationRead(user.uid, n.notificationId);
                                      await loadParentWorkspace();
                                    }}
                                    className="text-xs font-medium text-teal-700 hover:underline shrink-0"
                                  >
                                    Mark read
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CHILDREN & PAIRING */}
              {tab === 'children' && (
                <div className="space-y-6">
                  {showAddChild && (
                    <form
                      onSubmit={handleCreateChild}
                      className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
                    >
                      <h2 className="font-display text-lg font-bold text-slate-900">Add a child profile</h2>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Child&apos;s first name</label>
                          <input
                            type="text"
                            required
                            maxLength={60}
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Age (4–14)</label>
                          <input
                            type="number"
                            min={4}
                            max={14}
                            required
                            value={newAge}
                            onChange={(e) => setNewAge(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Device label</label>
                          <input
                            type="text"
                            maxLength={80}
                            value={newDevice}
                            onChange={(e) => setNewDevice(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Interests (comma-separated)</label>
                          <input
                            type="text"
                            value={newInterests}
                            onChange={(e) => setNewInterests(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Starter avatar</label>
                          <select
                            value={newAvatar}
                            onChange={(e) => setNewAvatar(e.target.value as AvatarKey)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          >
                            {AVATAR_OPTIONS.map((o) => (
                              <option key={o.key} value={o.key}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <label className="flex items-start gap-2.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={newConsent}
                          onChange={(e) => setNewConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded accent-teal-700"
                        />
                        <span>
                          I am the parent or legal guardian and give consent for GiggleGo to store minimal profile data and private proof photos accessible only to me.
                        </span>
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={creatingChild}
                          className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          {creatingChild ? 'Creating...' : 'Create profile'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddChild(false)}
                          className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid gap-5 md:grid-cols-2">
                    {children.map((kid) => {
                      const kidCodes = pairings.filter((p) => p.childId === kid.childId && !p.used);
                      return (
                        <div key={kid.childId} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <AvatarBadge avatarKey={kid.avatarKey} size="lg" />
                              <div>
                                <h3 className="font-display text-xl font-bold text-slate-900">{kid.name}</h3>
                                <p className="text-xs text-slate-500">{AGE_GROUP_LABELS[kid.ageGroup]}</p>
                              </div>
                            </div>
                            <select
                              value={kid.age}
                              onChange={async (e) => {
                                const age = Number(e.target.value);
                                await updateChildProfile(user.uid, kid.childId, { age });
                                notify(`Updated ${kid.name}'s age to ${age}. Kids App adapts automatically.`, 'success');
                                await loadParentWorkspace();
                              }}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium"
                              aria-label={`Change age for ${kid.name}`}
                            >
                              {Array.from({ length: 11 }, (_, i) => i + 4).map((a) => (
                                <option key={a} value={a}>
                                  Age {a}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="text-xs text-slate-600 space-y-1">
                            <p>Device: {kid.deviceName}</p>
                            <p>
                              Status:{' '}
                              <span className={kid.pairedChildUid ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                {kid.pairedChildUid ? 'Paired to child account' : 'Awaiting device pairing'}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => void handleIssuePairing(kid)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              <Link2 className="h-3.5 w-3.5" /> Generate pairing code
                            </button>
                            {kid.pairedChildUid && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await revokeChildDeviceLink(user.uid, kid.childId, kid.pairedChildUid);
                                  notify(`Unlinked device from ${kid.name}.`, 'info');
                                  await loadParentWorkspace();
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <Unlink className="h-3.5 w-3.5" /> Unlink device
                              </button>
                            )}
                          </div>

                          {kidCodes.length > 0 && (
                            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                              <p className="text-[11px] font-medium text-slate-500">Unused pairing codes (valid 24h)</p>
                              {kidCodes.map((c) => (
                                <div key={c.code} className="flex items-center justify-between gap-3">
                                  <span className="font-mono text-base font-bold tracking-[0.2em] text-slate-900">
                                    {c.code}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void copyCode(c.code)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                                  >
                                    <Copy className="h-3.5 w-3.5" /> Copy
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ASSIGN TASKS */}
              {tab === 'assign' &&
                (activeChild ? (
                  <AssignTasksPanel
                    child={activeChild}
                    missions={missions}
                    assignedTasks={assignedTasks}
                    onAssign={async (input) => {
                      await assignTaskToChild(user.uid, activeChild, input);
                      notify(`Task "${input.title}" allotted to ${activeChild.name}!`, 'success');
                      await loadParentWorkspace();
                    }}
                    onUpdateStatus={async (assignmentId, status) => {
                      await updateAssignedTaskStatus(user.uid, activeChild.childId, assignmentId, status);
                      notify(`Task status updated to ${status}.`, 'info');
                      await loadParentWorkspace();
                    }}
                    onDelete={async (assignmentId) => {
                      await deleteAssignedTask(user.uid, activeChild.childId, assignmentId);
                      notify('Assigned task removed.', 'info');
                      await loadParentWorkspace();
                    }}
                    onJumpToApprovals={() => setTab('approvals')}
                  />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                    Add a child first to allot tasks to them.
                  </div>
                ))}

              {/* SCREEN TIME */}
              {tab === 'screentime' &&
                (activeChild && policy ? (
                  <ScreenTimePanel
                    child={activeChild}
                    policy={policy}
                    usageLogs={usageLogs}
                    interruptionEvents={interruptionEvents}
                    onSavePolicy={async (next) => {
                      await saveRestrictionPolicy(user.uid, activeChild.childId, next, policy.policyVersion);
                      notify('Policy saved and synced to child device.', 'success');
                      await loadParentWorkspace();
                    }}
                    onLogUsage={async (entry) => {
                      await recordUsageLog(user.uid, activeChild.childId, entry);
                      notify('Daily usage snapshot updated.', 'success');
                      await loadParentWorkspace();
                    }}
                    onSwitchManagementMode={async (mode) => {
                      await updateChildProfile(user.uid, activeChild.childId, { managementMode: mode });
                      notify('Updated device management mode.', 'success');
                      await loadParentWorkspace();
                    }}
                  />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                    Add a child first to manage screen-time schedules and device policies.
                  </div>
                ))}

              {/* TASK APPROVALS */}
              {tab === 'approvals' &&
                (activeChild ? (
                  <ApprovalsAndWalletPanel
                    mode="approvals"
                    child={activeChild}
                    submissions={submissions}
                    ledger={ledger}
                    orders={orders}
                    onLoadProofPhoto={(id) => getProofPhoto(user.uid, activeChild.childId, id)}
                    onDeleteProofPhoto={async (id) => {
                      await deleteProofPhoto(user.uid, activeChild.childId, id);
                      notify('Proof photo permanently deleted.', 'success');
                    }}
                    onReviewSubmission={async (id, decision, fb) => {
                      await reviewSubmissionAtomic(user.uid, activeChild.childId, id, decision, fb);
                      notify(
                        decision === 'APPROVED' ? 'Approved and GiggleCoins credited!' : 'Submission returned.',
                        decision === 'APPROVED' ? 'success' : 'info',
                      );
                      await loadParentWorkspace();
                    }}
                    onAwardBonus={async () => {}}
                    onReviewOrder={async () => {}}
                  />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                    Add a child to review task submissions.
                  </div>
                ))}

              {/* WALLET & GIFTS */}
              {tab === 'wallet' &&
                (activeChild ? (
                  <ApprovalsAndWalletPanel
                    mode="wallet"
                    child={activeChild}
                    subscription={subscription}
                    submissions={submissions}
                    ledger={ledger}
                    orders={orders}
                    onLoadProofPhoto={async () => null}
                    onDeleteProofPhoto={async () => {}}
                    onReviewSubmission={async () => {}}
                    onAwardBonus={async (amount, note) => {
                      await awardParentBonusCoins(user.uid, activeChild.childId, amount, note);
                      notify(`Awarded +${amount} bonus coins to ${activeChild.name}.`, 'success');
                      await loadParentWorkspace();
                    }}
                    onGrantAllowance={async (amount, note) => {
                      await grantAllowanceCreditToChild(user.uid, activeChild.childId, amount, note);
                      notify(`Granted ${amount} allowance credits to ${activeChild.name}.`, 'success');
                      await loadParentWorkspace();
                    }}
                    onReviewOrder={async (orderId, decision, note) => {
                      await reviewGiftOrderAtomic(user.uid, orderId, decision, note);
                      notify(
                        decision === 'PARENT_APPROVED' ? 'Gift approved and stock reserved!' : 'Gift request declined.',
                        decision === 'PARENT_APPROVED' ? 'success' : 'info',
                      );
                      await loadParentWorkspace();
                    }}
                  />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                    Add a child to manage GiggleCoins and gifts.
                  </div>
                ))}

              {/* NOTIFICATIONS & PREFERENCES */}
              {tab === 'notifications' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-lg font-bold text-slate-900">Notification centre</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Lock-screen push previews never include proof photos or sensitive family notes.
                        </p>
                      </div>
                      {unreadNotifs > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markAllParentNotificationsRead(user.uid, notifications);
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                            notify('All notifications marked read.', 'info');
                          }}
                          className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <p className="p-8 text-sm text-slate-500 text-center">No notifications yet.</p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {notifications.map((n) => (
                          <li key={n.notificationId} className="px-6 py-4 flex items-start justify-between gap-4">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!n.read) {
                                  await markNotificationRead(user.uid, n.notificationId);
                                  setNotifications((prev) =>
                                    prev.map((x) => (x.notificationId === n.notificationId ? { ...x, read: true } : x)),
                                  );
                                }
                                openDeepLink(n.deepLink);
                              }}
                              className="text-left flex-1"
                            >
                              <p className={`text-sm ${n.read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                                {n.title}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
                              <p className="text-[11px] text-slate-500 mt-1">
                                {n.kind} · Lock screen: {n.lockScreenSummary || 'New GiggleGo update'}
                              </p>
                            </button>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await markNotificationRead(user.uid, n.notificationId);
                                  setNotifications((prev) =>
                                    prev.map((x) => (x.notificationId === n.notificationId ? { ...x, read: true } : x)),
                                  );
                                }}
                                className="text-xs font-medium text-teal-700 hover:underline shrink-0"
                              >
                                Mark read
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {notifPrefs && (
                    <NotificationPreferencesPanel
                      prefs={notifPrefs}
                      deviceTokens={deviceTokens}
                      roleLabel="parent"
                      onSave={async (next) => {
                        await saveNotificationPrefs(user.uid, next);
                        setNotifPrefs({ ...next, uid: user.uid });
                        notify('Notification preferences saved.', 'success');
                      }}
                    />
                  )}
                </div>
              )}

              {/* SUBSCRIPTION & SUPPORT */}
              {tab === 'subscription' && (
                <div className="space-y-8">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                    <strong>Billing integration note:</strong> Selecting or renewing a plan updates your stored GiggleGo subscription record and monthly credit limits dynamically. Live card payments and automated renewals require connecting Stripe or Google Play Billing credentials.
                  </div>

                  {/* Active Plan Credit Allowance & Limits Summary */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-6">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-teal-700">Current Subscription Allowance Wallet</p>
                      <h2 className="font-display text-2xl font-bold text-slate-900">
                        {subscription?.planName ?? 'Explorer Free'}
                      </h2>
                      <p className="text-xs text-slate-600 tabular-nums">
                        Profiles: {children.length}/{subscription?.maxChildren ?? 1} · Earning limit:{' '}
                        {subscription?.monthlyEarningLimit ?? 350}/mo · Redemption limit:{' '}
                        {subscription?.monthlyRedemptionLimit ?? 300}/mo · Reporting:{' '}
                        {subscription?.reportingLevel ?? 'BASIC'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-6">
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500">Allowance remaining</p>
                        <p className="font-mono text-2xl font-bold text-teal-800 tabular-nums">
                          {subscription?.allowanceRemaining ?? subscription?.monthlyCoinAllowance ?? 0}
                          <span className="text-xs font-normal text-slate-500 ml-1">
                            / {subscription?.monthlyCoinAllowance ?? 0}
                          </span>
                        </p>
                      </div>
                      {subscription && (
                        <button
                          type="button"
                          onClick={async () => {
                            await renewSubscriptionAllowance(user.uid);
                            notify('Billing cycle renewed and monthly reward allowance reset.', 'success');
                            await loadParentWorkspace();
                          }}
                          className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                        >
                          Renew cycle
                        </button>
                      )}
                    </div>
                  </section>

                  <div className="grid gap-5 md:grid-cols-3">
                    {plans.map((plan) => {
                      const active = (subscription?.planId ?? 'EXPLORER_FREE') === plan.planId;
                      return (
                        <div
                          key={plan.planId}
                          className={`rounded-2xl border p-6 flex flex-col justify-between bg-white ${
                            active ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-medium text-teal-700">{plan.audience}</p>
                            <h3 className="font-display text-xl font-bold text-slate-900 mt-1">{plan.planName}</h3>
                            <p className="mt-3 flex items-baseline gap-1">
                              <span className="font-display text-3xl font-extrabold tabular-nums">
                                ${plan.monthlyPriceUsd}
                              </span>
                              <span className="text-xs text-slate-500">/ month</span>
                            </p>
                            <p className="mt-2 text-xs text-slate-600 tabular-nums">
                              Up to {plan.maxChildren} child{plan.maxChildren === 1 ? '' : 'ren'} ·{' '}
                              {plan.monthlyCoinAllowance} allowance credits/mo
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              Earn cap {plan.monthlyEarningLimit} · Redeem cap {plan.monthlyRedemptionLimit} ·{' '}
                              {plan.reportingLevel} reports
                            </p>
                            <ul className="mt-4 space-y-2 text-xs text-slate-700">
                              {plan.highlights.map((h) => (
                                <li key={h} className="flex items-start gap-2">
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                  <span>{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <button
                            type="button"
                            disabled={active}
                            onClick={async () => {
                              await updateSubscriptionPlan(user.uid, plan.planId);
                              notify(`Plan updated to ${plan.planName}. Credit limits refreshed.`, 'success');
                              await loadParentWorkspace();
                            }}
                            className={`mt-6 w-full rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                              active
                                ? 'bg-slate-100 text-slate-500 cursor-default'
                                : 'bg-teal-700 text-white hover:bg-teal-800'
                            }`}
                          >
                            {active ? 'Current plan' : `Select ${plan.planName}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Subscription Credit Transactions Ledger */}
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Subscription credit transactions
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Separate immutable ledger tracking plan allowance credits, grants, and cycle resets.
                      </p>
                    </div>
                    {creditTxs.length === 0 ? (
                      <p className="p-6 text-sm text-slate-500">
                        No allowance transactions yet. Select or renew a plan to record your cycle.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs text-slate-500">
                            <tr>
                              <th className="px-6 py-3 font-medium">Type</th>
                              <th className="px-6 py-3 font-medium">Note</th>
                              <th className="px-6 py-3 font-medium text-right">Amount</th>
                              <th className="px-6 py-3 font-medium text-right">Allowance left</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {creditTxs.map((tx) => (
                              <tr key={tx.txId}>
                                <td className="px-6 py-3 text-xs text-slate-600">{tx.type.replaceAll('_', ' ')}</td>
                                <td className="px-6 py-3 text-slate-900">{tx.note}</td>
                                <td
                                  className={`px-6 py-3 text-right font-mono font-semibold tabular-nums ${
                                    tx.amount >= 0 ? 'text-teal-700' : 'text-rose-700'
                                  }`}
                                >
                                  {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                                </td>
                                <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-700">
                                  {tx.balanceAfter}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <form
                      onSubmit={handleSupportSubmit}
                      className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
                    >
                      <h2 className="font-display text-lg font-bold text-slate-900">Contact GiggleGo support</h2>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        placeholder="Subject"
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                      />
                      <textarea
                        rows={4}
                        required
                        minLength={5}
                        maxLength={600}
                        placeholder="How can we help with device setup, rewards, or orders?"
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                      >
                        Send support request
                      </button>
                    </form>

                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-100">
                        <h2 className="font-display text-base font-bold text-slate-900">Your support tickets</h2>
                      </div>
                      {tickets.length === 0 ? (
                        <p className="p-6 text-sm text-slate-500">No support requests submitted.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {tickets.map((t) => (
                            <li key={t.ticketId} className="p-5 space-y-1.5">
                              <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-semibold text-slate-900">{t.subject}</p>
                                <span className="text-xs font-semibold text-teal-700">{t.status}</span>
                              </div>
                              <p className="text-xs text-slate-600">{t.message}</p>
                              {t.adminReply && (
                                <p className="text-xs text-emerald-800 pt-1">Reply: {t.adminReply}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white">
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  tab === item.id ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
