import {
  BLUEPRINT_LIMITS,
  STATUS_META,
  type EntryStatus,
  type JobEntry,
  type JobEntryDraft,
} from '../types/jobEntry';
import { addDaysIso, formatShortDate } from './calendar';

export interface ValidationErrors {
  date?: string;
  usecase?: string;
  project?: string;
  update?: string;
  eta?: string;
  progress?: string;
  status?: string;
}

export function generateSafeId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `job_${ts}_${rand}`;
}

/**
 * Keeps status and progress mathematically aligned with Firestore rules.
 */
export function alignStatusAndProgress(
  status: EntryStatus,
  progress: number
): { status: EntryStatus; progress: number } {
  const clamped = Math.max(
    BLUEPRINT_LIMITS.progressMin,
    Math.min(BLUEPRINT_LIMITS.progressMax, Math.round(Number.isFinite(progress) ? progress : 0))
  );
  if (status === 'completed' || clamped === 100) {
    return { status: 'completed', progress: 100 };
  }
  return { status, progress: clamped };
}

export function sanitizeDraft(draft: JobEntryDraft): JobEntryDraft {
  const aligned = alignStatusAndProgress(draft.status, draft.progress);
  return {
    date: draft.date.trim(),
    usecase: draft.usecase.trim().slice(0, BLUEPRINT_LIMITS.usecaseMaxLength),
    project: draft.project.trim().slice(0, BLUEPRINT_LIMITS.projectMaxLength),
    update: draft.update.trim().slice(0, BLUEPRINT_LIMITS.updateMaxLength),
    eta: draft.eta.trim(),
    progress: aligned.progress,
    status: aligned.status,
  };
}

export function validateEntryDraft(draft: JobEntryDraft): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!BLUEPRINT_LIMITS.isoDatePattern.test(draft.date.trim())) {
    errors.date = 'Choose a valid log date.';
  }

  const usecase = draft.usecase.trim();
  if (!usecase) {
    errors.usecase = 'Usecase is required.';
  } else if (usecase.length > BLUEPRINT_LIMITS.usecaseMaxLength) {
    errors.usecase = `Keep usecase under ${BLUEPRINT_LIMITS.usecaseMaxLength} characters.`;
  }

  const project = draft.project.trim();
  if (!project) {
    errors.project = 'Project name is required.';
  } else if (project.length > BLUEPRINT_LIMITS.projectMaxLength) {
    errors.project = `Keep project under ${BLUEPRINT_LIMITS.projectMaxLength} characters.`;
  }

  const update = draft.update.trim();
  if (!update) {
    errors.update = 'Add a concise status update.';
  } else if (update.length > BLUEPRINT_LIMITS.updateMaxLength) {
    errors.update = `Keep update under ${BLUEPRINT_LIMITS.updateMaxLength} characters.`;
  }

  if (!BLUEPRINT_LIMITS.isoDatePattern.test(draft.eta.trim())) {
    errors.eta = 'Choose a valid ETA date.';
  }

  if (
    !Number.isInteger(draft.progress) ||
    draft.progress < BLUEPRINT_LIMITS.progressMin ||
    draft.progress > BLUEPRINT_LIMITS.progressMax
  ) {
    errors.progress = 'Progress must be a whole number between 0 and 100.';
  }

  if (!['planned', 'in_progress', 'blocked', 'completed'].includes(draft.status)) {
    errors.status = 'Select a valid status.';
  }

  return errors;
}

export function isValidFirestorePayload(entry: JobEntry): boolean {
  if (!BLUEPRINT_LIMITS.idPattern.test(entry.id) || entry.id.length > BLUEPRINT_LIMITS.idMaxLength) {
    return false;
  }
  if (!BLUEPRINT_LIMITS.idPattern.test(entry.ownerId) || entry.ownerId.length > BLUEPRINT_LIMITS.idMaxLength) {
    return false;
  }
  const errors = validateEntryDraft(entry);
  if (Object.keys(errors).length > 0) return false;
  if (entry.status === 'completed' && entry.progress !== 100) return false;
  if (entry.status !== 'completed' && entry.progress >= 100) return false;
  return true;
}

export interface EntryFilterOptions {
  search?: string;
  project?: string; // 'all' or project name
  status?: 'all' | EntryStatus;
}

