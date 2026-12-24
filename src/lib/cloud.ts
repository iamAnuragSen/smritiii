import {
  BLUEPRINT_LIMITS,
  DEFAULT_PREFERENCES,
  type BlockerRecord,
  type DailyPlan,
  type DailyReview,
  type EntryStatus,
  type FollowUpRecord,
  type JobEntry,
  type JobEntryDraft,
  type TaskActivity,
  type TaskPriority,
  type UserPreferences,
} from '../types/jobEntry';
import { isValidFirestorePayload, sanitizeDraft } from '../utils/entries';

export const API_URL = '/api/db';
type RecordModel = Record<string, unknown> & { docId: string };
export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
}
export type Unsubscribe = () => void;
const listeners = new Set<(user: AppUser | null) => void>();
const changes = new EventTarget();
let revision = 0;
function publish(user: AppUser | null) {
  revision++;
  listeners.forEach((fn) => fn(user));
}
async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  owner?: string,
): Promise<T> {
  const response = await fetch(API_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Workspace': '1', 'X-Owner': owner || '' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 401 && owner) publish(null);
    const info = await response.json().catch(() => null);
    throw new Error(info?.error || 'Workspace request failed (' + response.status + ')');
  }
  return response.json();
}
export function onAuthStateChanged(callback: (user: AppUser | null) => void): Unsubscribe {
  listeners.add(callback);
  const start = revision;
  void request<AppUser | null>('/session')
    .catch(() => null)
    .then((user) => {
      if (start === revision && listeners.has(callback)) callback(user);
    });
  return () => listeners.delete(callback);
}
export async function signInWithEmail(email: string, password: string) {
  publish(await request<AppUser>('/login', 'POST', { email, password }));
}
export async function registerWithEmail(email: string, password: string, displayName: string) {
  publish(await request<AppUser>('/register', 'POST', { email, password, displayName }));
}
export async function signOutUser() {
  await request('/logout', 'POST');
  publish(null);
}
export async function signInWithGoogle() {
  const popup = window.open(API_URL + '/google', 'google', 'width=500,height=650');
  if (!popup) throw new Error('Allow popups to sign in with Google.');
  while (!popup.closed) await new Promise((resolve) => setTimeout(resolve, 500));
  const user = await request<AppUser | null>('/session');
  if (!user) throw new Error('Google sign-in was cancelled or unavailable.');
  publish(user);
}
function formatError(error: unknown, fallback: string) {
  return error instanceof Error ? error : new Error(fallback);
}
function findRecordByDocId(name: string, userId: string, id: string) {
  return request<RecordModel | null>(
    '/data/' + name + '?id=' + encodeURIComponent(id),
    'GET',
    undefined,
    userId,
  );
}
function collection(name: string, userId: string) {
  async function write(method: string, id: string, body?: unknown) {
    await request('/data/' + name + '?id=' + encodeURIComponent(id), method, body, userId);
    changes.dispatchEvent(new Event(name));
  }
  return {
    create: (body: Record<string, unknown>) => write('POST', String(body.docId), body),
    update: (id: string, body: unknown) => write('PATCH', id, body),
    put: (id: string, body: unknown) => write('PUT', id, body),
    delete: (id: string) => write('DELETE', id),
  };
}
function watch(
  name: string,
  userId: string,
  limit: number,
  receive: (items: RecordModel[]) => void,
  onError: (err: Error) => void,
) {
  let generation = 0;
  const refresh = async () => {
    const current = ++generation;
    try {
      const items = await request<RecordModel[]>(
        '/data/' + name + '?limit=' + limit,
        'GET',
        undefined,
        userId,
      );
      if (current === generation) receive(items);
    } catch (err) {
      if (current === generation) onError(formatError(err, 'Unable to load ' + name));
    }
  };
  void refresh();
  changes.addEventListener(name, refresh);
  const timer = window.setInterval(refresh, 15000);
  return () => {
    generation++;
    clearInterval(timer);
    changes.removeEventListener(name, refresh);
  };
}

