import { Plus, X, Bell } from './FreehandIcons';
import { useState } from 'react';
import type {
  BlockedCarryMode,
  CarryForwardMode,
  LandingTab,
  UserPreferences,
} from '../types/jobEntry';

interface PreferencesViewProps {
  prefs: UserPreferences;
  aiAvailable: boolean;
  aiReason?: string;
  onChange: (next: UserPreferences) => void;
}

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

export function PreferencesView({
  prefs,
  aiAvailable,
  aiReason,
  onChange,
}: PreferencesViewProps) {
  const [newHoliday, setNewHoliday] = useState('');
  const [notifStatus, setNotifStatus] = useState('');

  const update = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    onChange({ ...prefs, [key]: value });
  };

  const toggleDay = (dayId: number) => {
    const exists = prefs.workingDays.includes(dayId);
    if (exists && prefs.workingDays.length === 1) return; // keep at least 1 working day
    const next = exists
      ? prefs.workingDays.filter((d) => d !== dayId)
      : [...prefs.workingDays, dayId];
    update('workingDays', next);
  };

  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newHoliday)) return;
    if (!prefs.excludedDates.includes(newHoliday)) {
      update('excludedDates', [...prefs.excludedDates, newHoliday].sort());
    }
    setNewHoliday('');
  };

  const handleToggleBrowserNotifs = async (checked: boolean) => {
    if (!checked) {
      update('browserNotificationsEnabled', false);
      setNotifStatus('');
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Browser notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      update('browserNotificationsEnabled', true);
      setNotifStatus('Browser notifications enabled.');
    } else {
      update('browserNotificationsEnabled', false);
      setNotifStatus('Permission was denied. In-app reminders remain active.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-label">Preferences</h1>
        <p className="mt-0.5 text-sm text-label">
          Customize your working schedule, carry-forward behavior, reminders, and AI settings.
        </p>
      </div>

      {/* General & Working Schedule */}
      <section className="space-y-4 rounded-xl border border-edge bg-surface p-5">
        <h2 className="text-sm font-semibold text-label">Workspace &amp; Working Schedule</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-landing" className="text-xs font-medium text-label">
              Default landing page
            </label>
            <select
              id="pref-landing"
              value={prefs.defaultLandingPage}
              onChange={(e) => update('defaultLandingPage', e.target.value as LandingTab)}
              className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
            >
              <option value="my-day">My Day</option>
              <option value="calendar">Calendar</option>
              <option value="log">Daily Log</option>
              <option value="projects">Projects</option>
              <option value="follow-ups">Follow-ups</option>
              <option value="standup">Standup</option>
            </select>
          </div>
          <div>
            <label htmlFor="pref-hours" className="text-xs font-medium text-label">
              Available working hours / day
            </label>
            <input
              id="pref-hours"
              type="number"
              min={1}
              max={24}
              step={0.5}
              value={prefs.availableWorkingHours}
              onChange={(e) =>
                update('availableWorkingHours', Math.max(1, Math.min(24, Number(e.target.value) || 8)))
              }
              className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-label">Working days</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => {
              const active = prefs.workingDays.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(d.id)}
                  className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-emphasis bg-action text-action-label'
                      : 'border-edge bg-surface text-label hover:bg-tint'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-label">Excluded dates / holidays</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={newHoliday}
              onChange={(e) => setNewHoliday(e.target.value)}
              className="h-9 rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
            />
            <button
              type="button"
              onClick={addHoliday}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add date
            </button>
          </div>
          {prefs.excludedDates.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {prefs.excludedDates.map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-tint px-2.5 py-1 font-mono text-xs text-label"
                >
                  {d}
                  <button
                    type="button"
                    onClick={() => update('excludedDates', prefs.excludedDates.filter((x) => x !== d))}
                    aria-label={`Remove ${d}`}
                    className="text-secondary hover:text-label"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Carry Forward */}
      <section className="space-y-4 rounded-xl border border-edge bg-surface p-5">
        <h2 className="text-sm font-semibold text-label">Carry-forward behavior</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-cf-mode" className="text-xs font-medium text-label">
              Unfinished task carry-forward mode
            </label>
            <select
              id="pref-cf-mode"
              value={prefs.carryForwardMode}
              onChange={(e) => update('carryForwardMode', e.target.value as CarryForwardMode)}
              className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
            >
              <option value="ask">Ask before carrying forward (recommended)</option>
              <option value="manual">Manual only</option>
              <option value="auto">Automatic on next working day</option>
            </select>
          </div>
          <div>
            <label htmlFor="pref-blk-cf" className="text-xs font-medium text-label">
              Blocked tasks behavior
            </label>
            <select
              id="pref-blk-cf"
              value={prefs.blockedCarryMode}
              onChange={(e) => update('blockedCarryMode', e.target.value as BlockedCarryMode)}
              className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
            >
              <option value="recommend_followup">Recommend follow-up</option>
              <option value="carry_forward">Carry forward normally</option>
              <option value="keep_separate">Keep separate in Follow-ups</option>
            </select>
          </div>
        </div>
      </section>

      {/* Reminders & AI */}
      <section className="space-y-4 rounded-xl border border-edge bg-surface p-5">
        <h2 className="text-sm font-semibold text-label">Reminders &amp; AI Assistance</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-morning" className="text-xs font-medium text-label">
              Morning review time
            </label>
            <input
              id="pref-morning"
              type="time"
              value={prefs.morningReviewTime}
              onChange={(e) => update('morningReviewTime', e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="pref-evening" className="text-xs font-medium text-label">
              End-of-day review reminder
            </label>
            <input
              id="pref-evening"
              type="time"
              value={prefs.eveningReviewTime}
              onChange={(e) => update('eveningReviewTime', e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-label">
          <input
            type="checkbox"
            checked={prefs.browserNotificationsEnabled}
            onChange={(e) => handleToggleBrowserNotifs(e.target.checked)}
            className="mt-0.5 rounded border-edge text-emphasis"
          />
          <span>
            <span className="flex items-center gap-1 font-medium text-label">
              <Bell className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
              Enable browser notifications
            </span>
            <span className="block text-secondary">
              Optional desktop alerts when this tab is open. In-app Notification Center always works.
            </span>
          </span>
        </label>
        {notifStatus && <p className="text-xs text-label">{notifStatus}</p>}

        <div className="border-t border-edge pt-4">
          <label className="flex items-start gap-2.5 text-xs text-label">
            <input
              type="checkbox"
              checked={prefs.aiEnabled}
              onChange={(e) => update('aiEnabled', e.target.checked)}
              className="mt-0.5 rounded border-edge text-emphasis"
            />
            <span>
              <span className="block font-medium text-label">Enable AI-assisted features</span>
              <span className="block text-secondary">
                Powers Quick Capture parsing, Plan My Day suggestions, Follow-up drafting, and EOD report refinement via the server. You always review before saving or sending.
              </span>
            </span>
          </label>
          <p className="mt-2 text-xs text-secondary">
            Server AI availability:{' '}
            <span className={aiAvailable ? 'font-medium text-emphasis' : 'font-medium text-label notice'}>
              {aiAvailable ? 'Available' : aiReason || 'Not configured (rule-based fallbacks active)'}
            </span>
          </p>
        </div>
      </section>
      <p className="text-xs text-secondary">
        Freehand Duotone icons by <a className="underline" href="https://www.streamlinehq.com/">Streamline</a>
        {' · '}<a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        {' · '}Sized and colored for smritiii
      </p>
    </div>
  );
}
