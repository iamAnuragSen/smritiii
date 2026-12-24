import {
  DEFAULT_PREFERENCES,
  type BlockerRecord,
  type DailyPlan,
  type DailyReview,
  type FollowUpRecord,
  type JobEntry,
  type TaskActivity,
  type UserPreferences,
} from '../types/jobEntry';

const KEYS = {
  preferences: 'cadence_v2_preferences',
  activities: 'cadence_v2_activities',
  blockers: 'cadence_v2_blockers',
  followUps: 'cadence_v2_followups',
  dailyPlans: 'cadence_v2_daily_plans',
  dailyReviews: 'cadence_v2_daily_reviews',
  dismissedNotifications: 'cadence_v2_dismissed_notifs',
  carryForwardPromptDate: 'cadence_v2_cf_prompt_date',
  starterBlockerSeeded: 'cadence_v2_starter_blocker_seeded',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota full or unavailable — fail softly without throwing
  }
}

export function loadLocalPreferences(): UserPreferences {
  const stored = readJson<Partial<UserPreferences>>(KEYS.preferences, {});
  return {
    ...DEFAULT_PREFERENCES,
    ...stored,
    workingDays:
      Array.isArray(stored.workingDays) && stored.workingDays.length > 0
        ? stored.workingDays
        : DEFAULT_PREFERENCES.workingDays,
    excludedDates: Array.isArray(stored.excludedDates) ? stored.excludedDates : [],
  };
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  writeJson(KEYS.preferences, prefs);
}

export function loadLocalActivities(): TaskActivity[] {
  return readJson<TaskActivity[]>(KEYS.activities, []);
}

export function saveLocalActivities(items: TaskActivity[]): void {
  writeJson(KEYS.activities, items.slice(0, 600));
}

export function loadLocalBlockers(): BlockerRecord[] {
  return readJson<BlockerRecord[]>(KEYS.blockers, []);
}

export function saveLocalBlockers(items: BlockerRecord[]): void {
  writeJson(KEYS.blockers, items);
}

export function loadLocalFollowUps(): FollowUpRecord[] {
  return readJson<FollowUpRecord[]>(KEYS.followUps, []);
}

export function saveLocalFollowUps(items: FollowUpRecord[]): void {
  writeJson(KEYS.followUps, items.slice(0, 500));
}

export function loadLocalDailyPlans(): DailyPlan[] {
  return readJson<DailyPlan[]>(KEYS.dailyPlans, []);
}

export function saveLocalDailyPlans(items: DailyPlan[]): void {
  writeJson(KEYS.dailyPlans, items.slice(0, 120));
}

export function loadLocalDailyReviews(): DailyReview[] {
  return readJson<DailyReview[]>(KEYS.dailyReviews, []);
}

export function saveLocalDailyReviews(items: DailyReview[]): void {
  writeJson(KEYS.dailyReviews, items.slice(0, 90));
}

export function loadDismissedNotifications(): string[] {
  return readJson<string[]>(KEYS.dismissedNotifications, []);
}

export function saveDismissedNotifications(ids: string[]): void {
  writeJson(KEYS.dismissedNotifications, ids.slice(-200));
}

export function loadCarryForwardPromptDate(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(KEYS.carryForwardPromptDate) || '';
}

export function saveCarryForwardPromptDate(dateIso: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.carryForwardPromptDate, dateIso);
}

/**
 * Seeds a single linked blocker record for the sample blocked entry in local preview mode.
 * Strictly guarded to run at most once and never invoked for authenticated cloud accounts.
 */
export function ensureStarterBlockerForLocalPreview(
  entries: JobEntry[],
  existingBlockers: BlockerRecord[],
  todayIso: string
): BlockerRecord[] {
  if (typeof window === 'undefined') return existingBlockers;
  if (window.localStorage.getItem(KEYS.starterBlockerSeeded) === '1') {
    return existingBlockers;
  }
  const blockedEntry = entries.find((e) => e.id === 'sample_sso_audit' && e.status === 'blocked');
  window.localStorage.setItem(KEYS.starterBlockerSeeded, '1');
  if (!blockedEntry || existingBlockers.some((b) => b.taskId === blockedEntry.id)) {
    return existingBlockers;
  }
  const now = Date.now();
  const starter: BlockerRecord = {
    id: 'blk_sample_sso_audit',
    taskId: blockedEntry.id,
    ownerId: 'local',
    title: 'Awaiting IdP certificate rotation confirmation',
    blockerType: 'internal_team',
    description: blockedEntry.update,
    waitingOn: 'Security Architecture Team',
    organization: 'Internal IT Security',
    blockedSince: blockedEntry.date,
    nextFollowUpAt: todayIso,
    followUpFrequency: 'every_2_days',
    businessImpact: 'Delays SSO cutover verification before target ETA.',
    nextAction: 'Confirm certificate thumbprint & staging test window.',
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  const next = [starter, ...existingBlockers];
  saveLocalBlockers(next);
  return next;
}