function toEpochMs(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? undefined : ms;
  }
  return undefined;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function mapRecordToJobEntry(rec: RecordModel, userId: string): JobEntry {
  return {
    id: String(rec.docId),
    ownerId: String(rec.ownerId || userId),
    date: String(rec.date || ''),
    usecase: String(rec.usecase || ''),
    project: String(rec.project || ''),
    update: String(rec.update || ''),
    updateHtml: typeof rec.updateHtml === 'string' ? rec.updateHtml : undefined,
    eta: String(rec.eta || ''),
    progress: Number(rec.progress ?? 0),
    status: (rec.status as EntryStatus) || 'planned',
    createdAt: toEpochMs(rec.created),
    updatedAt: toEpochMs(rec.updated),
    priority: (rec.priority as TaskPriority) || undefined,
    plannedDate:
      typeof rec.plannedDate === 'string' && rec.plannedDate ? rec.plannedDate : undefined,
    originalLoggedDate:
      typeof rec.originalLoggedDate === 'string' && rec.originalLoggedDate
        ? rec.originalLoggedDate
        : undefined,
    completedAt:
      typeof rec.completedAt === 'number' && rec.completedAt > 0 ? rec.completedAt : undefined,
    completedDate:
      typeof rec.completedDate === 'string' && rec.completedDate ? rec.completedDate : undefined,
    nextAction: typeof rec.nextAction === 'string' && rec.nextAction ? rec.nextAction : undefined,
    estimatedMinutes:
      typeof rec.estimatedMinutes === 'number' && rec.estimatedMinutes > 0
        ? rec.estimatedMinutes
        : undefined,
    remainingMinutes:
      typeof rec.remainingMinutes === 'number' && rec.remainingMinutes >= 0
        ? rec.remainingMinutes
        : undefined,
    businessImpact:
      typeof rec.businessImpact === 'string' && rec.businessImpact ? rec.businessImpact : undefined,
    carryForwardCount:
      typeof rec.carryForwardCount === 'number' ? rec.carryForwardCount : undefined,
    lastCarriedForwardAt:
      typeof rec.lastCarriedForwardAt === 'number' && rec.lastCarriedForwardAt > 0
        ? rec.lastCarriedForwardAt
        : undefined,
    excludeFromCarryForward:
      typeof rec.excludeFromCarryForward === 'boolean' ? rec.excludeFromCarryForward : undefined,
    backlog: typeof rec.backlog === 'boolean' ? rec.backlog : undefined,
  };
}

function buildOptionalEntryFields(
  draft: JobEntryDraft,
  existing?: JobEntry,
): Record<string, unknown> {
  const extra: Record<string, unknown> = { updateHtml: draft.updateHtml ?? null };
  if (draft.priority) extra.priority = draft.priority;
  if (draft.plannedDate && BLUEPRINT_LIMITS.isoDatePattern.test(draft.plannedDate)) {
    extra.plannedDate = draft.plannedDate;
  }
  if (!existing) {
    extra.originalLoggedDate = draft.date;
  } else if (!existing.originalLoggedDate) {
    extra.originalLoggedDate = existing.date;
  }
  if (typeof draft.nextAction === 'string') {
    extra.nextAction = draft.nextAction.trim().slice(0, BLUEPRINT_LIMITS.nextActionMaxLength);
  }
  if (typeof draft.businessImpact === 'string') {
    extra.businessImpact = draft.businessImpact
      .trim()
      .slice(0, BLUEPRINT_LIMITS.businessImpactMaxLength);
  }
  if (typeof draft.estimatedMinutes === 'number' && Number.isFinite(draft.estimatedMinutes)) {
    extra.estimatedMinutes = Math.max(0, Math.min(2880, Math.round(draft.estimatedMinutes)));
  }
  if (typeof draft.remainingMinutes === 'number' && Number.isFinite(draft.remainingMinutes)) {
    extra.remainingMinutes = Math.max(0, Math.min(2880, Math.round(draft.remainingMinutes)));
  }
  if (typeof draft.excludeFromCarryForward === 'boolean') {
    extra.excludeFromCarryForward = draft.excludeFromCarryForward;
  }
  if (typeof draft.backlog === 'boolean') {
    extra.backlog = draft.backlog;
  }
  return extra;
}

