import { X, CalendarDays } from './FreehandIcons';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { STATUS_META, type JobEntry } from '../types/jobEntry';
import { daysBetweenIso, formatShortDate } from '../utils/calendar';
import { getEffectivePlannedDate } from '../utils/v2Logic';

export type CarryActionType = 'carry_today' | 'reschedule' | 'backlog' | 'exclude' | 'skip';

export interface CarryForwardDecision {
  taskId: string;
  action: CarryActionType;
  targetDate?: string;
}

interface CarryForwardModalProps {
  open: boolean;
  todayIso: string;
  candidates: JobEntry[];
  onClose: () => void;
  onDismissForToday: () => void;
  onApplyDecisions: (decisions: CarryForwardDecision[]) => Promise<void>;
}

export function CarryForwardModal({
  open,
  todayIso,
  candidates,
  onClose,
  onDismissForToday,
  onApplyDecisions,
}: CarryForwardModalProps) {
  const [actions, setActions] = useState<Record<string, CarryActionType>>({});
  const [targetDates, setTargetDates] = useState<Record<string, string>>({});
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initActions: Record<string, CarryActionType> = {};
    const initDates: Record<string, string> = {};
    for (const c of candidates) {
      initActions[c.id] = 'carry_today';
      initDates[c.id] = todayIso;
    }
    setActions(initActions);
    setTargetDates(initDates);
  }, [open, candidates, todayIso]);

  if (!open || candidates.length === 0) return null;

  const setAllCarry = () => {
    const next: Record<string, CarryActionType> = {};
    for (const c of candidates) next[c.id] = 'carry_today';
    setActions(next);
  };

  const handleApply = async () => {
    setApplying(true);
    try {
      const decisions: CarryForwardDecision[] = candidates.map((c) => ({
        taskId: c.id,
        action: actions[c.id] || 'skip',
        targetDate: actions[c.id] === 'reschedule' ? targetDates[c.id] || todayIso : todayIso,
      }));
      await onApplyDecisions(decisions);
      onClose();
    } finally {
      setApplying(false);
    }
  };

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
        aria-labelledby="carry-forward-title"
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:max-w-2xl md:rounded-xl md:border md:border-edge"
      >
        <div className="flex items-start justify-between border-b border-edge px-5 py-4">
          <div>
            <h2 id="carry-forward-title" className="text-base font-semibold text-label">
              Unfinished tasks from earlier days
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              Carrying a task forward updates its planned date without duplicating it or changing its original ETA.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close carry forward dialog"
            className="rounded-lg p-1.5 text-secondary hover:bg-tint hover:text-label"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-edge bg-tint px-5 py-2.5 text-xs">
          <span className="font-medium text-label">
            {candidates.length} {candidates.length === 1 ? 'task needs' : 'tasks need'} review
          </span>
          <button
            type="button"
            onClick={setAllCarry}
            className="font-medium text-emphasis hover:underline"
          >
            Select carry to today for all
          </button>
        </div>

        <div className="flex-1 divide-y divide-divider overflow-y-auto px-5">
          {candidates.map((task) => {
            const planned = getEffectivePlannedDate(task);
            const ageDays = daysBetweenIso(planned, todayIso);
            const action = actions[task.id] || 'carry_today';
            const carryCount = task.carryForwardCount || 0;

            return (
              <div key={task.id} className="space-y-2.5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-label">{task.usecase}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary">
                      <span className="font-medium text-label">{task.project}</span>
                      <span>·</span>
                      <span className={STATUS_META[task.status].textClass}>
                        {STATUS_META[task.status].label} ({task.progress}%)
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        Planned {formatShortDate(planned)} ({ageDays}d ago)
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">ETA {formatShortDate(task.eta)}</span>
                    </p>
                    {carryCount >= 3 && (
                      <p className="mt-1 text-xs font-medium text-label notice">
                        Carried forward {carryCount}× — consider splitting, rescheduling, or marking blocked.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Action for ${task.usecase}`}
                    value={action}
                    onChange={(e) =>
                      setActions((prev) => ({
                        ...prev,
                        [task.id]: e.target.value as CarryActionType,
                      }))
                    }
                    className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label focus:border-emphasis focus:outline-none"
                  >
                    <option value="carry_today">Carry forward to today</option>
                    <option value="reschedule">Schedule for another date</option>
                    <option value="backlog">Move to backlog</option>
                    <option value="exclude">Stop asking (exclude)</option>
                    <option value="skip">Leave as is for now</option>
                  </select>

                  {action === 'reschedule' && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-label">
                      <CalendarDays className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                      <input
                        type="date"
                        value={targetDates[task.id] || todayIso}
                        onChange={(e) =>
                          setTargetDates((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        className="h-9 rounded-lg border border-edge bg-surface px-2 font-mono text-xs tabular-nums focus:border-emphasis focus:outline-none"
                      />
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-tint px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onDismissForToday}
            className="text-xs font-medium text-secondary hover:text-label"
          >
            Dismiss for today
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-edge bg-surface px-3.5 text-xs font-medium text-label hover:bg-tint"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying}
              onClick={handleApply}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-action px-4 text-xs font-medium text-action-label disabled:opacity-60"
            >
              <span>{applying ? 'Applying...' : 'Apply changes'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
