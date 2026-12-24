import { Plus, Download, Pencil, Trash2 } from './FreehandIcons';
import { Description } from './Description';
import { useMemo, useState } from 'react';
import {
  STATUS_META,
  type DailyReview,
  type EntryStatus,
  type JobEntry,
  type TaskActivity,
} from '../types/jobEntry';
import {
  formatDateTimeLabel,
  formatEtaLabel,
  formatFullDayHeading,
  formatShortDate,
  isOverdueEta,
} from '../utils/calendar';

interface DailyLogViewProps {
  entries: JobEntry[];
  todayIso: string;
  activities?: TaskActivity[];
  dailyReviews?: DailyReview[];
  onEditEntry: (entry: JobEntry) => void;
  onDeleteEntry: (entry: JobEntry) => void;
  onQuickProgress: (entry: JobEntry, nextProgress: number, nextStatus: EntryStatus) => void;
  onOpenNewEntry: () => void;
  onExportCsv: () => void;
}

type LogSubTab = 'activities' | 'carry_forward' | 'reviews';

export function DailyLogView({
  entries,
  todayIso,
  activities = [],
  dailyReviews = [],
  onEditEntry,
  onDeleteEntry,
  onQuickProgress,
  onOpenNewEntry,
  onExportCsv,
}: DailyLogViewProps) {
  const [subTab, setSubTab] = useState<LogSubTab>('activities');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...entries].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.eta.localeCompare(b.eta);
      }),
    [entries]
  );

  const taskMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const carryHistory = useMemo(
    () =>
      activities
        .filter((a) => a.eventType === 'carried_forward' || a.eventType === 'rescheduled')
        .sort((a, b) => b.createdAt - a.createdAt),
    [activities]
  );

  const sortedReviews = useMemo(
    () => [...dailyReviews].sort((a, b) => b.reviewDate.localeCompare(a.reviewDate)),
    [dailyReviews]
  );

  const renderSubTabs = () => (
    <div role="tablist" aria-label="Daily Log views" className="inline-flex rounded-lg bg-tint p-0.5">
      {(
        [
          ['activities', 'Activities'],
          ['carry_forward', `Carry-forward (${carryHistory.length})`],
          ['reviews', `Previous Reviews (${sortedReviews.length})`],
        ] as [LogSubTab, string][]
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={subTab === id}
          onClick={() => setSubTab(id)}
          className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            subTab === id
              ? 'bg-action text-action-label'
              : 'text-label hover:text-label'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (subTab === 'carry_forward') {
    return (
      <section className="overflow-hidden rounded-xl border border-edge bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-label">Carry-forward history</h2>
            <p className="text-xs text-secondary">Audit trail of tasks moved between working days without duplication.</p>
          </div>
          {renderSubTabs()}
        </div>
        {carryHistory.length === 0 ? (
          <p className="px-5 py-12 text-center text-xs text-secondary">
            No carry-forward or reschedule events recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-divider">
            {carryHistory.map((item) => {
              const task = taskMap.get(item.taskId);
              return (
                <div key={item.id} className="flex flex-col gap-1 px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-label">
                      {task ? task.usecase : item.taskId}
                    </p>
                    <p className="text-label">
                      {item.eventType === 'carried_forward' ? 'Carried forward' : 'Rescheduled'}:{' '}
                      <span className="font-mono">{item.previousValue || '—'}</span> →{' '}
                      <span className="font-mono">{item.newValue || '—'}</span>
                    </p>
                    {item.note && <p className="text-secondary">{item.note}</p>}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-secondary tabular-nums">
                    {formatDateTimeLabel(new Date(item.createdAt).toISOString())}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (subTab === 'reviews') {
    return (
      <section className="overflow-hidden rounded-xl border border-edge bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-label">Previous daily reviews</h2>
            <p className="text-xs text-secondary">Saved End-of-Day summaries and drafts.</p>
          </div>
          {renderSubTabs()}
        </div>
        {sortedReviews.length === 0 ? (
          <p className="px-5 py-12 text-center text-xs text-secondary">
            No End-of-Day reviews saved yet. Start one from My Day or End Day.
          </p>
        ) : (
          <div className="divide-y divide-divider">
            {sortedReviews.map((rev) => {
              const expanded = expandedReviewId === rev.id;
              return (
                <div key={rev.id} className="px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setExpandedReviewId(expanded ? null : rev.id)}
                    className="flex w-full items-center justify-between gap-3 text-left"
                  >
                    <div>
                      <p className="text-sm font-semibold text-label">
                        {formatFullDayHeading(rev.reviewDate)}
                      </p>
                      <p className="text-xs text-secondary">
                        {rev.reviewStatus === 'completed' ? 'Completed' : 'Draft'} · {rev.completedTaskIds?.length || 0} done · {rev.unfinishedTaskIds?.length || 0} unfinished
                      </p>
                    </div>
                    <span className="text-xs font-medium text-emphasis">
                      {expanded ? 'Hide report' : 'View report'}
                    </span>
                  </button>
                  {expanded && (
                    <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-edge bg-tint p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-label">
                      {rev.reportContent}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (sorted.length === 0) {
    return (
      <section className="rounded-xl border border-edge bg-surface px-6 py-16 text-center">
        <div className="mb-5 flex justify-center">{renderSubTabs()}</div>
        <h2 className="text-base font-semibold text-label">No matching tasks found</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-secondary">
          Try clearing your active filter or log a new 5-point entry to populate your daily ledger.
        </p>
        <button
          type="button"
          onClick={onOpenNewEntry}
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-action px-4 text-sm font-medium text-action-label transition-colors"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Log task
        </button>
      </section>
    );
  }

  return (
    <section className="ledger overflow-hidden rounded-xl border border-edge bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-3.5">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-label">Daily log ledger</h2>
          <p className="text-xs text-secondary tabular-nums">
            Showing {sorted.length} {sorted.length === 1 ? 'entry' : 'entries'} across all 5 points
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {renderSubTabs()}
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label transition-colors hover:bg-tint"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Desktop Data Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-edge bg-tint text-xs font-medium text-secondary">
              <th className="py-2.5 pr-3 pl-5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium">Usecase</th>
              <th className="px-3 py-2.5 font-medium">Project</th>
              <th className="px-3 py-2.5 font-medium">Update</th>
              <th className="px-3 py-2.5 font-medium">ETA</th>
              <th className="px-3 py-2.5 text-right font-medium">Progress</th>
              <th className="py-2.5 pr-5 pl-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {sorted.map((entry) => {
              const meta = STATUS_META[entry.status];
              const overdue = isOverdueEta(entry.eta, entry.status, todayIso);
              const confirming = confirmDeleteId === entry.id;

              return (
                <tr key={entry.id} className="align-top transition-colors hover:bg-tint">
                  <td className="py-3 pr-3 pl-5 font-mono text-xs whitespace-nowrap text-label tabular-nums">
                    {formatShortDate(entry.date)}
                  </td>
                  <td className="max-w-[240px] px-3 py-3 text-xs font-semibold leading-snug text-label">
                    {entry.usecase}
                    {(entry.carryForwardCount || 0) > 0 && (
                      <span className="ml-1.5 font-normal text-label notice">
                        · {entry.carryForwardCount}×
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-xs whitespace-nowrap text-label">
                    {entry.project}
                  </td>
                  <td className="max-w-[300px] px-3 py-3 text-xs leading-relaxed text-label">
                    <Description text={entry.update} html={entry.updateHtml} />
                  </td>
                  <td
                    className={`px-3 py-3 font-mono text-xs whitespace-nowrap tabular-nums ${
                      overdue ? 'font-medium text-label notice' : 'text-label'
                    }`}
                  >
                    {formatEtaLabel(entry.eta, todayIso)}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex flex-col items-end gap-1">
                      <span className={`font-mono text-xs font-medium tabular-nums ${meta.textClass}`}>
                        {entry.progress}% · {meta.shortLabel}
                      </span>
                      <div className="h-1 w-20 overflow-hidden rounded-full progress-track bg-tint">
                        <div
                          className={`h-full ${meta.barClass}`}
                          style={{ width: `${entry.progress}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onQuickProgress(
                            entry,
                            entry.status === 'completed' ? 75 : 100,
                            entry.status === 'completed' ? 'in_progress' : 'completed'
                          )
                        }
                        className="h-7 rounded-md px-2 text-[11px] font-medium text-label transition-colors hover:bg-tint hover:text-label"
                      >
                        {entry.status === 'completed' ? 'Reopen' : 'Done'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        aria-label={`Edit "${entry.usecase}"`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-secondary transition-colors hover:bg-tint hover:text-label"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {!confirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={`Delete "${entry.usecase}"`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-secondary transition-colors hover:bg-tint hover:text-label"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteEntry(entry);
                          }}
                          className="h-7 rounded-md bg-action px-2 text-[11px] font-medium text-action-label"
                        >
                          Confirm
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Card List */}
      <ul className="divide-y divide-divider md:hidden">
        {sorted.map((entry) => {
          const meta = STATUS_META[entry.status];
          const overdue = isOverdueEta(entry.eta, entry.status, todayIso);
          return (
            <li key={entry.id} className="px-4 py-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold leading-snug text-label">{entry.usecase}</h3>
                <button
                  type="button"
                  onClick={() => onEditEntry(entry)}
                  aria-label={`Edit "${entry.usecase}"`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-secondary hover:bg-tint"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-secondary">
                <span className="font-mono tabular-nums">{formatShortDate(entry.date)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-label">{entry.project}</span>
                <span aria-hidden="true">·</span>
                <span className={overdue ? 'font-medium text-label notice' : ''}>
                  ETA {formatEtaLabel(entry.eta, todayIso)}
                </span>
              </p>
              <div className="mt-2 text-xs leading-relaxed text-label"><Description text={entry.update} html={entry.updateHtml} /></div>
              <div className="mt-3 flex items-center gap-2.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full progress-track bg-tint">
                  <div className={`h-full ${meta.barClass}`} style={{ width: `${entry.progress}%` }} />
                </div>
                <span className={`font-mono text-xs font-medium tabular-nums ${meta.textClass}`}>
                  {entry.progress}% · {meta.shortLabel}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
