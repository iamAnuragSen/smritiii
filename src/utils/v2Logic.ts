import {
  DEFAULT_PREFERENCES,
  PRIORITY_META,
  STATUS_META,
  type BlockerRecord,
  type EntryStatus,
  type ExtractedTaskPreview,
  type FollowUpRecord,
  type FollowUpTone,
  type InAppNotification,
  type JobEntry,
  type ReportFormatType,
  type TaskActivity,
  type TaskPriority,
  type UserPreferences,
} from '../types/jobEntry';
import {
  addDaysIso,
  daysBetweenIso,
  formatEtaLabel,
  formatFullDayHeading,
  formatMinutes,
  formatShortDate,
  getNextWorkingDay,
  parseIsoDate,
} from './calendar';

/**
 * Effective working date for a task: plannedDate if set, else original v1.0 date.
 */
export function getEffectivePlannedDate(entry: JobEntry): string {
  return entry.plannedDate || entry.date;
}

export function getOriginalLoggedDate(entry: JobEntry): string {
  return entry.originalLoggedDate || entry.date;
}

export function getEntryPriority(entry: JobEntry): TaskPriority {
  return entry.priority || 'medium';
}

export interface PriorityScoreResult {
  entry: JobEntry;
  score: number;
  reasons: string[];
  isPinned: boolean;
}

/**
 * Deterministic My Day priority ranking following spec scoring rules.
 * Completed tasks are excluded. Externally blocked tasks are excluded unless they have an actionable follow-up due.
 */
export function scoreTaskForToday(
  entry: JobEntry,
  todayIso: string,
  prefs: UserPreferences,
  openBlockersByTask: Record<string, BlockerRecord | undefined>,
  pinnedIds: string[]
): PriorityScoreResult | null {
  if (entry.status === 'completed' || entry.backlog) return null;
  const isPinned = pinnedIds.includes(entry.id);
  const blocker = openBlockersByTask[entry.id];

  // Do not recommend externally blocked tasks as executable work unless pinned or follow-up is due today/overdue
  if (entry.status === 'blocked' && !isPinned) {
    const followUpDue = blocker?.nextFollowUpAt ? blocker.nextFollowUpAt.slice(0, 10) <= todayIso : false;
    if (!followUpDue) return null;
  }

  let score = isPinned ? 1000 : 0;
  const reasons: string[] = [];
  const nextWorkDay = getNextWorkingDay(todayIso, prefs.workingDays, prefs.excludedDates);

  if (entry.eta && entry.eta < todayIso) {
    const days = daysBetweenIso(entry.eta, todayIso);
    score += 50;
    reasons.push(`overdue by ${days} ${days === 1 ? 'day' : 'days'}`);
  } else if (entry.eta === todayIso) {
    score += 40;
    reasons.push('due today');
  } else if (entry.eta === nextWorkDay) {
    score += 25;
    reasons.push(`due ${formatEtaLabel(entry.eta, todayIso).toLowerCase()}`);
  }

  const priority = getEntryPriority(entry);
  if (priority === 'critical') {
    score += 40;
    reasons.push('critical priority');
  } else if (priority === 'high') {
    score += 25;
    reasons.push('high priority');
  } else if (priority === 'medium') {
    score += 10;
  }

  if ((entry.carryForwardCount || 0) > 0) {
    score += 10;
    reasons.push(`carried forward ${entry.carryForwardCount}×`);
  }

  if (entry.status === 'blocked' && blocker?.nextFollowUpAt && blocker.nextFollowUpAt.slice(0, 10) <= todayIso) {
    reasons.push('follow-up due');
  }

  if (isPinned) {
    reasons.unshift('pinned by you');
  }

  return { entry, score, reasons, isPinned };
}