export function filterEntries(entries: JobEntry[], filters: EntryFilterOptions): JobEntry[] {
  const q = (filters.search || '').trim().toLowerCase();
  const projectFilter = filters.project && filters.project !== 'all' ? filters.project : null;
  const statusFilter = filters.status && filters.status !== 'all' ? filters.status : null;

  return entries.filter((entry) => {
    if (projectFilter && entry.project !== projectFilter) return false;
    if (statusFilter && entry.status !== statusFilter) return false;
    if (!q) return true;
    return (
      entry.usecase.toLowerCase().includes(q) ||
      entry.project.toLowerCase().includes(q) ||
      entry.update.toLowerCase().includes(q) ||
      entry.date.includes(q) ||
      entry.eta.includes(q)
    );
  });
}

export function groupEntriesByDate(entries: JobEntry[]): Record<string, JobEntry[]> {
  const map: Record<string, JobEntry[]> = {};
  for (const entry of entries) {
    if (!map[entry.date]) map[entry.date] = [];
    map[entry.date].push(entry);
  }
  for (const key of Object.keys(map)) {
    map[key].sort((a, b) => {
      const rank: Record<EntryStatus, number> = {
        blocked: 0,
        in_progress: 1,
        planned: 2,
        completed: 3,
      };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return a.eta.localeCompare(b.eta);
    });
  }
  return map;
}

