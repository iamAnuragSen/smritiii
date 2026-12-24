import { Plus } from './FreehandIcons';
import { Description } from './Description';
import { STATUS_META, type JobEntry } from '../types/jobEntry';
import { formatEtaLabel, formatShortDate, isOverdueEta } from '../utils/calendar';
import { buildProjectSummaries } from '../utils/entries';

interface ProjectsViewProps {
  entries: JobEntry[];
  todayIso: string;
  onEditEntry: (entry: JobEntry) => void;
  onOpenNewEntry: () => void;
}

export function ProjectsView({
  entries,
  todayIso,
  onEditEntry,
  onOpenNewEntry,
}: ProjectsViewProps) {
  const summaries = buildProjectSummaries(entries);

  if (summaries.length === 0) {
    return (
      <section className="rounded-xl border border-edge bg-surface px-6 py-16 text-center">
        <h2 className="text-base font-semibold text-label">No projects logged yet</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-secondary">
          Projects appear here automatically once you log tasks with a project name.
        </p>
        <button
          type="button"
          onClick={onOpenNewEntry}
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-action px-4 text-sm font-medium text-action-label"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Log task
        </button>
      </section>
    );
  }

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {summaries.map((group) => (
        <div
          key={group.project}
          className="flex flex-col overflow-hidden rounded-xl border border-edge bg-surface"
        >
          <div className="border-b border-edge px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold tracking-tight text-label">
                  {group.project}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-secondary tabular-nums">
                  <span>
                    {group.completed}/{group.total} done
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Next ETA {group.nextEta ? formatEtaLabel(group.nextEta, todayIso) : '—'}</span>
                  {group.blocked > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-label notice">{group.blocked} blocked</span>
                    </>
                  )}
                </p>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-label tabular-nums">
                {group.avgProgress}%
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full progress-track bg-tint">
              <div
                className={`h-full transition-all duration-200 ${
                  group.blocked > 0
                    ? 'status-blocked'
                    : group.avgProgress === 100
                      ? 'status-done'
                      : 'status-active'
                }`}
                style={{ width: `${group.avgProgress}%` }}
              />
            </div>
          </div>

          <ul className="divide-y divide-divider">
            {group.entries.map((entry) => {
              const meta = STATUS_META[entry.status];
              const overdue = isOverdueEta(entry.eta, entry.status, todayIso);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onEditEntry(entry)}
                    className="flex w-full flex-col gap-1 px-5 py-3.5 text-left transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emphasis"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-medium text-label">{entry.usecase}</span>
                      <span className={`shrink-0 font-mono text-xs font-medium tabular-nums ${meta.textClass}`}>
                        {entry.progress}%
                      </span>
                    </div>
                    <div className="line-clamp-2 text-xs leading-relaxed text-label"><Description text={entry.update} html={entry.updateHtml} /></div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-secondary tabular-nums">
                      <span>Logged {formatShortDate(entry.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={overdue ? 'font-medium text-label notice' : ''}>
                        ETA {formatEtaLabel(entry.eta, todayIso)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={meta.textClass}>{meta.label}</span>
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