export function getTopThreePriorities(
  entries: JobEntry[],
  todayIso: string,
  prefs: UserPreferences,
  openBlockersByTask: Record<string, BlockerRecord | undefined>,
  pinnedIds: string[]
): PriorityScoreResult[] {
  const scored: PriorityScoreResult[] = [];
  for (const entry of entries) {
    const result = scoreTaskForToday(entry, todayIso, prefs, openBlockersByTask, pinnedIds);
    if (result) scored.push(result);
  }

  const pinnedOrder = new Map(pinnedIds.map((id, idx) => [id, idx]));

  scored.sort((a, b) => {
    if (a.isPinned && b.isPinned) {
      return (pinnedOrder.get(a.entry.id) ?? 99) - (pinnedOrder.get(b.entry.id) ?? 99);
    }
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.eta.localeCompare(b.entry.eta);
  });

  return scored.slice(0, 3);
}

export interface MyDayMetrics {
  todaysTasks: number;
  completedToday: number;
  inProgress: number;
  blocked: number;
  overdue: number;
  followUpsDue: number;
  immediateAttention: number;
}

export function calculateMyDayMetrics(
  entries: JobEntry[],
  blockers: BlockerRecord[],
  todayIso: string
): MyDayMetrics {
  const todayIds = new Set<string>();
  const completedTodayIds = new Set<string>();
  const inProgressIds = new Set<string>();
  const blockedIds = new Set<string>();
  const overdueIds = new Set<string>();

  for (const e of entries) {
    if (e.backlog) continue;
    const planned = getEffectivePlannedDate(e);
    const isCompletedToday =
      e.status === 'completed' &&
      (e.completedDate === todayIso || (!e.completedDate && planned === todayIso));
    if (isCompletedToday) {
      completedTodayIds.add(e.id);
      todayIds.add(e.id);
    } else if (e.status !== 'completed' && planned <= todayIso) {
      todayIds.add(e.id);
    }
    if (e.status === 'in_progress') inProgressIds.add(e.id);
    if (e.status === 'blocked') blockedIds.add(e.id);
    if (e.status !== 'completed' && e.eta && e.eta < todayIso) overdueIds.add(e.id);
  }

  const dueFollowUpIds = new Set<string>();
  for (const b of blockers) {
    if (b.status === 'resolved') continue;
    if (b.nextFollowUpAt && b.nextFollowUpAt.slice(0, 10) <= todayIso) {
      dueFollowUpIds.add(b.id);
    }
  }

  const attentionIds = new Set([...blockedIds, ...overdueIds]);

  return {
    todaysTasks: todayIds.size,
    completedToday: completedTodayIds.size,
    inProgress: inProgressIds.size,
    blocked: blockedIds.size,
    overdue: overdueIds.size,
    followUpsDue: dueFollowUpIds.size,
    immediateAttention: attentionIds.size + dueFollowUpIds.size,
  };
}

export interface WorkloadSummary {
  plannedMinutes: number;
  availableMinutes: number;
  remainingMinutes: number;
  missingEstimateCount: number;
  estimatedTaskCount: number;
  status: 'available' | 'fully_planned' | 'overloaded';
}

/**
 * Computes planned workload without treating missing estimates as zero effort
 * and without inferring working hours from progress percentages.
 */
export function calculateWorkload(entries: JobEntry[], availableWorkingHours = 8): WorkloadSummary {
  const availableMinutes = Math.max(60, Math.round(availableWorkingHours * 60));
  let plannedMinutes = 0;
  let missingEstimateCount = 0;
  let estimatedTaskCount = 0;

  for (const e of entries) {
    if (e.status === 'completed' || e.backlog) continue;
    const est = typeof e.remainingMinutes === 'number' && e.remainingMinutes >= 0
      ? e.remainingMinutes
      : typeof e.estimatedMinutes === 'number' && e.estimatedMinutes > 0
        ? e.estimatedMinutes
        : null;
    if (est === null) {
      missingEstimateCount += 1;
    } else {
      estimatedTaskCount += 1;
      plannedMinutes += est;
    }
  }

  const remainingMinutes = Math.max(0, availableMinutes - plannedMinutes);
  let status: WorkloadSummary['status'] = 'available';
  if (plannedMinutes > availableMinutes) status = 'overloaded';
  else if (plannedMinutes >= availableMinutes * 0.9 && plannedMinutes > 0) status = 'fully_planned';

  return {
    plannedMinutes,
    availableMinutes,
    remainingMinutes,
    missingEstimateCount,
    estimatedTaskCount,
    status,
  };
}

