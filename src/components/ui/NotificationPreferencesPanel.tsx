import { FormEvent, useState } from 'react';
import { Bell, Lock, Moon, Smartphone } from 'lucide-react';
import { DeviceToken, NotificationPreferences } from '../../types/gigglego';
import { isWithinQuietHours } from '../../lib/notifications';

interface NotificationPreferencesPanelProps {
  prefs: NotificationPreferences;
  deviceTokens: DeviceToken[];
  roleLabel: 'parent' | 'child';
  onSave: (next: Omit<NotificationPreferences, 'uid' | 'updatedAt'>) => Promise<void>;
}

export function NotificationPreferencesPanel({
  prefs,
  deviceTokens,
  roleLabel,
  onSave,
}: NotificationPreferencesPanelProps) {
  const [pushEnabled, setPushEnabled] = useState(prefs.pushEnabled);
  const [missionReminders, setMissionReminders] = useState(prefs.missionReminders);
  const [approvalsAndCoins, setApprovalsAndCoins] = useState(prefs.approvalsAndCoins);
  const [giftUpdates, setGiftUpdates] = useState(prefs.giftUpdates);
  const [screenTimeAlerts, setScreenTimeAlerts] = useState(prefs.screenTimeAlerts);
  const [billingAndSecurity, setBillingAndSecurity] = useState(prefs.billingAndSecurity);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(prefs.quietHoursEnabled);
  const [quietStart, setQuietStart] = useState(prefs.quietStart);
  const [quietEnd, setQuietEnd] = useState(prefs.quietEnd);
  const [hideSensitiveLockScreen, setHideSensitiveLockScreen] = useState(prefs.hideSensitiveLockScreen);
  const [saving, setSaving] = useState(false);

  const quietNow = isWithinQuietHours({ quietHoursEnabled, quietStart, quietEnd });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        pushEnabled,
        missionReminders,
        approvalsAndCoins,
        giftUpdates,
        screenTimeAlerts,
        billingAndSecurity,
        quietHoursEnabled,
        quietStart,
        quietEnd,
        hideSensitiveLockScreen,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-teal-700" /> Notification preferences & quiet hours
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Controls in-app and FCM push routing across your signed-in devices.
          </p>
        </div>
        {quietNow && (
          <span className="text-xs font-medium text-indigo-700 whitespace-nowrap shrink-0 flex items-center gap-1">
            <Moon className="h-3.5 w-3.5" /> Quiet hours active
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
          <span>Push alerts enabled</span>
          <input
            type="checkbox"
            checked={pushEnabled}
            onChange={(e) => setPushEnabled(e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
          <span>Mission & goal reminders</span>
          <input
            type="checkbox"
            checked={missionReminders}
            onChange={(e) => setMissionReminders(e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
          <span>Approvals & GiggleCoins</span>
          <input
            type="checkbox"
            checked={approvalsAndCoins}
            onChange={(e) => setApprovalsAndCoins(e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
          <span>Gift & delivery updates</span>
          <input
            type="checkbox"
            checked={giftUpdates}
            onChange={(e) => setGiftUpdates(e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
        {roleLabel === 'parent' && (
          <>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
              <span>Screen-time threshold alerts</span>
              <input
                type="checkbox"
                checked={screenTimeAlerts}
                onChange={(e) => setScreenTimeAlerts(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
              <span>Billing & security events</span>
              <input
                type="checkbox"
                checked={billingAndSecurity}
                onChange={(e) => setBillingAndSecurity(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
            </label>
          </>
        )}
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-3">
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
          <input
            type="checkbox"
            checked={quietHoursEnabled}
            onChange={(e) => setQuietHoursEnabled(e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
          Enable quiet hours (no non-urgent push notifications)
        </label>
        {quietHoursEnabled && (
          <div className="grid gap-3 sm:grid-cols-2 max-w-md">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Start</label>
              <input
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">End</label>
              <input
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      <label className="flex items-start gap-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={hideSensitiveLockScreen}
          onChange={(e) => setHideSensitiveLockScreen(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-teal-700"
        />
        <span className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-teal-700 shrink-0" />
          Hide sensitive details on lock screen (never show proof photos or private family notes in push previews)
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Smartphone className="h-4 w-4" />
          <span className="tabular-nums">
            {deviceTokens.filter((t) => t.active).length} registered Android/FCM device token(s)
          </span>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save preferences'}
        </button>
      </div>
    </form>
  );
}
