import { FormEvent, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Clock, Shield, ShieldCheck, Smartphone } from 'lucide-react';
import { ChildProfile, RestrictionPolicy, UsageLog } from '../../../types/gigglego';

interface ScreenTimePanelProps {
  child: ChildProfile;
  policy: RestrictionPolicy;
  usageLogs: UsageLog[];
  onSavePolicy: (next: Omit<RestrictionPolicy, 'policyVersion' | 'updatedAt'>) => Promise<void>;
  onLogUsage: (entry: Omit<UsageLog, 'updatedAt'>) => Promise<void>;
  onSwitchManagementMode: (mode: ChildProfile['managementMode']) => Promise<void>;
}

export function ScreenTimePanel({
  child,
  policy,
  usageLogs,
  onSavePolicy,
  onLogUsage,
  onSwitchManagementMode,
}: ScreenTimePanelProps) {
  const [dailyLimit, setDailyLimit] = useState(policy.dailyScreenLimitMins);
  const [bedtimeStart, setBedtimeStart] = useState(policy.bedtimeStart);
  const [bedtimeEnd, setBedtimeEnd] = useState(policy.bedtimeEnd);
  const [studyEnabled, setStudyEnabled] = useState(policy.studyScheduleEnabled);
  const [studyStart, setStudyStart] = useState(policy.studyStart);
  const [studyEnd, setStudyEnd] = useState(policy.studyEnd);
  const [allowedText, setAllowedText] = useState(policy.allowedApps.join(', '));
  const [restrictedText, setRestrictedText] = useState(policy.restrictedApps.join(', '));
  const [paused, setPaused] = useState(policy.paused);
  const [emergencyActive, setEmergencyActive] = useState(policy.emergencyExceptionActive);
  const [saving, setSaving] = useState(false);

  const [eduMins, setEduMins] = useState(30);
  const [entMins, setEntMins] = useState(25);
  const [offMins, setOffMins] = useState(40);
  const [logging, setLogging] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePolicy({
        dailyScreenLimitMins: dailyLimit,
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

  const isManaged = child.managementMode === 'MANAGED_DEVICE_OWNER';

  return (
    <div className="space-y-6">
      {/* Honest Device Management Enrollment Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {isManaged ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {isManaged ? 'Managed Device Owner mode (hard enforcement)' : 'Unmanaged monitoring mode (reminders only)'}
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              {isManaged
                ? 'On a factory-reset Android phone provisioned via Android Enterprise Device Owner QR setup, policies synced here are enforced at the OS level and cannot be disabled by the child.'
                : 'Standard Android permissions cannot block arbitrary apps across all manufacturers. Enable Device Owner provisioning during device setup for strong enforcement; otherwise GiggleGo provides usage tracking and parent-visible reminders.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            void onSwitchManagementMode(isManaged ? 'UNMANAGED_MONITORING' : 'MANAGED_DEVICE_OWNER')
          }
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
        >
          {isManaged ? 'Switch to Unmanaged' : 'Mark as Device Owner'}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Policy Editor */}
        <form onSubmit={handleSave} className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Restriction policy for {child.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Policy version {policy.policyVersion} · Synced to paired child device
              </p>
            </div>
            <Smartphone className="h-5 w-5 text-slate-400" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-800">Daily screen-time limit</label>
              <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums">{dailyLimit} min</span>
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
            <div className="flex justify-between text-[11px] text-slate-400 mt-1 tabular-nums">
              <span>15 min</span>
              <span>4 hours</span>
              <span>8 hours</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Allowed apps (comma-separated)</label>
              <input
                type="text"
                value={allowedText}
                onChange={(e) => setAllowedText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Restricted apps (comma-separated)</label>
              <input
                type="text"
                value={restrictedText}
                onChange={(e) => setRestrictedText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={paused}
                onChange={(e) => setPaused(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-600"
              />
              Temporary pause device
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={emergencyActive}
                onChange={(e) => setEmergencyActive(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              Allow emergency calls exception
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            <Shield className="h-4 w-4" />
            {saving ? 'Syncing policy...' : 'Save and sync policy'}
          </button>
        </form>

        {/* Usage Report Chart & Logger */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Screen time vs. offline activity</h3>
            <p className="text-xs text-slate-500 mt-0.5">Minutes recorded per day</p>
            <div className="mt-4 h-56">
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

          <form onSubmit={handleLogToday} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h3 className="font-display text-base font-bold text-slate-900">Update today&apos;s usage snapshot</h3>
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
    </div>
  );
}
