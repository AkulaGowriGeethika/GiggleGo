import { FormEvent, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Layers,
  Lock,
  PhoneCall,
  Plus,
  Shield,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  ChildProfile,
  InterruptionEvent,
  RECREATIONAL_APPS_CATALOG,
  RestrictionPolicy,
  UsageLog,
} from '../../../types/gigglego';

interface ScreenTimePanelProps {
  child: ChildProfile;
  policy: RestrictionPolicy;
  usageLogs: UsageLog[];
  interruptionEvents: InterruptionEvent[];
  onSavePolicy: (next: Omit<RestrictionPolicy, 'policyVersion' | 'updatedAt'>) => Promise<void>;
  onLogUsage: (entry: Omit<UsageLog, 'updatedAt'>) => Promise<void>;
  onSwitchManagementMode: (mode: ChildProfile['managementMode']) => Promise<void>;
}

const REASON_LABELS: Record<InterruptionEvent['reason'], string> = {
  DAILY_LIMIT: 'Daily limit reached',
  CONTINUOUS_LIMIT: 'Continuous session limit',
  OUTSIDE_PERMITTED_HOURS: 'Outside permitted hours',
  BEDTIME: 'Bedtime window',
  STUDY_TIME: 'Study focus time',
  MANUAL_PAUSE: 'Paused by parent',
};

const MODE_LABELS: Record<InterruptionEvent['mode'], string> = {
  OVERLAY: 'Overlay break screen',
  DEVICE_OWNER_SUSPEND: 'Device Owner suspended',
  NOTIFICATION_FALLBACK: 'Notification fallback',
};

const ACTION_LABELS: Record<InterruptionEvent['actionTaken'], string> = {
  PENDING: 'Displayed',
  START_MISSION: 'Started offline mission',
  TAKE_BREAK: 'Took a break',
  PLAY_OUTSIDE: 'Went outside',
  ASK_PARENT: 'Asked a parent',
  DISMISSED: 'Dismissed',
  SUSPENDED: 'App suspended',
};

