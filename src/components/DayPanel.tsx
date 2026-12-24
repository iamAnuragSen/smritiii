import { Check, Plus, Copy, Pencil, RotateCcw, Trash2 } from './FreehandIcons';
import { Description } from './Description';
import { useState } from 'react';
import { STATUS_META, type EntryStatus, type JobEntry } from '../types/jobEntry';
import { formatEtaLabel, formatReadableDate, isOverdueEta } from '../utils/calendar';

interface DayPanelProps {
  selectedDate: string;
  todayIso: string;
  entries: JobEntry[];
  onAddEntryForDate: (date: string) => void;
  onEditEntry: (entry: JobEntry) => void;
  onDeleteEntry: (entry: JobEntry) => void;
  onQuickProgress: (entry: JobEntry, nextProgress: number, nextStatus: EntryStatus) => void;
  onCopyDayBrief: () => void;
}

export function DayPanel({
  selectedDate,
  todayIso,
  entries,
  onAddEntryForDate,
  onEditEntry,
  onDeleteEntry,
  onQuickProgress,
  onCopyDayBrief,
}: DayPanelProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const completedCount = entries.filter((e) => e.status === 'completed').length;
  const avgProgress =
    entries.length > 0
      ? Math.round(entries.reduce((sum, e) => sum + e.progress, 0) / entries.length)
      : 0;

  return (
    <aside
      aria-label={`Tasks for ${selectedDate}`}
      className="flex flex-col rounded-xl border border-edge bg-surface"
    >
      {/* Day Header */}
      <div className="flex items-start justify-between gap-3 border-b border-edge px-5 py-4">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold tracking-tight text-label">
            {formatReadableDate(selectedDate, todayIso)}
          </h2>
          <p className="mt-1 text-xs text-secondary tabular-nums">
            {entries.length === 0
              ? 'No tasks logged yet'
              : `${entries.length} ${entries.length === 1 ? 'task' : 'tasks'} · ${completedCount} done · ${avgProgress}% avg`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onCopyDayBrief}
              title="Copy 5-point brief"
              aria-label="Copy daily 5-point brief"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onAddEntryForDate(selectedDate)}
            aria-label={`Add task for ${selectedDate}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-emphasis transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-emphasis"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Task List or Empty State */}
      {entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <p className="text-sm font-medium text-label">Clear schedule for this day</p>
          <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-secondary">
            Capture work in 5 concise points: usecase, project, update, ETA, and progress.
          </p>
          <button
            type="button"
            onClick={() => onAddEntryForDate(selectedDate)}
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg border border-edge bg-surface px-4 text-sm font-medium text-label transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-emphasis"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add task for this day
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-divider">
          {entries.map((entry) => {
            const meta = STATUS_META[entry.status];
            const overdue = isOverdueEta(entry.eta, entry.status, todayIso);
            const confirming = confirmDeleteId === entry.id;

            return (
              <li key={entry.id} className="px-5 py-4 transition-colors hover:bg-tint">
                {/* 1. Usecase (primary line) + actions */}
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold leading-snug text-label">
                    {entry.usecase}
                  </h3>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      aria-label={`Edit "${entry.usecase}"`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-secondary transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {!confirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        aria-label={`Delete "${entry.usecase}"`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-secondary transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-edge"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1 pl-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteEntry(entry);
                          }}
                          className="h-7 whitespace-nowrap rounded-md bg-action px-2 text-[11px] font-medium text-action-label"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-7 whitespace-nowrap rounded-md px-2 text-[11px] font-medium text-label hover:bg-tint"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Project · Status · ETA (unboxed zero-pill metadata) */}
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-secondary">
                  <span className="font-medium text-label">{entry.project}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-mono tabular-nums ${overdue ? 'font-medium text-label notice' : ''}`}>
                    ETA {formatEtaLabel(entry.eta, todayIso)}
                    {overdue ? ' (overdue)' : ''}
                  </span>
                </p>

                {/* 3. Concise Update */}
                <div className="mt-2.5 text-xs leading-relaxed text-label"><Description text={entry.update} html={entry.updateHtml} /></div>

                {/* 4 & 5. Progress bar + quick update controls */}
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full progress-track bg-tint"
                      role="progressbar"
                      aria-valuenow={entry.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Progress for ${entry.usecase}`}
                    >
                      <div
                        className={`h-full transition-all duration-200 ${meta.barClass}`}
                        style={{ width: `${entry.progress}%` }}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right font-mono text-xs font-medium text-label tabular-nums">
                      {entry.progress}%
                    </span>
                  </div>

                  {entry.status !== 'completed' ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onQuickProgress(entry, Math.min(100, entry.progress + 25), 'in_progress')
                        }
                        aria-label={`Advance "${entry.usecase}" by 25 percent`}
                        className="h-8 whitespace-nowrap rounded-md border border-edge px-2 text-[11px] font-medium text-label transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-emphasis"
                      >
                        +25%
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickProgress(entry, 100, 'completed')}
                        aria-label={`Mark "${entry.usecase}" completed`}
                        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-edge bg-tint px-2 text-[11px] font-medium text-emphasis transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-edge"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Done
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onQuickProgress(entry, 75, 'in_progress')}
                      aria-label={`Reopen "${entry.usecase}"`}
                      className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-edge px-2 text-[11px] font-medium text-label transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-emphasis"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reopen
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
