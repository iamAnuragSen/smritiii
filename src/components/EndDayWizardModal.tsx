import { Check, X, Copy, Sparkles } from './FreehandIcons';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  PRIORITY_META,
  STATUS_META,
  type AiRefineMode,
  type BlockerRecord,
  type DailyReview,
  type JobEntry,
  type ReportFormatType,
  type TaskActivity,
  type UserPreferences,
} from '../types/jobEntry';
import {
  formatFullDayHeading,
  formatMinutes,
  formatShortDate,
  getNextWorkingDay,
} from '../utils/calendar';
import {
  calculateWorkload,
  generateFormattedReport,
  getEffectivePlannedDate,
  getEntryPriority,
  getLatestProgressDelta,
} from '../utils/v2Logic';
import { refineReportWithAi } from '../lib/aiClient';

type UnfinishedAction = 'carry_next_day' | 'reschedule' | 'backlog' | 'skip';

interface EndDayWizardModalProps {
  open: boolean;
  todayIso: string;
  entries: JobEntry[];
  blockers: BlockerRecord[];
  activities: TaskActivity[];
  prefs: UserPreferences;
  existingReview?: DailyReview | null;
  aiAvailable: boolean;
  onClose: () => void;
  onSaveDraft: (review: DailyReview) => Promise<void>;
  onCompleteReview: (params: {
    review: DailyReview;
    unfinishedDecisions: Array<{ taskId: string; action: UnfinishedAction; targetDate: string }>;
    tomorrowPriorities: string[];
  }) => Promise<void>;
}

const STEP_LABELS = [
  'Today',
  'Unfinished',
  'Blockers',
  'Tomorrow',
  'Report',
];

const REPORT_FORMAT_LABELS: Record<ReportFormatType, string> = {
  standup_5pt: '5-point Standup',
  detailed_eod: 'Detailed EOD',
  short_manager: 'Short Manager Update',
  teams: 'Teams Message',
  email: 'Email Update',
};