export function ScreenTimePanel({
  child,
  policy,
  usageLogs,
  interruptionEvents,
  onSavePolicy,
  onLogUsage,
  onSwitchManagementMode,
}: ScreenTimePanelProps) {
  const [dailyLimit, setDailyLimit] = useState(policy.dailyScreenLimitMins);
  const [continuousLimit, setContinuousLimit] = useState(policy.continuousUsageLimitMins ?? 25);
  const [breakInterval, setBreakInterval] = useState(policy.breakIntervalMins ?? 15);
  const [cooldownMins, setCooldownMins] = useState(policy.cooldownMins ?? 15);
  const [permittedStart, setPermittedStart] = useState(policy.permittedStart ?? '07:00');
  const [permittedEnd, setPermittedEnd] = useState(policy.permittedEnd ?? '21:00');
  const [bedtimeStart, setBedtimeStart] = useState(policy.bedtimeStart);
  const [bedtimeEnd, setBedtimeEnd] = useState(policy.bedtimeEnd);
  const [studyEnabled, setStudyEnabled] = useState(policy.studyScheduleEnabled);
  const [studyStart, setStudyStart] = useState(policy.studyStart);
  const [studyEnd, setStudyEnd] = useState(policy.studyEnd);
  const [allowedText, setAllowedText] = useState(policy.allowedApps.join(', '));
  const [restrictedText, setRestrictedText] = useState(policy.restrictedApps.join(', '));
  const [monitoredPackages, setMonitoredPackages] = useState<string[]>(
    policy.monitoredPackages ?? ['com.instagram.android', 'com.google.android.youtube', 'com.zhiliaoapp.musically'],
  );
  const [customPkg, setCustomPkg] = useState('');
  const [overlayEnabled, setOverlayEnabled] = useState(policy.overlayInterruptionEnabled ?? true);
  const [deviceOwnerSuspend, setDeviceOwnerSuspend] = useState(policy.deviceOwnerSuspendEnabled ?? false);
  const [paused, setPaused] = useState(policy.paused);
  const [emergencyActive, setEmergencyActive] = useState(policy.emergencyExceptionActive);
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [eduMins, setEduMins] = useState(30);
  const [entMins, setEntMins] = useState(25);
  const [offMins, setOffMins] = useState(40);
  const [logging, setLogging] = useState(false);

  const isManaged = child.managementMode === 'MANAGED_DEVICE_OWNER';

  const monitoredSummary = useMemo(() => {
    const labelMap = new Map(RECREATIONAL_APPS_CATALOG.map((a) => [a.packageName, a.label]));
    return monitoredPackages.map((pkg) => labelMap.get(pkg) ?? pkg);
  }, [monitoredPackages]);

  const togglePackage = (pkg: string) => {
    setMonitoredPackages((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg].slice(0, 30),
    );
  };

  const addCustomPackage = () => {
    const cleaned = customPkg.trim().toLowerCase();
    if (!cleaned || !/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(cleaned)) return;
    if (!monitoredPackages.includes(cleaned) && monitoredPackages.length < 30) {
      setMonitoredPackages((prev) => [...prev, cleaned]);
    }
    setCustomPkg('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePolicy({
        dailyScreenLimitMins: dailyLimit,
        continuousUsageLimitMins: continuousLimit,
        breakIntervalMins: breakInterval,
        cooldownMins,
        permittedStart,
        permittedEnd,
        bedtimeStart,
        bedtimeEnd,
        studyScheduleEnabled: studyEnabled,
        studyStart,
        studyEnd,
        allowedApps: allowedText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        restrictedApps: restrictedText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        monitoredPackages,
        overlayInterruptionEnabled: overlayEnabled,
        deviceOwnerSuspendEnabled: deviceOwnerSuspend,
        emergencyExceptionActive: emergencyActive,
        paused,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogToday = async (e: FormEvent) => {
    e.preventDefault();
    setLogging(true);
    try {
      const d = new Date();
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      await onLogUsage({
        dateKey,
        totalMinutes: eduMins + entMins,
        educationalMinutes: eduMins,
        entertainmentMinutes: entMins,
        offlineMissionMinutes: offMins,
      });
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Permission Status & Honest Enforcement Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {isManaged ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {isManaged
                  ? 'Android Enterprise Device Owner mode (hard app suspension)'
                  : 'Standard monitoring & overlay interruption mode'}
              </p>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                {isManaged
                  ? 'On an enrolled, factory-reset Android phone provisioned via Device Owner setup, GiggleGo calls official DevicePolicyManager.setPackagesSuspended() when limits are reached. Emergency calls and system accessibility remain exempted.'
                  : 'On standard Android phones, GiggleGo uses Usage Access + explicit Overlay permission to show an interactive, age-adaptive break screen over recreational apps (never reading chats, videos, or screen content). Stronger OS-level app suspension requires Android Enterprise Device Owner enrollment.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowEnrollmentModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Info className="h-3.5 w-3.5" />
              Enrollment guide
            </button>
            <button
              type="button"
              onClick={() =>
                void onSwitchManagementMode(isManaged ? 'UNMANAGED_MONITORING' : 'MANAGED_DEVICE_OWNER')
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              {isManaged ? 'Switch to Standard' : 'Mark Device Owner'}
            </button>
          </div>
        </div>

        {/* Live Permission Telemetry */}
        <div className="grid gap-3 sm:grid-cols-3 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-700 flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              Usage Access
            </span>
            <span
              className={`text-xs font-semibold ${
                child.usageAccessGranted ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {child.usageAccessGranted ? 'Granted' : 'Needs setup'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-700 flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              Overlay Break Screen
            </span>
            <span
              className={`text-xs font-semibold ${
                child.overlayPermissionGranted ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {child.overlayPermissionGranted ? 'Granted' : 'Fallback only'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-700 flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Device Owner
            </span>
            <span
              className={`text-xs font-semibold ${
                child.deviceOwnerEnrolled ? 'text-emerald-700' : 'text-slate-600'
              }`}
            >
              {child.deviceOwnerEnrolled ? 'Enrolled' : 'Not enrolled'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Policy Editor */}
        <form onSubmit={handleSave} className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Active interruption policy for {child.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Policy v{policy.policyVersion} · {monitoredPackages.length} monitored apps · Synced to Android Kids app
              </p>
            </div>
            <Smartphone className="h-5 w-5 text-slate-400" />
          </div>

          {/* Monitored Recreational Apps */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              Recreational apps to monitor &amp; interrupt
            </label>
            <p className="text-xs text-slate-500">
              GiggleGo reads only the foreground app package ID and usage duration—never screen content, Reels, chats, or gameplay.
            </p>
            <div className="flex flex-wrap gap-2">
              {RECREATIONAL_APPS_CATALOG.map((app) => {
                const selected = monitoredPackages.includes(app.packageName);
                return (
                  <button
                    key={app.packageName}
                    type="button"
                    onClick={() => togglePackage(app.packageName)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {selected ? '✓ ' : '+ '}
                    {app.label}
                    <span className="ml-1 text-[10px] text-slate-400">{app.category}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="Add Android package ID (e.g. com.example.game)"
                value={customPkg}
                onChange={(e) => setCustomPkg(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={addCustomPackage}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            {monitoredSummary.length > 0 && (
              <p className="text-[11px] text-slate-500">
                Active list: {monitoredSummary.join(', ')}
              </p>
            )}
          </div>

          {/* Limits & Cooldown */}
          <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-800">Daily limit</label>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">{dailyLimit} min</span>
              </div>
              <input
                type="range"
                min={15}
                max={480}
                step={15}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-800">Continuous session limit</label>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">{continuousLimit} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={continuousLimit}
                onChange={(e) => setContinuousLimit(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-800">Suggested break interval</label>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">{breakInterval} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={breakInterval}
                onChange={(e) => setBreakInterval(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-800">Cooldown between overlays</label>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">{cooldownMins} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={cooldownMins}
                onChange={(e) => setCooldownMins(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
          </div>

          {/* Permitted Hours & Bedtime */}
          <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Permitted hours start</label>
              <input
                type="time"
                value={permittedStart}
                onChange={(e) => setPermittedStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Permitted hours end</label>
              <input
                type="time"
                value={permittedEnd}
                onChange={(e) => setPermittedEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bedtime starts</label>
              <input
                type="time"
                value={bedtimeStart}
                onChange={(e) => setBedtimeStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bedtime ends</label>
              <input
                type="time"
                value={bedtimeEnd}
                onChange={(e) => setBedtimeEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={studyEnabled}
                onChange={(e) => setStudyEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              Enable study focus schedule
            </label>
            {studyEnabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Study start</label>
                  <input
                    type="time"
                    value={studyStart}
                    onChange={(e) => setStudyStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Study end</label>
                  <input
                    type="time"
                    value={studyEnd}
                    onChange={(e) => setStudyEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Allowed / exempted labels</label>
              <input
                type="text"
                value={allowedText}
                onChange={(e) => setAllowedText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Additional restricted labels</label>
              <input
                type="text"
                value={restrictedText}
                onChange={(e) => setRestrictedText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Enforcement toggles */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={overlayEnabled}
                onChange={(e) => setOverlayEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              Show branded overlay break screen when limits are reached (requires explicit overlay permission)
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={deviceOwnerSuspend}
                onChange={(e) => setDeviceOwnerSuspend(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-700"
              />
              Suspend selected apps via DevicePolicyManager (active only on enrolled Device Owner phones)
            </label>
            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={paused}
                  onChange={(e) => setPaused(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-600"
                />
                Pause monitoring / trigger break now
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={emergencyActive}
                  onChange={(e) => setEmergencyActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-700"
                />
                <PhoneCall className="h-3.5 w-3.5 text-teal-700" />
                Always exempt emergency dialer &amp; accessibility
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            <Shield className="h-4 w-4" />
            {saving ? 'Syncing policy...' : 'Save and sync active policy'}
          </button>
        </form>

        {/* Right Column: Chart, Logger, Interruption History */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Screen time vs. offline activity</h3>
            <p className="text-xs text-slate-500 mt-0.5">Minutes synced per day</p>
            <div className="mt-4 h-52">
              {usageLogs.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No usage snapshots logged yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usageLogs}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="dateKey" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="educationalMinutes" name="Educational" fill="#0F766E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="entertainmentMinutes" name="Entertainment" fill="#D97706" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="offlineMissionMinutes" name="Offline Missions" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Interruption History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">Interruption history</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {interruptionEvents.length} events
              </span>
            </div>
            {interruptionEvents.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                No screen-time interruptions recorded yet. Once the Android Kids app detects a monitored app crossing a limit, each overlay or suspension event appears here along with your child&apos;s chosen action.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {interruptionEvents.map((ev) => (
                  <div key={ev.eventId} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{ev.appLabel}</span>
                      <span className="text-[11px] font-mono text-teal-800 tabular-nums">{ev.minutesUsed} min</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {REASON_LABELS[ev.reason]} · {MODE_LABELS[ev.mode]}
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                      Action: {ACTION_LABELS[ev.actionTaken]}
                      {ev.createdAt?.toDate && (
                        <span> · {ev.createdAt.toDate().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleLogToday} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h3 className="font-display text-base font-bold text-slate-900">Log manual daily snapshot</h3>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Edu (min)</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={eduMins}
                  onChange={(e) => setEduMins(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Fun (min)</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={entMins}
                  onChange={(e) => setEntMins(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Offline (min)</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={offMins}
                  onChange={(e) => setOffMins(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={logging}
              className="w-full rounded-xl border border-slate-200 bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {logging ? 'Saving...' : 'Save daily snapshot'}
            </button>
          </form>
        </div>
      </div>

      {/* Device Owner Enrollment Explainer Modal */}
      {showEnrollmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Android Enterprise Device Owner enrollment
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Optional stronger restriction mode</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollmentModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
              <li>Back up the child&apos;s Android phone and perform a factory reset (required by Android OS).</li>
              <li>Do not add any Google account yet on the welcome screen.</li>
              <li>Install <strong>GiggleGo Kids</strong> (`com.gigglego.kids`) via Android Enterprise QR provisioning or USB ADB.</li>
              <li>
                Run the official device-owner command:
                <code className="mt-1 block rounded-lg bg-slate-100 p-2 font-mono text-[11px] text-slate-900 break-all">
                  adb shell dpm set-device-owner com.gigglego.kids/.screentime.GiggleGoDeviceAdminReceiver
                </code>
              </li>
              <li>Complete pairing with your 6-character code. Selected apps can now be suspended via <code>DevicePolicyManager</code> while keeping emergency calls and accessibility exempt.</li>
            </ol>
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
              Ordinary app installs without Device Owner enrollment cannot permanently block uninstall or suspend other apps. On standard phones, GiggleGo honestly relies on Usage Access + explicit overlay permission (or a notification fallback when overlay is denied).
            </p>
            <button
              type="button"
              onClick={() => setShowEnrollmentModal(false)}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
