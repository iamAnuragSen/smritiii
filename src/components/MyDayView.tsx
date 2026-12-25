import { CalendarArrowUp, Check, Plus, Sunset, AlertTriangle, Clock, Pin, Search, Sparkles } from './FreehandIcons';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, PinOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PRIORITY_META,
  STATUS_META,
  type AiPlanSuggestion,
  type ActiveTab,
  type BlockerRecord,
  type JobEntry,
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
  getGreeting,
  getNextWorkingDay,
} from '../utils/calendar';
import {
  buildSuggestedActions,
  calculateMyDayMetrics,
  calculateWorkload,
  getEffectivePlannedDate,
  getEntryPriority,
  getTopThreePriorities,
} from '../utils/v2Logic';
import { planDayWithAi } from '../lib/aiClient';

interface MyDayViewProps {
  displayName: string;
  todayIso: string;
  entries: JobEntry[];
  blockers: BlockerRecord[];
  prefs: UserPreferences;
  pinnedTaskIds: string[];
  carryForwardCandidatesCount: number;
  aiAvailable: boolean;
  onSavePinnedIds: (nextIds: string[]) => void;
  onOpenNewEntry: () => void;
  onOpenQuickCapture: () => void;
  onOpenEndDay: () => void;
  onOpenCarryForward: () => void;
  onEditEntry: (entry: JobEntry) => void;
  onQuickProgress: (entry: JobEntry, nextProgress: number, nextStatus: JobEntry['status']) => void;
  onMoveToDate: (entry: JobEntry, targetDate: string) => void;
  onChangePriority: (entry: JobEntry, priority: TaskPriority) => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

type GroupFilter =
  | 'all'
  | 'today'
  | 'overdue'
  | 'in_progress'
  | 'blocked'
  | 'completed';

export function MyDayView({
  displayName,
  todayIso,
  entries,
  blockers,
  prefs,
  pinnedTaskIds,
  carryForwardCandidatesCount,
  aiAvailable,
  onSavePinnedIds,
  onOpenNewEntry,
  onOpenQuickCapture,
  onOpenEndDay,
  onOpenCarryForward,
  onEditEntry,
  onQuickProgress,
  onMoveToDate,
  onChangePriority,
  onNavigateTab,
}: MyDayViewProps) {
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'priority' | 'eta' | 'progress'>('priority');
  const [showCompleted, setShowCompleted] = useState(false);
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [aiPlanError, setAiPlanError] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState<AiPlanSuggestion | null>(null);

  const openBlockersByTask = useMemo(() => {
    const map: Record<string, BlockerRecord | undefined> = {};
    for (const b of blockers) {
      if (b.status !== 'resolved') map[b.taskId] = b;
    }
    return map;
  }, [blockers]);

  const metrics = useMemo(
    () => calculateMyDayMetrics(entries, blockers, todayIso),
    [entries, blockers, todayIso]
  );

  const topThree = useMemo(
    () => getTopThreePriorities(entries, todayIso, prefs, openBlockersByTask, pinnedTaskIds),
    [entries, todayIso, prefs, openBlockersByTask, pinnedTaskIds]
  );

  const todaysActiveEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          !e.backlog &&
          e.status !== 'completed' &&
          getEffectivePlannedDate(e) <= todayIso
      ),
    [entries, todayIso]
  );

  const workload = useMemo(
    () => calculateWorkload(todaysActiveEntries, prefs.availableWorkingHours),
    [todaysActiveEntries, prefs.availableWorkingHours]
  );

  const suggestedActions = useMemo(
    () => buildSuggestedActions(entries, blockers, todayIso, prefs, workload),
    [entries, blockers, todayIso, prefs, workload]
  );

  const nextWorkingDay = useMemo(
    () => getNextWorkingDay(todayIso, prefs.workingDays, prefs.excludedDates),
    [todayIso, prefs.workingDays, prefs.excludedDates]
  );

  // Deduplicated task grouping (each task appears in its single primary bucket)
  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesSearch = (e: JobEntry) => {
      if (!q) return true;
      return (
        e.usecase.toLowerCase().includes(q) ||
        e.project.toLowerCase().includes(q) ||
        e.update.toLowerCase().includes(q)
      );
    };

    const sortEntries = (list: JobEntry[]) => {
      return [...list].sort((a, b) => {
        if (sortBy === 'eta') return a.eta.localeCompare(b.eta);
        if (sortBy === 'progress') return b.progress - a.progress;
        const pDiff = PRIORITY_META[getEntryPriority(b)].rank - PRIORITY_META[getEntryPriority(a)].rank;
        if (pDiff !== 0) return pDiff;
        return a.eta.localeCompare(b.eta);
      });
    };

    const topIds = new Set(topThree.map((t) => t.entry.id));
    const overdue: JobEntry[] = [];
    const dueToday: JobEntry[] = [];
    const blocked: JobEntry[] = [];
    const plannedToday: JobEntry[] = [];
    const completedToday: JobEntry[] = [];

    for (const e of entries) {
      if (e.backlog || !matchesSearch(e)) continue;
      const planned = getEffectivePlannedDate(e);
      if (e.status === 'completed') {
        if (e.completedDate === todayIso || (!e.completedDate && planned === todayIso)) {
          completedToday.push(e);
        }
        continue;
      }
      if (groupFilter === 'completed') continue;
      if (groupFilter === 'today' && planned > todayIso) continue;
      if (groupFilter === 'overdue' && !(e.eta && e.eta < todayIso)) continue;
      if (groupFilter === 'in_progress' && e.status !== 'in_progress') continue;
      if (groupFilter === 'blocked' && e.status !== 'blocked') continue;

      if (groupFilter === 'all' && topIds.has(e.id)) continue;

      if (e.eta && e.eta < todayIso) overdue.push(e);
      else if (e.status === 'blocked') blocked.push(e);
      else if (e.eta === todayIso) dueToday.push(e);
      else if (planned <= todayIso) plannedToday.push(e);
      else if (groupFilter !== 'all') plannedToday.push(e);
    }

    return {
      overdue: sortEntries(overdue),
      dueToday: sortEntries(dueToday),
      blocked: sortEntries(blocked),
      plannedToday: sortEntries(plannedToday),
      completedToday: sortEntries(completedToday),
    };
  }, [entries, todayIso, search, sortBy, groupFilter, topThree]);

  const upcomingDeadlines = useMemo(() => {
    const horizon = addDaysIso(todayIso, 7);
    return entries
      .filter((e) => e.status !== 'completed' && !e.backlog && e.eta > todayIso && e.eta <= horizon)
      .sort((a, b) => a.eta.localeCompare(b.eta))
      .slice(0, 5);
  }, [entries, todayIso]);

  const togglePin = (taskId: string) => {
    if (pinnedTaskIds.includes(taskId)) {
      onSavePinnedIds(pinnedTaskIds.filter((id) => id !== taskId));
    } else {
      onSavePinnedIds([...pinnedTaskIds.slice(0, 2), taskId]);
    }
  };

  const movePin = (taskId: string, dir: -1 | 1) => {
    const base = topThree.map((t) => t.entry.id);
    const idx = base.indexOf(taskId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= base.length) return;
    const copy = [...base];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    onSavePinnedIds(copy);
  };

  const handlePlanMyDay = async () => {
    if (!prefs.aiEnabled) {
      setAiPlanError('AI assistance is disabled in Preferences.');
      return;
    }
    const pool = entries
      .filter((e) => e.status !== 'completed' && !e.backlog)
      .slice(0, 25)
      .map((e) => ({
        id: e.id,
        usecase: e.usecase,
        project: e.project,
        eta: e.eta,
        plannedDate: getEffectivePlannedDate(e),
        priority: getEntryPriority(e),
        status: e.status,
        progress: e.progress,
        estimatedMinutes: e.estimatedMinutes,
        carryForwardCount: e.carryForwardCount,
      }));
    if (pool.length === 0) return;

    setAiPlanLoading(true);
    setAiPlanError('');
    const result = await planDayWithAi({
      todayIso,
      availableMinutes: workload.availableMinutes,
      tasks: pool,
    });
    setAiPlanLoading(false);

    if (!result.ok || !result.data) {
      setAiPlanError(result.error || 'Could not generate AI plan right now.');
      return;
    }
    setAiSuggestion(result.data);
  };

  const applyAiSuggestion = () => {
    if (!aiSuggestion) return;
    const validIds = aiSuggestion.orderedTaskIds
      .filter((id) => entries.some((e) => e.id === id && e.status !== 'completed'))
      .slice(0, 3);
    if (validIds.length > 0) {
      onSavePinnedIds(validIds);
    }
    setAiSuggestion(null);
  };

  const summaryCards: {
    id: GroupFilter | 'follow-ups';
    label: string;
    value: number;
    accent?: string;
  }[] = [
    { id: 'today', label: "Today's Tasks", value: metrics.todaysTasks },
    { id: 'completed', label: 'Completed Today', value: metrics.completedToday, accent: 'text-emphasis' },
    { id: 'in_progress', label: 'In Progress', value: metrics.inProgress, accent: 'text-emphasis' },
    { id: 'blocked', label: 'Blocked', value: metrics.blocked, accent: metrics.blocked > 0 ? 'text-label notice' : undefined },
    { id: 'overdue', label: 'Overdue', value: metrics.overdue, accent: metrics.overdue > 0 ? 'text-label notice' : undefined },
    { id: 'follow-ups', label: 'Follow-ups Due', value: metrics.followUpsDue, accent: metrics.followUpsDue > 0 ? 'text-label notice' : undefined },
  ];

  const renderTaskRow = (entry: JobEntry) => {
    const meta = STATUS_META[entry.status];
    const prio = PRIORITY_META[getEntryPriority(entry)];
    const carryCount = entry.carryForwardCount || 0;
    const planned = getEffectivePlannedDate(entry);
    const isPinned = pinnedTaskIds.includes(entry.id);
    const blocker = openBlockersByTask[entry.id];

    return (
      <div
        key={entry.id}
        className="flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-tint sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <button
              type="button"
              onClick={() => onEditEntry(entry)}
              className="text-left text-sm font-medium text-label hover:text-emphasis"
            >
              {entry.usecase}
            </button>
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-secondary">
            <span className="font-medium text-label">{entry.project}</span>
            <span>·</span>
            <span className={meta.textClass}>{meta.label}</span>
            <span>·</span>
            <span className={prio.textClass}>{prio.label}</span>
            <span>·</span>
            <span className="font-mono tabular-nums">ETA {formatEtaLabel(entry.eta, todayIso)}</span>
            {entry.estimatedMinutes ? (
              <>
                <span>·</span>
                <span className="font-mono tabular-nums">{formatMinutes(entry.estimatedMinutes)}</span>
              </>
            ) : null}
            {carryCount > 0 && (
              <>
                <span>·</span>
                <span className={carryCount >= 3 ? 'font-medium text-label notice' : 'text-secondary'}>
                  Carried {carryCount}×
                </span>
              </>
            )}
            {planned < todayIso && (
              <>
                <span>·</span>
                <span className="text-label notice">From {formatShortDate(planned)}</span>
              </>
            )}
          </p>
          {entry.status === 'blocked' && blocker && (
            <p className="mt-1 text-xs text-label notice">
              Waiting on {blocker.waitingOn}
              {blocker.nextFollowUpAt ? ` · Follow up ${formatShortDate(blocker.nextFollowUpAt.slice(0, 10))}` : ''}
            </p>
          )}
          {entry.nextAction && (
            <p className="mt-1 text-xs text-label">Next: {entry.nextAction}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-16 overflow-hidden rounded-full progress-track bg-tint">
              <div
                className={`h-full transition-all ${meta.barClass}`}
                style={{ width: `${entry.progress}%` }}
              />
            </div>
            <span className="w-8 text-right font-mono text-xs font-medium text-label tabular-nums">
              {entry.progress}%
            </span>
          </div>

          {entry.status !== 'completed' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const nextProg = Math.min(100, entry.progress + 25);
                  const nextStat =
                    nextProg >= 100
                      ? 'completed'
                      : entry.status === 'planned'
                        ? 'in_progress'
                        : entry.status;
                  onQuickProgress(entry, nextProg, nextStat);
                }}
                className="h-8 rounded-md border border-edge bg-surface px-2 font-mono text-[11px] font-medium text-label hover:bg-tint"
                title="Increment progress by 25%"
              >
                +25%
              </button>
              <button
                type="button"
                onClick={() => onQuickProgress(entry, 100, 'completed')}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-surface px-2 text-xs font-medium text-emphasis hover:bg-tint"
                title="Mark completed"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Done</span>
              </button>
              <button
                type="button"
                onClick={() => onMoveToDate(entry, nextWorkingDay)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-edge bg-surface text-label hover:bg-tint"
                title={`Move to next working day (${formatShortDate(nextWorkingDay)})`}
                aria-label="Move to tomorrow"
              >
                <CalendarArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => togglePin(entry.id)}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                  isPinned
                    ? 'border-emphasis bg-tint text-emphasis'
                    : 'border-edge bg-surface text-secondary hover:bg-tint hover:text-label'
                }`}
                title={isPinned ? 'Unpin from Top 3' : 'Pin to Top 3'}
                aria-label={isPinned ? 'Unpin priority' : 'Pin priority'}
              >
                {isPinned ? <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
              <select
                aria-label={`Priority for ${entry.usecase}`}
                value={getEntryPriority(entry)}
                onChange={(e) => onChangePriority(entry, e.target.value as TaskPriority)}
                className="hidden h-8 rounded-md border border-edge bg-surface px-1.5 text-[11px] font-medium text-label lg:block"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderSection = (title: string, items: JobEntry[], emptyHint?: string, accentClass?: string) => {
    if (items.length === 0 && !emptyHint) return null;
    return (
      <section className="overflow-hidden rounded-xl border border-edge bg-surface">
        <div className="flex items-center justify-between border-b border-edge px-4 py-2.5">
          <h3 className={`text-xs font-semibold tracking-wide uppercase ${accentClass || 'text-label'}`}>
            {title}
          </h3>
          <span className="font-mono text-xs text-secondary tabular-nums">{items.length}</span>
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-5 text-xs text-secondary">{emptyHint}</p>
        ) : (
          <div className="divide-y divide-divider">{items.map(renderTaskRow)}</div>
        )}
      </section>
    );
  };

  const greeting = getGreeting(new Date().getHours());
  const workloadPct = Math.min(100, Math.round((workload.plannedMinutes / workload.availableMinutes) * 100));

  return (
    <div className="space-y-5">
      {/* Header / Greeting Row */}
      <div className="day-hero">
        <div>
          <h1 className="break-words text-2xl font-bold tracking-tight text-label sm:text-3xl">
            {displayName ? `${greeting}, ${displayName}` : greeting}
          </h1>
          <p className="mt-1 text-sm font-medium text-label">
            {formatFullDayHeading(todayIso)} ·{' '}
            {metrics.immediateAttention > 0
              ? `${metrics.immediateAttention} ${metrics.immediateAttention === 1 ? 'item needs' : 'items need'} attention`
              : 'All clear for today'}
          </p>
        </div>
        <img className="planner-art" src="/day-planner.svg" alt="" />
        <div className="hero-actions flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQuickCapture}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
          >
            <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
            Quick Capture
          </button>
          <button
            type="button"
            onClick={onOpenEndDay}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
          >
            <Sunset className="h-3.5 w-3.5 text-label notice" aria-hidden="true" />
            End Day
          </button>
          <button
            type="button"
            onClick={onOpenNewEntry}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-action px-3.5 text-xs font-medium text-action-label"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add task
          </button>
        </div>
      </div>

      {/* Carry Forward Banner */}
      {carryForwardCandidatesCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-tint px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-label notice">
            <AlertTriangle className="h-4 w-4 shrink-0 text-label notice" aria-hidden="true" />
            <span>
              <strong className="font-semibold">{carryForwardCandidatesCount}</strong> unfinished{' '}
              {carryForwardCandidatesCount === 1 ? 'task' : 'tasks'} from earlier working days waiting for review.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenCarryForward}
            className="h-8 rounded-lg bg-action px-3 text-xs font-medium text-action-label"
          >
            Review carry-forward
          </button>
        </div>
      )}

      {/* 6 Clickable Summary Cards */}
      <div className="day-metrics grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {summaryCards.map((card) => {
          const isSelected = card.id !== 'follow-ups' && groupFilter === card.id;
          return (
            <button
              key={card.id}
              aria-pressed={card.id === 'follow-ups' ? undefined : isSelected}
              type="button"
              onClick={() => {
                if (card.id === 'follow-ups') {
                  onNavigateTab('follow-ups');
                } else {
                  const nextId = card.id;
                  setGroupFilter((prev) => (prev === nextId ? 'all' : nextId));
                }
              }}
              className={`rounded-xl border bg-surface p-3.5 text-left transition-colors ${
                isSelected
                  ? 'border-emphasis ring-1 ring-emphasis'
                  : 'border-edge hover:border-edge'
              }`}
            >
              <p className="text-xs font-medium text-label">{card.label}</p>
              <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${card.accent || 'text-label'}`}>
                {card.value}
                <span aria-hidden="true" className="metric-arrow">↗</span>
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left 2 Columns: Top 3 + Task List */}
        <div className="space-y-5 lg:col-span-2">
          {/* Top 3 Priorities */}
          <section className="overflow-hidden rounded-xl border border-edge bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-label">Top 3 Priorities</h2>
                <p className="text-xs text-secondary">
                  Ranked by due date, priority, carry-forward age, and manual pins.
                </p>
              </div>
              {prefs.aiEnabled && (
                <button
                  type="button"
                  disabled={aiPlanLoading}
                  onClick={handlePlanMyDay}
                  title={aiAvailable ? 'Suggest Top 3 with AI' : 'AI requires server configuration'}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                  {aiPlanLoading ? 'Planning...' : 'AI Plan My Day'}
                </button>
              )}
            </div>

            {aiPlanError && (
              <div className="border-b border-edge bg-tint px-4 py-2 text-xs text-label notice">
                {aiPlanError}
              </div>
            )}

            {aiSuggestion && (
              <div className="border-b border-edge bg-tint px-4 py-3">
                <p className="text-xs font-semibold text-emphasis">AI Suggested Plan (review before applying)</p>
                <p className="mt-1 text-xs text-emphasis">{aiSuggestion.rationale}</p>
                <ol className="mt-2 space-y-1 text-xs text-label">
                  {aiSuggestion.orderedTaskIds.slice(0, 3).map((id, idx) => {
                    const match = entries.find((e) => e.id === id);
                    return (
                      <li key={id} className="flex items-start gap-2">
                        <span className="font-mono font-semibold text-emphasis">{idx + 1}.</span>
                        <span>
                          {match ? match.usecase : id}
                          {aiSuggestion.perTaskNotes?.[id] ? ` — ${aiSuggestion.perTaskNotes[id]}` : ''}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={applyAiSuggestion}
                    className="h-7 rounded-md bg-action px-3 text-xs font-medium text-action-label"
                  >
                    Apply to Top 3
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="h-7 rounded-md border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {topThree.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-secondary">
                No active priorities right now. Add a task or review backlog items.
              </div>
            ) : (
              <div className="divide-y divide-divider">
                {topThree.map(({ entry, reasons, isPinned }, idx) => {
                  const meta = STATUS_META[entry.status];
                  return (
                    <div key={entry.id} className="flex items-start gap-3 px-4 py-3.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-tint font-mono text-xs font-semibold text-label tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onEditEntry(entry)}
                          className="text-left text-sm font-semibold text-label hover:text-emphasis"
                        >
                          {entry.usecase}
                        </button>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-secondary">
                          <span className="font-medium text-label">{entry.project}</span>
                          <span>·</span>
                          <span className={meta.textClass}>{entry.progress}%</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">ETA {formatEtaLabel(entry.eta, todayIso)}</span>
                        </p>
                        {entry.status === 'blocked' && openBlockersByTask[entry.id] && (
                          <p className="mt-0.5 text-[11px] text-label notice">
                            Waiting on {openBlockersByTask[entry.id]!.waitingOn}
                            {openBlockersByTask[entry.id]!.nextFollowUpAt
                              ? ` · Follow up ${formatShortDate(openBlockersByTask[entry.id]!.nextFollowUpAt!.slice(0, 10))}`
                              : ''}
                          </p>
                        )}
                        {reasons.length > 0 && (
                          <p className="mt-1 text-[11px] text-secondary">
                            Why: {reasons.join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePin(entry.id, -1)}
                          aria-label="Move priority up"
                          className="rounded p-1.5 text-secondary hover:bg-tint hover:text-label disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === topThree.length - 1}
                          onClick={() => movePin(entry.id, 1)}
                          aria-label="Move priority down"
                          className="rounded p-1.5 text-secondary hover:bg-tint hover:text-label disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePin(entry.id)}
                          aria-label={isPinned ? 'Unpin priority' : 'Pin priority'}
                          className={`rounded p-1.5 ${
                            isPinned ? 'text-emphasis hover:bg-tint' : 'text-secondary hover:bg-tint hover:text-label'
                          }`}
                        >
                          {isPinned ? <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickProgress(entry, 100, 'completed')}
                          aria-label="Complete priority"
                          className="rounded p-1.5 text-emphasis hover:bg-tint"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-secondary" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search today's tasks or projects..."
                className="h-9 w-full rounded-lg border border-edge bg-surface pr-3 pl-9 text-xs text-label placeholder:text-secondary focus:border-emphasis focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter group"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as GroupFilter)}
              className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label"
            >
              <option value="all">All active</option>
              <option value="today">Today only</option>
              <option value="overdue">Overdue</option>
              <option value="in_progress">In Progress</option>
              <option value="blocked">Blocked</option>
              <option value="completed">Completed Today</option>
            </select>
            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'priority' | 'eta' | 'progress')}
              className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label"
            >
              <option value="priority">Sort: Priority</option>
              <option value="eta">Sort: ETA</option>
              <option value="progress">Sort: Progress</option>
            </select>
          </div>

          {/* Deduplicated Task Groups */}
          <div className="space-y-4">
            {groupFilter !== 'completed' && (
              <>
                {renderSection('Overdue', grouped.overdue, undefined, 'text-label notice')}
                {renderSection('Due Today', grouped.dueToday, undefined, 'text-emphasis')}
                {renderSection('Blocked / Waiting Follow-up', grouped.blocked, undefined, 'text-label notice')}
                {renderSection(
                  'Planned & Active',
                  grouped.plannedToday,
                  grouped.overdue.length === 0 && grouped.dueToday.length === 0 && grouped.blocked.length === 0
                    ? 'No additional tasks matching your filter.'
                    : undefined
                )}
              </>
            )}

            {/* Completed Today collapsible */}
            <section className="overflow-hidden rounded-xl border border-edge bg-surface">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-tint"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emphasis uppercase">
                  {showCompleted || groupFilter === 'completed' ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Completed Today
                </span>
                <span className="font-mono text-xs text-secondary tabular-nums">
                  {grouped.completedToday.length}
                </span>
              </button>
              {(showCompleted || groupFilter === 'completed') && (
                grouped.completedToday.length === 0 ? (
                  <p className="border-t border-edge px-4 py-4 text-xs text-secondary">
                    Nothing completed yet today.
                  </p>
                ) : (
                  <div className="divide-y divide-divider border-t border-edge">
                    {grouped.completedToday.map(renderTaskRow)}
                  </div>
                )
              )}
            </section>
          </div>
        </div>

        {/* Right Column: Workload, Suggested Actions, Upcoming Deadlines */}
        <div className="space-y-5">
          {/* Workload Indicator */}
          <section className="rounded-xl border border-edge bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-label">
                <Clock className="h-4 w-4 text-secondary" aria-hidden="true" />
                Today&apos;s Workload
              </h2>
              <span
                className={`text-xs font-semibold ${
                  workload.status === 'overloaded'
                    ? 'text-label notice'
                    : workload.status === 'fully_planned'
                      ? 'text-label notice'
                      : 'text-emphasis'
                }`}
              >
                {workload.status === 'overloaded'
                  ? 'Overloaded'
                  : workload.status === 'fully_planned'
                    ? 'Fully planned'
                    : 'Available'}
              </span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full progress-track bg-tint">
              <div
                className={`h-full transition-all ${
                  workload.status === 'overloaded'
                    ? 'status-blocked'
                    : workload.status === 'fully_planned'
                      ? 'status-blocked'
                      : 'status-active'
                }`}
                style={{ width: `${workloadPct}%` }}
              />
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-secondary">Estimated effort</dt>
                <dd className="mt-0.5 font-mono font-semibold text-label tabular-nums">
                  {formatMinutes(workload.plannedMinutes)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Available capacity</dt>
                <dd className="mt-0.5 font-mono font-semibold text-label tabular-nums">
                  {formatMinutes(workload.availableMinutes)}
                </dd>
              </div>
            </dl>
            {workload.missingEstimateCount > 0 && (
              <p className="mt-2.5 text-[11px] text-secondary">
                {workload.missingEstimateCount} active{' '}
                {workload.missingEstimateCount === 1 ? 'task lacks' : 'tasks lack'} a time estimate (not counted as zero).
              </p>
            )}
          </section>

          {/* Suggested Actions */}
          <section className="overflow-hidden rounded-xl border border-edge bg-surface">
            <div className="border-b border-edge px-4 py-3">
              <h2 className="text-sm font-semibold text-label">Suggested Actions</h2>
            </div>
            {suggestedActions.length === 0 ? (
              <p className="px-4 py-5 text-xs text-secondary">
                You&apos;re in good shape — no urgent recommendations right now.
              </p>
            ) : (
              <div className="divide-y divide-divider">
                {suggestedActions.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <p className="text-xs leading-relaxed text-label">{item.message}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.targetTab) onNavigateTab(item.targetTab);
                        else if (item.taskId) {
                          const target = entries.find((e) => e.id === item.taskId);
                          if (target) onEditEntry(target);
                        }
                      }}
                      className="shrink-0 text-xs font-semibold text-emphasis hover:underline"
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Deadlines */}
          <section className="overflow-hidden rounded-xl border border-edge bg-surface">
            <div className="flex items-center justify-between border-b border-edge px-4 py-3">
              <h2 className="text-sm font-semibold text-label">Upcoming (7 days)</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-xs font-medium text-emphasis hover:underline"
              >
                Calendar
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="px-4 py-5 text-xs text-secondary">No upcoming deadlines in the next 7 days.</p>
            ) : (
              <div className="divide-y divide-divider">
                {upcomingDeadlines.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onEditEntry(entry)}
                    className="flex w-full items-start justify-between gap-2 px-4 py-2.5 text-left hover:bg-tint"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-label">{entry.usecase}</p>
                      <p className="text-[11px] text-secondary">{entry.project}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-label tabular-nums">
                      {daysBetweenIso(todayIso, entry.eta)}d
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