/**
 * Identifies incomplete tasks scheduled before todayIso that qualify for carry-forward.
 * Never returns completed, future, backlog, or excluded tasks.
 */
export function getCarryForwardCandidates(entries: JobEntry[], todayIso: string): JobEntry[] {
  return entries
    .filter((entry) => {
      if (entry.status === 'completed') return false;
      if (entry.backlog) return false;
      if (entry.excludeFromCarryForward) return false;
      const planned = getEffectivePlannedDate(entry);
      return planned < todayIso;
    })
    .sort((a, b) => a.eta.localeCompare(b.eta));
}

export interface SuggestedActionItem {
  id: string;
  kind: 'overdue' | 'blocker_aging' | 'followup_due' | 'carry_heavy' | 'overloaded' | 'due_tomorrow';
  message: string;
  actionLabel: string;
  targetTab?: 'follow-ups' | 'calendar' | 'my-day' | 'log';
  taskId?: string;
}

export function buildSuggestedActions(
  entries: JobEntry[],
  blockers: BlockerRecord[],
  todayIso: string,
  prefs: UserPreferences,
  todayWorkload: WorkloadSummary
): SuggestedActionItem[] {
  const items: SuggestedActionItem[] = [];
  const nextWorkDay = getNextWorkingDay(todayIso, prefs.workingDays, prefs.excludedDates);

  const overdue = entries.filter((e) => e.status !== 'completed' && !e.backlog && e.eta && e.eta < todayIso);
  if (overdue.length > 0) {
    items.push({
      id: `sug_overdue_${todayIso}`,
      kind: 'overdue',
      message: `${overdue.length} ${overdue.length === 1 ? 'task is' : 'tasks are'} overdue.`,
      actionLabel: 'Review',
      taskId: overdue[0].id,
    });
  }

  const agingBlockers = blockers.filter(
    (b) => b.status !== 'resolved' && daysBetweenIso(b.blockedSince, todayIso) >= 3
  );
  if (agingBlockers.length > 0) {
    const maxDays = Math.max(...agingBlockers.map((b) => daysBetweenIso(b.blockedSince, todayIso)));
    items.push({
      id: `sug_blocker_aging_${todayIso}`,
      kind: 'blocker_aging',
      message: `${agingBlockers.length} ${agingBlockers.length === 1 ? 'blocker has' : 'blockers have'} remained unresolved for ${maxDays} days.`,
      actionLabel: 'Follow up',
      targetTab: 'follow-ups',
    });
  }

  const dueFollowUps = blockers.filter(
    (b) => b.status !== 'resolved' && b.nextFollowUpAt && b.nextFollowUpAt.slice(0, 10) <= todayIso
  );
  if (dueFollowUps.length > 0) {
    items.push({
      id: `sug_followup_due_${todayIso}`,
      kind: 'followup_due',
      message: `${dueFollowUps.length} ${dueFollowUps.length === 1 ? 'follow-up is' : 'follow-ups are'} due today or overdue.`,
      actionLabel: 'Open Follow-ups',
      targetTab: 'follow-ups',
    });
  }

  const heavyCarry = entries.filter(
    (e) => e.status !== 'completed' && !e.backlog && (e.carryForwardCount || 0) >= 3
  );
  if (heavyCarry.length > 0) {
    items.push({
      id: `sug_carry_heavy_${todayIso}`,
      kind: 'carry_heavy',
      message: `${heavyCarry.length} ${heavyCarry.length === 1 ? 'task has' : 'tasks have'} been carried forward 3+ times. Consider splitting or blocking.`,
      actionLabel: 'Inspect',
      taskId: heavyCarry[0].id,
    });
  }

  if (todayWorkload.status === 'overloaded') {
    items.push({
      id: `sug_overload_${todayIso}`,
      kind: 'overloaded',
      message: `Planned workload (${formatMinutes(todayWorkload.plannedMinutes)}) exceeds your ${formatMinutes(todayWorkload.availableMinutes)} capacity.`,
      actionLabel: 'Reschedule',
      targetTab: 'calendar',
    });
  }

  const importantTomorrow = entries.filter(
    (e) =>
      e.status !== 'completed' &&
      !e.backlog &&
      e.eta === nextWorkDay &&
      (getEntryPriority(e) === 'critical' || getEntryPriority(e) === 'high')
  );
  if (importantTomorrow.length > 0) {
    items.push({
      id: `sug_tomorrow_${todayIso}`,
      kind: 'due_tomorrow',
      message: `${importantTomorrow.length} high-priority ${importantTomorrow.length === 1 ? 'task is' : 'tasks are'} due ${formatEtaLabel(nextWorkDay, todayIso).toLowerCase()}.`,
      actionLabel: 'View',
      taskId: importantTomorrow[0].id,
    });
  }

  return items;
}