export function getUniqueProjects(entries: JobEntry[]): string[] {
  const set = new Set<string>();
  for (const entry of entries) {
    if (entry.project.trim()) set.add(entry.project.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export interface DashboardStats {
  total: number;
  completed: number;
  inProgress: number;
  blocked: number;
  planned: number;
  avgProgress: number;
  overdueCount: number;
  attentionCount: number;
}

export function calculateDashboardStats(entries: JobEntry[], todayIso: string): DashboardStats {
  if (entries.length === 0) {
    return {
      total: 0,
      completed: 0,
      inProgress: 0,
      blocked: 0,
      planned: 0,
      avgProgress: 0,
      overdueCount: 0,
      attentionCount: 0,
    };
  }
  let completed = 0;
  let inProgress = 0;
  let blocked = 0;
  let planned = 0;
  let progressSum = 0;
  let overdueCount = 0;
  const attentionIds = new Set<string>();

  for (const entry of entries) {
    progressSum += entry.progress;
    if (entry.status === 'completed') completed += 1;
    else if (entry.status === 'in_progress') inProgress += 1;
    else if (entry.status === 'blocked') {
      blocked += 1;
      attentionIds.add(entry.id);
    } else planned += 1;

    if (entry.status !== 'completed' && entry.eta && entry.eta < todayIso) {
      overdueCount += 1;
      attentionIds.add(entry.id);
    }
  }

  return {
    total: entries.length,
    completed,
    inProgress,
    blocked,
    planned,
    avgProgress: Math.round(progressSum / entries.length),
    overdueCount,
    attentionCount: attentionIds.size,
  };
}

export interface ProjectSummary {
  project: string;
  entries: JobEntry[];
  total: number;
  completed: number;
  blocked: number;
  avgProgress: number;
  nextEta: string;
}

export function buildProjectSummaries(entries: JobEntry[]): ProjectSummary[] {
  const grouped = new Map<string, JobEntry[]>();
  for (const entry of entries) {
    const list = grouped.get(entry.project) || [];
    list.push(entry);
    grouped.set(entry.project, list);
  }

  const summaries: ProjectSummary[] = [];
  for (const [project, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    const openEtas = list
      .filter((e) => e.status !== 'completed')
      .map((e) => e.eta)
      .sort();
    const allEtas = list.map((e) => e.eta).sort();
    const avgProgress = Math.round(list.reduce((acc, e) => acc + e.progress, 0) / list.length);

    summaries.push({
      project,
      entries: sorted,
      total: list.length,
      completed: list.filter((e) => e.status === 'completed').length,
      blocked: list.filter((e) => e.status === 'blocked').length,
      avgProgress,
      nextEta: openEtas[0] || allEtas[allEtas.length - 1] || '',
    });
  }

  return summaries.sort((a, b) => {
    if (b.blocked !== a.blocked) return b.blocked - a.blocked;
    return a.nextEta.localeCompare(b.nextEta);
  });
}

/**
 * Formats tasks into a crisp 5-point professional brief for Slack, Teams, or email.
 */
export function formatConciseBrief(
  entries: JobEntry[],
  heading: string,
  format: 'plain' | 'markdown' = 'plain'
): string {
  if (entries.length === 0) {
    return `${heading}\nNo tasks logged.`;
  }

  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.project.localeCompare(b.project);
  });

  if (format === 'markdown') {
    const header = [
      `### ${heading}`,
      '',
      '| Date | Usecase | Project | Update | ETA | Progress |',
      '| :--- | :--- | :--- | :--- | :--- | ---: |',
    ];
    const rows = sorted.map(
      (e) =>
        `| ${formatShortDate(e.date)} | ${e.usecase.replace(/\|/g, '/')} | ${e.project.replace(/\|/g, '/')} | ${e.update.replace(/\|/g, '/')} | ${formatShortDate(e.eta)} | ${e.progress}% (${STATUS_META[e.status].label}) |`
    );
    return [...header, ...rows].join('\n');
  }

  const lines = [heading, ''];
  sorted.forEach((e, idx) => {
    lines.push(`${idx + 1}. ${e.usecase}`);
    lines.push(`   • Project: ${e.project}`);
    lines.push(`   • Update: ${e.update}`);
    lines.push(`   • ETA: ${formatShortDate(e.eta)} | Progress: ${e.progress}% (${STATUS_META[e.status].label})`);
    lines.push('');
  });
  return lines.join('\n').trim();
}

export function entriesToCsv(entries: JobEntry[]): string {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const header = ['Date', 'Usecase', 'Project', 'Update', 'ETA', 'Progress (%)', 'Status'];
  const rows = [...entries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => [
      escape(e.date),
      escape(e.usecase),
      escape(e.project),
      escape(e.update),
      escape(e.eta),
      escape(e.progress),
      escape(STATUS_META[e.status].label),
    ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

/**
 * Deterministic sample entries anchored around todayIso so the calendar looks immediately useful.
 */
export function createSampleEntries(todayIso: string, ownerId = 'local'): JobEntry[] {
  const now = Date.now();
  return [
    {
      id: 'sample_checkout_perf',
      ownerId,
      date: todayIso,
      usecase: 'Cut checkout API p95 latency under 250ms',
      project: 'Payments Core',
      update: 'Added Redis response caching; staging load test at 218ms',
      eta: addDaysIso(todayIso, 2),
      progress: 75,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_q1_kpi_deck',
      ownerId,
      date: todayIso,
      usecase: 'Finalize Q1 retention metrics brief for leadership',
      project: 'Growth Analytics',
      update: 'Reconciled cohort churn numbers with Finance; awaiting chart review',
      eta: addDaysIso(todayIso, 1),
      progress: 60,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sso_audit',
      ownerId,
      date: todayIso,
      usecase: 'Unblock enterprise SAML SSO metadata mismatch',
      project: 'Identity Platform',
      update: 'Waiting on customer IdP team to confirm ACS redirect URL',
      eta: addDaysIso(todayIso, 0),
      progress: 40,
      status: 'blocked',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_mobile_qa',
      ownerId,
      date: addDaysIso(todayIso, -1),
      usecase: 'Verify invoice PDF export layout on iOS Safari',
      project: 'Billing Portal',
      update: 'Fixed page-break overflow and signed off QA regression suite',
      eta: addDaysIso(todayIso, -1),
      progress: 100,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_webhook_retry',
      ownerId,
      date: addDaysIso(todayIso, -2),
      usecase: 'Add exponential backoff for failed webhook deliveries',
      project: 'Payments Core',
      update: 'Shipped retry worker with dead-letter alert rule to prod',
      eta: addDaysIso(todayIso, -2),
      progress: 100,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_onboarding_copy',
      ownerId,
      date: addDaysIso(todayIso, 1),
      usecase: 'Trim first-run onboarding checklist from 7 steps to 3',
      project: 'Growth Analytics',
      update: 'Drafted concise microcopy and aligned flow with design',
      eta: addDaysIso(todayIso, 4),
      progress: 25,
      status: 'planned',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_audit_log_csv',
      ownerId,
      date: addDaysIso(todayIso, -4),
      usecase: 'Enable CSV download for workspace admin audit logs',
      project: 'Identity Platform',
      update: 'Delivered streaming export endpoint; verified 50k-row dump',
      eta: addDaysIso(todayIso, -3),
      progress: 100,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