export function EndDayWizardModal({
  open,
  todayIso,
  entries,
  blockers,
  activities,
  prefs,
  existingReview,
  aiAvailable,
  onClose,
  onSaveDraft,
  onCompleteReview,
}: EndDayWizardModalProps) {
  const nextWorkingDate = useMemo(
    () => getNextWorkingDay(todayIso, prefs.workingDays, prefs.excludedDates),
    [todayIso, prefs.workingDays, prefs.excludedDates]
  );

  const [step, setStep] = useState(0);
  const [unfinishedActions, setUnfinishedActions] = useState<Record<string, UnfinishedAction>>({});
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [tomorrowTop3, setTomorrowTop3] = useState<string[]>([]);
  const [reportFormat, setReportFormat] = useState<ReportFormatType>('detailed_eod');
  const [reportText, setReportText] = useState('');
  const [refineMode, setRefineMode] = useState<AiRefineMode>('professional');
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const todayTasks = useMemo(
    () =>
      entries.filter((e) => {
        if (e.backlog) return false;
        const planned = getEffectivePlannedDate(e);
        if (e.status === 'completed') {
          return e.completedDate === todayIso || (!e.completedDate && planned === todayIso);
        }
        return planned <= todayIso;
      }),
    [entries, todayIso]
  );

  const completedToday = useMemo(
    () =>
      todayTasks.filter(
        (e) =>
          e.status === 'completed' &&
          (e.completedDate === todayIso || (!e.completedDate && getEffectivePlannedDate(e) === todayIso))
      ),
    [todayTasks, todayIso]
  );

  const inProgressToday = useMemo(
    () => todayTasks.filter((e) => e.status === 'in_progress'),
    [todayTasks]
  );

  const blockedToday = useMemo(
    () => todayTasks.filter((e) => e.status === 'blocked'),
    [todayTasks]
  );

  const unfinished = useMemo(
    () => todayTasks.filter((e) => e.status !== 'completed'),
    [todayTasks]
  );

  const openBlockers = useMemo(
    () => blockers.filter((b) => b.status !== 'resolved'),
    [blockers]
  );

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setRefineError('');
    setCopied(false);

    const initActions: Record<string, UnfinishedAction> = {};
    const initDates: Record<string, string> = {};
    for (const u of unfinished) {
      const saved = existingReview?.carryForwardSelections?.[u.id];
      initActions[u.id] =
        saved === 'carry_next_day' || saved === 'reschedule' || saved === 'backlog' || saved === 'skip'
          ? saved
          : u.status === 'blocked' && prefs.blockedCarryMode === 'keep_separate'
            ? 'skip'
            : 'carry_next_day';
      initDates[u.id] = nextWorkingDate;
    }
    setUnfinishedActions(initActions);
    setRescheduleDates(initDates);

    if (existingReview?.nextDayPriorities?.length) {
      setTomorrowTop3(existingReview.nextDayPriorities.slice(0, 3));
    } else {
      const suggested = [...unfinished]
        .filter((e) => e.status !== 'blocked')
        .sort((a, b) => PRIORITY_META[getEntryPriority(b)].rank - PRIORITY_META[getEntryPriority(a)].rank)
        .slice(0, 3)
        .map((e) => e.id);
      setTomorrowTop3(suggested);
    }

    const fmt = existingReview?.reportFormat || 'detailed_eod';
    setReportFormat(fmt);
    setReportText(
      existingReview?.reportContent ||
        generateFormattedReport({
          format: fmt,
          reviewDate: todayIso,
          nextWorkingDate,
          completed: completedToday,
          inProgress: inProgressToday,
          blocked: blockedToday,
          followUps: openBlockers,
          tomorrowPlan: unfinished.slice(0, 3),
        })
    );
  }, [open]);

  const regenerateReport = (fmt: ReportFormatType) => {
    setReportFormat(fmt);
    const tomorrowPlan = entries.filter((e) => tomorrowTop3.includes(e.id));
    setReportText(
      generateFormattedReport({
        format: fmt,
        reviewDate: todayIso,
        nextWorkingDate,
        completed: completedToday,
        inProgress: inProgressToday,
        blocked: blockedToday,
        followUps: openBlockers,
        tomorrowPlan,
      })
    );
  };

  if (!open) return null;

  const toggleTomorrowPriority = (taskId: string) => {
    setTomorrowTop3((prev) => {
      if (prev.includes(taskId)) return prev.filter((id) => id !== taskId);
      if (prev.length >= 3) return prev;
      return [...prev, taskId];
    });
  };

  const buildReviewObject = (status: 'draft' | 'completed'): DailyReview => {
    const now = Date.now();
    return {
      id: todayIso,
      ownerId: existingReview?.ownerId || 'local',
      reviewDate: todayIso,
      timezone: prefs.timezone,
      taskSnapshots: todayTasks.map((e) => ({
        taskId: e.id,
        usecase: e.usecase,
        project: e.project,
        status: e.status,
        progress: e.progress,
        morningProgress: getLatestProgressDelta(e, activities, todayIso).morningProgress,
        eta: e.eta,
        update: e.update,
      })),
      completedTaskIds: completedToday.map((e) => e.id),
      unfinishedTaskIds: unfinished.map((e) => e.id),
      blockerSummary: openBlockers.map((b) => `${b.title} (Waiting on ${b.waitingOn})`),
      carryForwardSelections: unfinishedActions,
      nextWorkingDate,
      nextDayPriorities: tomorrowTop3,
      reportContent: reportText,
      reportFormat,
      reportVersion: (existingReview?.reportVersion || 0) + 1,
      reviewStatus: status,
      createdAt: existingReview?.createdAt || now,
      completedAt: status === 'completed' ? now : existingReview?.completedAt ?? null,
      updatedAt: now,
    };
  };

  const handleRefine = async () => {
    if (!prefs.aiEnabled || !aiAvailable) {
      setRefineError('AI refinement requires server AI configuration and must be enabled in Preferences.');
      return;
    }
    setRefining(true);
    setRefineError('');
    const res = await refineReportWithAi({
      draft: reportText,
      mode: refineMode,
      format: reportFormat,
    });
    setRefining(false);
    if (!res.ok || !res.data?.refinedText) {
      setRefineError(res.error || 'Could not refine report right now.');
      return;
    }
    setReportText(res.data.refinedText);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      const review = buildReviewObject('completed');
      const unfinishedDecisions = unfinished.map((u) => ({
        taskId: u.id,
        action: unfinishedActions[u.id] || 'skip',
        targetDate:
          unfinishedActions[u.id] === 'reschedule'
            ? rescheduleDates[u.id] || nextWorkingDate
            : nextWorkingDate,
      }));
      await onCompleteReview({
        review,
        unfinishedDecisions,
        tomorrowPriorities: tomorrowTop3,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const tomorrowCandidates = unfinished.filter((u) => unfinishedActions[u.id] === 'carry_next_day' || tomorrowTop3.includes(u.id));
  const tomorrowWorkload = calculateWorkload(tomorrowCandidates, prefs.availableWorkingHours);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-[2px] md:items-center md:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="eod-title"
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:max-w-3xl md:rounded-xl md:border md:border-edge"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-edge px-5 py-4">
          <div>
            <h2 id="eod-title" className="text-base font-semibold text-label">
              End-of-Day Review — {formatFullDayHeading(todayIso)}
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              Step {step + 1} of {STEP_LABELS.length}: {STEP_LABELS[step]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close End Day wizard"
            className="rounded-lg p-1.5 text-secondary hover:bg-tint hover:text-label"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-5 gap-1 border-b border-edge bg-tint px-5 py-2.5">
          {STEP_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (idx === 4) regenerateReport(reportFormat);
                setStep(idx);
              }}
              className={`rounded-md px-2 py-1 text-left text-[11px] font-medium transition-colors ${
                idx === step
                  ? 'bg-action text-action-label'
                  : idx < step
                    ? 'bg-tint text-emphasis'
                    : 'text-secondary hover:bg-tint'
              }`}
            >
              <span className="hidden sm:inline">{idx + 1}. {label}</span>
              <span className="sm:hidden">{idx + 1}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-edge p-3">
                  <p className="text-[11px] text-secondary">Completed</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-emphasis tabular-nums">
                    {completedToday.length}
                  </p>
                </div>
                <div className="rounded-lg border border-edge p-3">
                  <p className="text-[11px] text-secondary">In Progress</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-emphasis tabular-nums">
                    {inProgressToday.length}
                  </p>
                </div>
                <div className="rounded-lg border border-edge p-3">
                  <p className="text-[11px] text-secondary">Blocked</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-label notice tabular-nums">
                    {blockedToday.length}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-divider rounded-xl border border-edge">
                {todayTasks.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-secondary">
                    No tasks scheduled for today.
                  </p>
                ) : (
                  todayTasks.map((t) => {
                    const deltaInfo = getLatestProgressDelta(t, activities, todayIso);
                    return (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-label">{t.usecase}</p>
                          <p className="text-secondary">
                            {t.project} · <span className={STATUS_META[t.status].textClass}>{STATUS_META[t.status].label}</span>
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-label tabular-nums">
                          {t.progress}%
                          {typeof deltaInfo.delta === 'number' && deltaInfo.delta !== 0 && (
                            <span className={deltaInfo.delta > 0 ? 'ml-1.5 text-emphasis' : 'ml-1.5 text-label notice'}>
                              ({deltaInfo.delta > 0 ? '+' : ''}{deltaInfo.delta}%)
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="text-xs text-label">
                Decide how to handle each unfinished task. Original ETAs and task history are always preserved.
              </p>
              {unfinished.length === 0 ? (
                <div className="rounded-xl border border-edge bg-tint p-6 text-center text-xs text-label">
                  Every task planned for today is completed.
                </div>
              ) : (
                <div className="divide-y divide-divider rounded-xl border border-edge">
                  {unfinished.map((u) => (
                    <div key={u.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-label">{u.usecase}</p>
                        <p className="text-[11px] text-secondary">
                          {u.project} · {u.progress}% · ETA {formatShortDate(u.eta)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={unfinishedActions[u.id] || 'carry_next_day'}
                          onChange={(e) =>
                            setUnfinishedActions((prev) => ({
                              ...prev,
                              [u.id]: e.target.value as UnfinishedAction,
                            }))
                          }
                          className="h-8 rounded-lg border border-edge bg-surface px-2 text-xs"
                        >
                          <option value="carry_next_day">Move to {formatShortDate(nextWorkingDate)}</option>
                          <option value="reschedule">Pick date</option>
                          <option value="backlog">Move to backlog</option>
                          <option value="skip">Leave as is</option>
                        </select>
                        {unfinishedActions[u.id] === 'reschedule' && (
                          <input
                            type="date"
                            value={rescheduleDates[u.id] || nextWorkingDate}
                            onChange={(e) =>
                              setRescheduleDates((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="h-8 rounded-lg border border-edge px-2 font-mono text-xs tabular-nums"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p className="text-xs text-label">
                Active blockers and follow-ups included in your EOD report summary.
              </p>
              {openBlockers.length === 0 ? (
                <div className="rounded-xl border border-edge bg-tint p-6 text-center text-xs text-label">
                  No open blockers right now.
                </div>
              ) : (
                <div className="divide-y divide-divider rounded-xl border border-edge">
                  {openBlockers.map((b) => (
                    <div key={b.id} className="px-4 py-3 text-xs">
                      <p className="font-semibold text-label">{b.title}</p>
                      <p className="mt-0.5 text-label">
                        Waiting on {b.waitingOn}
                        {b.nextFollowUpAt
                          ? ` · Next follow-up: ${formatShortDate(b.nextFollowUpAt.slice(0, 10))}`
                          : ' · No follow-up date set'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-tint px-3.5 py-2.5 text-xs">
                <span>
                  Next working day: <strong className="font-mono">{formatFullDayHeading(nextWorkingDate)}</strong>
                </span>
                <span className="font-mono text-label tabular-nums">
                  {formatMinutes(tomorrowWorkload.plannedMinutes)} / {formatMinutes(tomorrowWorkload.availableMinutes)} planned
                </span>
              </div>
              <p className="text-xs text-label">
                Pick up to 3 priorities for tomorrow ({tomorrowTop3.length}/3 selected).
              </p>
              <div className="divide-y divide-divider rounded-xl border border-edge">
                {unfinished.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-secondary">
                    No unfinished tasks to schedule for tomorrow.
                  </p>
                ) : (
                  unfinished.map((u) => {
                    const checked = tomorrowTop3.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className="flex cursor-pointer items-center gap-3 px-4 py-3 text-xs hover:bg-tint"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTomorrowPriority(u.id)}
                          className="rounded border-edge text-emphasis"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-label">{u.usecase}</p>
                          <p className="text-secondary">
                            {u.project} · {PRIORITY_META[getEntryPriority(u)].label}
                          </p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Report format"
                  value={reportFormat}
                  onChange={(e) => regenerateReport(e.target.value as ReportFormatType)}
                  className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium"
                >
                  {Object.entries(REPORT_FORMAT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Refinement style"
                    value={refineMode}
                    onChange={(e) => setRefineMode(e.target.value as AiRefineMode)}
                    className="h-9 rounded-lg border border-edge bg-surface px-2 text-xs"
                  >
                    <option value="professional">More professional</option>
                    <option value="concise">More concise</option>
                    <option value="grammar">Fix grammar</option>
                    <option value="management">Management style</option>
                  </select>
                  <button
                    type="button"
                    disabled={refining}
                    onClick={handleRefine}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                    {refining ? 'Refining...' : 'Refine with AI'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {refineError && (
                <p className="rounded-lg border border-edge bg-tint px-3 py-2 text-xs text-label notice">
                  {refineError}
                </p>
              )}

              <textarea
                rows={12}
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                className="w-full rounded-lg border border-edge bg-surface p-3 font-mono text-xs leading-relaxed text-label focus:border-emphasis focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-tint px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={async () => {
              await onSaveDraft(buildReviewObject('draft'));
              onClose();
            }}
            className="text-xs font-medium text-label hover:text-label"
          >
            Save draft &amp; close
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
            )}
            {step < 4 ? (
              <button
                type="button"
                onClick={() => {
                  const next = step + 1;
                  if (next === 4) regenerateReport(reportFormat);
                  setStep(next);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-action px-4 text-xs font-medium text-action-label"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinish}
                className="h-9 rounded-lg bg-action px-4 text-xs font-medium text-action-label disabled:opacity-60"
              >
                {submitting ? 'Completing...' : 'Complete End Day'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