export interface GroupedFollowUps {
  overdue: BlockerRecord[];
  dueToday: BlockerRecord[];
  upcoming: BlockerRecord[];
  waitingResponse: BlockerRecord[];
  unscheduled: BlockerRecord[];
  resolved: BlockerRecord[];
}

export function groupFollowUps(blockers: BlockerRecord[], todayIso: string): GroupedFollowUps {
  const groups: GroupedFollowUps = {
    overdue: [],
    dueToday: [],
    upcoming: [],
    waitingResponse: [],
    unscheduled: [],
    resolved: [],
  };

  for (const b of blockers) {
    if (b.status === 'resolved') {
      groups.resolved.push(b);
      continue;
    }
    if (!b.nextFollowUpAt) {
      if (b.status === 'waiting_response') groups.waitingResponse.push(b);
      else groups.unscheduled.push(b);
      continue;
    }
    const dueDate = b.nextFollowUpAt.slice(0, 10);
    if (dueDate < todayIso) groups.overdue.push(b);
    else if (dueDate === todayIso) groups.dueToday.push(b);
    else if (b.status === 'waiting_response') groups.waitingResponse.push(b);
    else groups.upcoming.push(b);
  }

  groups.overdue.sort((a, b) => (a.nextFollowUpAt || '').localeCompare(b.nextFollowUpAt || ''));
  groups.upcoming.sort((a, b) => (a.nextFollowUpAt || '').localeCompare(b.nextFollowUpAt || ''));
  groups.resolved.sort((a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0));
  return groups;
}