export function subscribeUserEntries(
  userId: string,
  onEntries: (entries: JobEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return watch(
    'entries',
    userId,
    250,
    (items) => onEntries(items.map((r) => mapRecordToJobEntry(r, userId))),
    onError,
  );
}

export async function createCloudEntry(
  userId: string,
  id: string,
  draft: JobEntryDraft,
  todayIso?: string,
): Promise<void> {
  const clean = sanitizeDraft(draft);
  const candidate: JobEntry = { id, ownerId: userId, ...clean };
  if (!isValidFirestorePayload(candidate)) {
    throw new Error('Entry does not match required field limits.');
  }
  const optional = buildOptionalEntryFields(draft);
  if (clean.status === 'completed') {
    optional.completedAt = Date.now();
    optional.completedDate = todayIso || clean.date;
  }
  try {
    await collection('entries', userId).create(
      stripUndefined({
        docId: id,
        ownerId: userId,
        date: clean.date,
        usecase: clean.usecase,
        project: clean.project,
        update: clean.update,
        eta: clean.eta,
        progress: clean.progress,
        status: clean.status,
        ...optional,
      }),
    );
  } catch (err) {
    throw formatError(err, 'Failed to create entry.');
  }
}

export async function updateCloudEntry(
  userId: string,
  existingEntry: JobEntry,
  draft: JobEntryDraft,
  todayIso?: string,
): Promise<void> {
  const clean = sanitizeDraft(draft);
  const candidate: JobEntry = { id: existingEntry.id, ownerId: userId, ...clean };
  if (!isValidFirestorePayload(candidate)) {
    throw new Error('Updated entry does not match required field limits.');
  }
  const rec = await findRecordByDocId('entries', userId, existingEntry.id);
  if (!rec) {
    await createCloudEntry(userId, existingEntry.id, draft, todayIso);
    return;
  }
  const optional = buildOptionalEntryFields(draft, existingEntry);
  try {
    if (existingEntry.status === 'completed' && clean.status === 'completed') {
      delete optional.originalLoggedDate;
      await collection('entries', userId).update(
        rec.docId,
        stripUndefined({
          date: clean.date,
          usecase: clean.usecase,
          project: clean.project,
          update: clean.update,
          eta: clean.eta,
          ...optional,
        }),
      );
    } else if (existingEntry.status === 'completed' && clean.status !== 'completed') {
      await collection('entries', userId).update(
        rec.docId,
        stripUndefined({
          ...optional,
          update: clean.update,
          status: 'in_progress',
          progress: Math.min(99, clean.progress),
          completedAt: null,
          completedDate: '',
          ...(draft.plannedDate && BLUEPRINT_LIMITS.isoDatePattern.test(draft.plannedDate)
            ? { plannedDate: draft.plannedDate }
            : {}),
        }),
      );
    } else {
      if (clean.status === 'completed') {
        optional.completedAt = Date.now();
        optional.completedDate = todayIso || clean.date;
      }
      await collection('entries', userId).update(
        rec.docId,
        stripUndefined({
          date: clean.date,
          usecase: clean.usecase,
          project: clean.project,
          update: clean.update,
          eta: clean.eta,
          progress: clean.progress,
          status: clean.status,
          ...optional,
        }),
      );
    }
  } catch (err) {
    throw formatError(err, 'Failed to update entry.');
  }
}

export async function patchCloudEntryFields(
  userId: string,
  entryId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const rec = await findRecordByDocId('entries', userId, entryId);
  if (!rec) return;
  try {
    await collection('entries', userId).update(rec.docId, stripUndefined(patch));
  } catch (err) {
    throw formatError(err, 'Failed to update entry fields.');
  }
}

export async function quickUpdateCloudProgress(
  userId: string,
  existingEntry: JobEntry,
  nextProgress: number,
  nextStatus: EntryStatus,
  todayIso?: string,
): Promise<void> {
  const rec = await findRecordByDocId('entries', userId, existingEntry.id);
  if (!rec) return;
  const clamped = Math.max(0, Math.min(100, Math.round(nextProgress)));
  const alignedStatus: EntryStatus =
    clamped === 100 ? 'completed' : nextStatus === 'completed' ? 'in_progress' : nextStatus;

  const extra: Record<string, unknown> = {};
  if (alignedStatus === 'completed') {
    extra.completedAt = Date.now();
    extra.completedDate = todayIso || existingEntry.date;
  } else if (existingEntry.status === 'completed') {
    extra.completedAt = null;
    extra.completedDate = '';
  }
  try {
    await collection('entries', userId).update(rec.docId, {
      progress: alignedStatus === 'completed' ? 100 : clamped,
      status: alignedStatus,
      ...extra,
    });
  } catch (err) {
    throw formatError(err, 'Failed to update progress.');
  }
}

export async function deleteCloudEntry(userId: string, entryId: string): Promise<void> {
  const rec = await findRecordByDocId('entries', userId, entryId);
  if (!rec) return;
  try {
    await collection('entries', userId).delete(rec.docId);
  } catch (err) {
    throw formatError(err, 'Failed to delete entry.');
  }
}

export async function importEntriesBatch(userId: string, entries: JobEntry[]): Promise<number> {
  if (entries.length === 0) return 0;
  const subset = entries.slice(0, 50);
  let count = 0;
  for (const item of subset) {
    const clean = sanitizeDraft(item);
    const safeId = BLUEPRINT_LIMITS.idPattern.test(item.id)
      ? item.id
      : `imp_${Date.now().toString(36)}_${count}`;
    const candidate: JobEntry = { id: safeId, ownerId: userId, ...clean };
    if (!isValidFirestorePayload(candidate)) continue;
    try {
      const existing = await findRecordByDocId('entries', userId, safeId);
      if (existing) continue;
      await createCloudEntry(userId, safeId, {
        ...clean,
        updateHtml: item.updateHtml,
        priority: item.priority,
        plannedDate: item.plannedDate,
      });
      count += 1;
    } catch {
      // Skip failing individual record so remaining entries still import.
    }
  }
  return count;
}

// --- v2.0 Subcollection Subscriptions & Mutations ---

export function subscribeCollection<T>(
  userId: string,
  collectionName: 'activities' | 'blockers' | 'followUps' | 'dailyPlans' | 'dailyReviews',
  onItems: (items: T[]) => void,
  maxItems = 250,
): Unsubscribe {
  return watch(
    collectionName,
    userId,
    maxItems,
    (items) =>
      onItems(
        items.map((rec) => ({
          ...(rec.payload as T),
          id: rec.docId,
          ownerId: userId,
        })),
      ),
    console.error,
  );
}

async function upsertJsonDoc(
  collectionName: string,
  userId: string,
  docId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await collection(collectionName, userId).put(docId, { payload: { ...payload, ownerId: userId } });
}

export async function createCloudActivity(userId: string, activity: TaskActivity): Promise<void> {
  try {
    await collection('activities', userId).create({
      docId: activity.id,
      ownerId: userId,
      payload: stripUndefined({ ...activity, ownerId: userId }),
    });
  } catch (err) {
    console.error('Failed to record MongoDB activity:', err);
  }
}

export async function upsertCloudBlocker(userId: string, blocker: BlockerRecord): Promise<void> {
  try {
    await upsertJsonDoc(
      'blockers',
      userId,
      blocker.id,
      blocker as unknown as Record<string, unknown>,
    );
  } catch (err) {
    throw formatError(err, 'Failed to save blocker.');
  }
}

export async function createCloudFollowUp(userId: string, record: FollowUpRecord): Promise<void> {
  try {
    await collection('followUps', userId).create({
      docId: record.id,
      ownerId: userId,
      payload: stripUndefined({ ...record, ownerId: userId }),
    });
  } catch (err) {
    throw formatError(err, 'Failed to record follow-up.');
  }
}

export async function upsertCloudDailyPlan(userId: string, plan: DailyPlan): Promise<void> {
  try {
    await upsertJsonDoc('dailyPlans', userId, plan.id, plan as unknown as Record<string, unknown>);
  } catch (err) {
    throw formatError(err, 'Failed to save daily plan.');
  }
}

export async function upsertCloudDailyReview(userId: string, review: DailyReview): Promise<void> {
  try {
    await upsertJsonDoc(
      'dailyReviews',
      userId,
      review.id,
      review as unknown as Record<string, unknown>,
    );
  } catch (err) {
    throw formatError(err, 'Failed to save daily review.');
  }
}

export async function loadCloudPreferences(userId: string): Promise<UserPreferences | null> {
  try {
    const rec = await findRecordByDocId('preferences', userId, 'default');
    if (!rec || !rec.payload || typeof rec.payload !== 'object') return null;
    const data = rec.payload as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...data,
      workingDays:
        Array.isArray(data.workingDays) && data.workingDays.length > 0
          ? data.workingDays
          : DEFAULT_PREFERENCES.workingDays,
      excludedDates: Array.isArray(data.excludedDates) ? data.excludedDates : [],
    };
  } catch (err) {
    console.error('Failed to load MongoDB preferences:', err);
    return null;
  }
}

export async function saveCloudPreferences(userId: string, prefs: UserPreferences): Promise<void> {
  try {
    await upsertJsonDoc('preferences', userId, 'default', {
      ...prefs,
      updatedAt: Date.now(),
    });
  } catch (err) {
    throw formatError(err, 'Failed to save preferences.');
  }
}