export function buildInAppNotifications(
  entries: JobEntry[],
  blockers: BlockerRecord[],
  todayIso: string,
  dismissedIds: Set<string>
): InAppNotification[] {
  const list: InAppNotification[] = [];
  const taskMap = new Map(entries.map((e) => [e.id, e]));

  for (const b of blockers) {
    if (b.status === 'resolved') continue;
    const taskTitle = taskMap.get(b.taskId)?.usecase || b.title;
    if (b.nextFollowUpAt) {
      const dueDate = b.nextFollowUpAt.slice(0, 10);
      if (dueDate < todayIso) {
        const id = `notif_fu_overdue_${b.id}_${dueDate}`;
        if (!dismissedIds.has(id)) {
          list.push({
            id,
            kind: 'followup_overdue',
            title: `Overdue follow-up: ${b.waitingOn || 'Stakeholder'}`,
            detail: taskTitle,
            taskId: b.taskId,
            dateKey: dueDate,
            severity: 'urgent',
          });
        }
      } else if (dueDate === todayIso) {
        const id = `notif_fu_due_${b.id}_${todayIso}`;
        if (!dismissedIds.has(id)) {
          list.push({
            id,
            kind: 'followup_due',
            title: `Follow-up due today: ${b.waitingOn || 'Stakeholder'}`,
            detail: taskTitle,
            taskId: b.taskId,
            dateKey: todayIso,
            severity: 'warning',
          });
        }
      }
    }

    const daysBlocked = daysBetweenIso(b.blockedSince, todayIso);
    if (daysBlocked >= 3) {
      const id = `notif_blk_aging_${b.id}_${todayIso}`;
      if (!dismissedIds.has(id)) {
        list.push({
          id,
          kind: 'blocker_aging',
          title: `Blocked for ${daysBlocked} days`,
          detail: `${taskTitle} · Waiting on ${b.waitingOn || 'external team'}`,
          taskId: b.taskId,
          dateKey: todayIso,
          severity: 'warning',
        });
      }
    }

    if (b.escalationDate && b.escalationDate <= addDaysIso(todayIso, 1)) {
      const id = `notif_esc_${b.id}_${b.escalationDate}`;
      if (!dismissedIds.has(id)) {
        list.push({
          id,
          kind: 'escalation',
          title: `Escalation date ${formatEtaLabel(b.escalationDate, todayIso)}`,
          detail: taskTitle,
          taskId: b.taskId,
          dateKey: b.escalationDate,
          severity: 'urgent',
        });
      }
    }
  }

  for (const e of entries) {
    if (e.status === 'completed' || !e.eta) continue;
    if (e.eta === addDaysIso(todayIso, 1)) {
      const id = `notif_eta_${e.id}_${e.eta}`;
      if (!dismissedIds.has(id)) {
        list.push({
          id,
          kind: 'eta_soon',
          title: 'ETA tomorrow',
          detail: `${e.usecase} (${e.progress}%)`,
          taskId: e.id,
          dateKey: e.eta,
          severity: 'info',
        });
      }
    }
  }

  const rank = { urgent: 0, warning: 1, info: 2 };
  return list.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/**
 * Matches a candidate project string against existing project names without creating silent duplicates.
 */
export function matchProjectName(
  candidate: string,
  existingProjects: string[]
): { matched: string; candidates: string[]; isNew: boolean } {
  const clean = candidate.trim();
  if (!clean) return { matched: '', candidates: [], isNew: false };
  const lower = clean.toLowerCase();

  // 1. Exact case-insensitive match
  const exact = existingProjects.find((p) => p.toLowerCase() === lower);
  if (exact) return { matched: exact, candidates: [exact], isNew: false };

  // 2. Substring / token overlap match
  const tokens = lower.split(/\s+/).filter((t) => t.length >= 3);
  const scored = existingProjects
    .map((proj) => {
      const pl = proj.toLowerCase();
      let score = 0;
      if (pl.includes(lower) || lower.includes(pl)) score += 3;
      for (const tok of tokens) {
        if (pl.includes(tok)) score += 1;
      }
      return { proj, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 1) {
    return { matched: scored[0].proj, candidates: [scored[0].proj], isNew: false };
  }
  if (scored.length > 1) {
    return {
      matched: scored[0].proj,
      candidates: scored.map((s) => s.proj),
      isNew: false,
    };
  }
  return { matched: clean, candidates: [], isNew: true };
}

export function findSimilarTaskTitle(title: string, entries: JobEntry[]): string | undefined {
  const clean = title.trim().toLowerCase();
  if (clean.length < 6) return undefined;
  const words = new Set(clean.split(/\W+/).filter((w) => w.length >= 4));
  if (words.size === 0) return undefined;

  for (const e of entries) {
    const existing = e.usecase.toLowerCase();
    if (existing === clean) return e.usecase;
    const eWords = existing.split(/\W+/).filter((w) => w.length >= 4);
    const overlap = eWords.filter((w) => words.has(w)).length;
    if (overlap >= Math.max(2, Math.ceil(words.size * 0.65))) {
      return e.usecase;
    }
  }
  return undefined;
}

/**
 * Deterministic offline fallback parser for Quick Capture when AI is disabled or unavailable.
 */
export function parseQuickCaptureLocal(
  rawText: string,
  todayIso: string,
  existingProjects: string[],
  existingEntries: JobEntry[],
  prefs: UserPreferences = DEFAULT_PREFERENCES
): ExtractedTaskPreview[] {
  const lines = rawText
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const lower = line.toLowerCase();

    // Progress %
    let progress = 0;
    const pctMatch = line.match(/(\d{1,3})\s*%/);
    if (pctMatch) {
      progress = Math.max(0, Math.min(100, Number(pctMatch[1])));
    }

    // Priority
    let priority: TaskPriority = 'medium';
    if (/\b(critical|urgent|p0|asap)\b/i.test(lower)) priority = 'critical';
    else if (/\b(high priority|high|p1|important)\b/i.test(lower)) priority = 'high';
    else if (/\b(low priority|low|p3)\b/i.test(lower)) priority = 'low';

    // Status
    let status: EntryStatus = 'planned';
    if (progress === 100 || /\b(done|completed|finished)\b/i.test(lower)) {
      status = 'completed';
      progress = 100;
    } else if (/\b(blocked|waiting on|waiting for|stuck)\b/i.test(lower)) {
      status = 'blocked';
    } else if (progress > 0 || /\b(working on|in progress|active)\b/i.test(lower)) {
      status = 'in_progress';
    }

    // Effort
    let estimatedMinutes: number | undefined;
    const hrMatch = lower.match(/(?:est(?:imated)?\.?\s*)?(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
    const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/);
    if (hrMatch) estimatedMinutes = Math.round(Number(hrMatch[1]) * 60);
    else if (minMatch) estimatedMinutes = Math.round(Number(minMatch[1]));

    // Relative dates
    let eta = todayIso;
    let plannedDate = todayIso;
    if (/\btomorrow\b/i.test(lower)) {
      eta = addDaysIso(todayIso, 1);
      plannedDate = eta;
    } else if (/\bnext week\b/i.test(lower)) {
      eta = getNextWorkingDay(addDaysIso(todayIso, 5), prefs.workingDays, prefs.excludedDates);
    } else {
      const weekdayMap: Record<string, number> = {
        sunday: 0,
        monday: 1,
        tuesday: 2,
        wednesday: 3,
        thursday: 4,
        friday: 5,
        saturday: 6,
      };
      for (const [name, targetDow] of Object.entries(weekdayMap)) {
        if (new RegExp(`\\b${name}\\b`, 'i').test(lower)) {
          const curDow = parseIsoDate(todayIso).getDay();
          let delta = (targetDow - curDow + 7) % 7;
          if (delta === 0 || lower.includes(`next ${name}`)) delta += 7;
          eta = addDaysIso(todayIso, delta);
          break;
        }
      }
    }

    // Project matching
    let projectHint = '';
    const underMatch = line.match(/\b(?:under|for project|project:?)\s+([A-Za-z0-9 &_-]{2,40})/i);
    if (underMatch) {
      projectHint = underMatch[1].replace(/[.,;].*$/, '').trim();
    } else {
      for (const proj of existingProjects) {
        if (lower.includes(proj.toLowerCase())) {
          projectHint = proj;
          break;
        }
      }
    }
    const projMatch = matchProjectName(projectHint, existingProjects);

    // Waiting on
    let waitingOn: string | undefined;
    const waitMatch = line.match(/\bwaiting\s+(?:on|for)\s+(?:the\s+)?([A-Za-z0-9 &_-]{2,40})/i);
    if (waitMatch) waitingOn = waitMatch[1].replace(/[.,;].*$/, '').trim();

    const cleanedTitle = line.slice(0, 140);
    const duplicateWarning = findSimilarTaskTitle(cleanedTitle, existingEntries);

    return {
      tempId: `qc_${Date.now()}_${index}`,
      selected: true,
      title: cleanedTitle,
      projectName: projMatch.matched,
      matchedProjectCandidates: projMatch.candidates,
      isNewProject: projMatch.isNew || !projMatch.matched,
      update: 'Captured via Quick Capture',
      plannedDate,
      eta,
      priority,
      status,
      progress,
      estimatedMinutes,
      waitingOn,
      needsClarification: !projMatch.matched || projMatch.candidates.length > 1,
      clarificationQuestions: !projMatch.matched
        ? ['Confirm which project this task belongs to.']
        : projMatch.candidates.length > 1
          ? ['Multiple projects matched — pick the right one.']
          : [],
      duplicateWarning,
    };
  });
}

/**
 * Deterministic follow-up message template generator (works without AI).
 */
export function generateFollowUpTemplate(params: {
  tone: FollowUpTone;
  taskTitle: string;
  project: string;
  blockerReason: string;
  waitingOn: string;
  eta?: string;
  lastNote?: string;
}): string {
  const recipient = params.waitingOn?.trim() || 'team';
  const etaClause = params.eta ? ` Our target ETA is ${formatShortDate(params.eta)}.` : '';
  const prevClause = params.lastNote ? `\n\nContext from last check-in: ${params.lastNote}` : '';

  if (params.tone === 'teams') {
    return `Hi ${recipient} — quick check-in on "${params.taskTitle}" (${params.project}). Still waiting on: ${params.blockerReason}. Any update on timeline?${etaClause}`;
  }

  if (params.tone === 'friendly') {
    return `Subject: Quick check-in: ${params.taskTitle}\n\nHi ${recipient},\n\nHope you're doing well! Just checking in on ${params.blockerReason} for "${params.taskTitle}" under ${params.project}.${etaClause}${prevClause}\n\nWhenever you have a moment, could you share a quick update?\n\nThanks!`;
  }

  if (params.tone === 'urgent') {
    return `Subject: Urgent follow-up: ${params.taskTitle} (${params.project})\n\nHi ${recipient},\n\nFollowing up urgently on ${params.blockerReason}, which is currently blocking "${params.taskTitle}".${etaClause}${prevClause}\n\nCould you please confirm next steps and expected resolution time today so we can stay on schedule?\n\nThank you.`;
  }

  if (params.tone === 'escalation') {
    return `Subject: Escalation request — ${params.taskTitle} (${params.project})\n\nHi ${recipient},\n\nThis item remains blocked pending ${params.blockerReason}.${etaClause}${prevClause}\n\nBecause this impacts downstream delivery, could we align on an owner and resolution ETA, or escalate to the appropriate team lead if needed?\n\nAppreciate your help moving this forward.`;
  }

  return `Subject: Follow-up on ${params.taskTitle} (${params.project})\n\nHi ${recipient},\n\nI am following up regarding ${params.blockerReason} for "${params.taskTitle}".${etaClause}${prevClause}\n\nCould you please share an update on the expected resolution timeline? This will help us proceed with the remaining activities.\n\nThank you.`;
}

/**
 * Deterministic multi-format End-of-Day report generator preserving actual task data.
 */
export function generateFormattedReport(params: {
  format: ReportFormatType;
  reviewDate: string;
  nextWorkingDate: string;
  completed: JobEntry[];
  inProgress: JobEntry[];
  blocked: JobEntry[];
  followUps: BlockerRecord[];
  tomorrowPlan: JobEntry[];
  markdown?: boolean;
}): string {
  const {
    format,
    reviewDate,
    nextWorkingDate,
    completed,
    inProgress,
    blocked,
    followUps,
    tomorrowPlan,
    markdown = false,
  } = params;

  const headingDate = formatFullDayHeading(reviewDate);
  const nextLabel = formatShortDate(nextWorkingDate);
  const bullet = (text: string) => `- ${text}`;

  if (format === 'standup_5pt') {
    const all = [...completed, ...inProgress, ...blocked];
    if (markdown) {
      return [
        `### Daily 5-Point Brief — ${headingDate}`,
        '',
        '| Usecase | Project | Update | ETA | Progress |',
        '| :--- | :--- | :--- | :--- | ---: |',
        ...all.map(
          (e) =>
            `| ${e.usecase.replace(/\|/g, '/')} | ${e.project.replace(/\|/g, '/')} | ${e.update.replace(/\|/g, '/')} | ${formatShortDate(e.eta)} | ${e.progress}% (${STATUS_META[e.status].label}) |`
        ),
      ].join('\n');
    }
    const lines = [`DAILY 5-POINT BRIEF — ${headingDate}`, ''];
    all.forEach((e, i) => {
      lines.push(`${i + 1}. ${e.usecase}`);
      lines.push(`   • Project: ${e.project}`);
      lines.push(`   • Update: ${e.update}`);
      lines.push(`   • ETA: ${formatShortDate(e.eta)} | Progress: ${e.progress}% (${STATUS_META[e.status].label})`);
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  if (format === 'short_manager' || format === 'teams') {
    const lines = [
      markdown ? `**Daily Update — ${headingDate}**` : `Daily Update — ${headingDate}`,
      `Done: ${completed.length} | Active: ${inProgress.length} | Blocked: ${blocked.length}`,
    ];
    if (completed.length > 0) {
      lines.push('', markdown ? '**Completed**' : 'Completed');
      completed.forEach((e) => lines.push(bullet(`${e.usecase} (${e.project})`)));
    }
    if (inProgress.length > 0) {
      lines.push('', markdown ? '**In Progress**' : 'In Progress');
      inProgress.forEach((e) => lines.push(bullet(`${e.usecase} — ${e.progress}%`)));
    }
    if (blocked.length > 0) {
      lines.push('', markdown ? '**Blockers**' : 'Blockers');
      blocked.forEach((e) => lines.push(bullet(`${e.usecase} (${e.update})`)));
    }
    if (tomorrowPlan.length > 0) {
      lines.push('', markdown ? `**Next (${nextLabel})**` : `Next (${nextLabel})`);
      tomorrowPlan.slice(0, 3).forEach((e) => lines.push(bullet(e.usecase)));
    }
    return lines.join('\n');
  }

  const lines: string[] = [];
  if (format === 'email') {
    lines.push(`Subject: Daily Work Update — ${headingDate}`, '');
  }
  lines.push(markdown ? `## Daily Work Update — ${headingDate}` : `DAILY WORK UPDATE\n${headingDate}`, '');

  lines.push(markdown ? '### Completed Today' : 'Completed Today');
  if (completed.length === 0) lines.push(bullet('No tasks completed today.'));
  else completed.forEach((e) => lines.push(bullet(`${e.usecase} (${e.project}) — ${e.update}`)));

  lines.push('', markdown ? '### In Progress' : 'In Progress');
  if (inProgress.length === 0) lines.push(bullet('No active tasks in progress.'));
  else inProgress.forEach((e) => lines.push(bullet(`${e.usecase} (${e.project}) — ${e.progress}% complete. ${e.update}`)));

  lines.push('', markdown ? '### Blockers' : 'Blockers');
  if (blocked.length === 0) lines.push(bullet('No active blockers.'));
  else blocked.forEach((e) => lines.push(bullet(`${e.usecase} (${e.project}) — ${e.update}`)));

  if (followUps.length > 0) {
    lines.push('', markdown ? '### Follow-ups' : 'Follow-ups');
    followUps.forEach((f) => {
      const due = f.nextFollowUpAt ? formatShortDate(f.nextFollowUpAt.slice(0, 10)) : 'Pending';
      lines.push(bullet(`${f.waitingOn || 'Stakeholder'}: ${f.title} (Next follow-up: ${due})`));
    });
  }

  lines.push('', markdown ? `### Plan for Next Working Day (${nextLabel})` : `Plan for ${nextLabel}`);
  if (tomorrowPlan.length === 0) lines.push(bullet('To be finalized tomorrow.'));
  else tomorrowPlan.forEach((e) => lines.push(bullet(`${e.usecase} (${e.project}) — ${PRIORITY_META[getEntryPriority(e)].label} priority`)));

  return lines.join('\n');
}

export function getLatestProgressDelta(
  entry: JobEntry,
  activities: TaskActivity[],
  todayIso: string
): { morningProgress?: number; delta?: number } {
  const todayProgressEvents = activities
    .filter((a) => a.taskId === entry.id && a.activityDate === todayIso && a.eventType === 'progress_changed')
    .sort((a, b) => a.createdAt - b.createdAt);
  if (todayProgressEvents.length === 0) return {};
  const firstPrev = Number(todayProgressEvents[0].previousValue);
  if (!Number.isFinite(firstPrev)) return {};
  return {
    morningProgress: firstPrev,
    delta: entry.progress - firstPrev,
  };
}

export function formatFollowUpSummaryText(records: FollowUpRecord[]): string {
  if (records.length === 0) return '';
  return records
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)[0].notes;
}
