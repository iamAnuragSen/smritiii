import { ChevronLeft, ChevronRight } from 'lucide-react';
import { STATUS_META, type CalendarMode, type JobEntry } from '../types/jobEntry';
import {
  formatMonthYear,
  formatShortDate,
  getMonthGridDays,
  getWeekDays,
  getWeekdayLabels,
} from '../utils/calendar';

interface CalendarGridProps {
  year: number;
  monthIndex: number;
  mode: CalendarMode;
  selectedDate: string;
  todayIso: string;
  entriesByDate: Record<string, JobEntry[]>;
  onSelectDate: (iso: string) => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onJumpToday: () => void;
  onChangeMode: (mode: CalendarMode) => void;
}

const WEEKDAYS = getWeekdayLabels();
const MOBILE_WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function CalendarGrid({
  year,
  monthIndex,
  mode,
  selectedDate,
  todayIso,
  entriesByDate,
  onSelectDate,
  onPrevPeriod,
  onNextPeriod,
  onJumpToday,
  onChangeMode,
}: CalendarGridProps) {
  const cells = mode === 'month' ? getMonthGridDays(year, monthIndex) : getWeekDays(selectedDate);
  const fullMonthLabel = formatMonthYear(year, monthIndex);
  const shortMonthLabel = fullMonthLabel.replace(/^([A-Za-z]{3})[a-z]+\s/, '$1 ');
  const rangeLabel = `${formatShortDate(cells[0].iso)} – ${formatShortDate(cells[6].iso)}`;

  return (
    <section
      aria-label="Task calendar"
      className="overflow-hidden rounded-xl border border-edge bg-surface"
    >
      {/* Calendar Header Controls */}
      <div className="flex items-center justify-between gap-2 border-b border-edge px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2.5">
          <h2 className="whitespace-nowrap text-sm font-semibold tracking-tight text-label sm:text-base tabular-nums">
            {mode === 'month' ? (
              <>
                <span className="sm:hidden">{shortMonthLabel}</span>
                <span className="hidden sm:inline">{fullMonthLabel}</span>
              </>
            ) : (
              rangeLabel
            )}
          </h2>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onPrevPeriod}
              aria-label={mode === 'month' ? 'Previous month' : 'Previous week'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-label transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNextPeriod}
              aria-label={mode === 'month' ? 'Next month' : 'Next week'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-label transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={onJumpToday}
            className="hidden h-7 shrink-0 items-center whitespace-nowrap rounded-lg border border-edge px-2.5 text-xs font-medium text-label transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis sm:inline-flex"
          >
            Today
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onJumpToday}
            className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-edge px-2.5 text-xs font-medium text-label transition-colors hover:bg-tint sm:hidden"
          >
            Today
          </button>
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex items-center rounded-lg bg-tint p-0.5"
          >
            <button
              type="button"
              aria-pressed={mode === 'month'}
              onClick={() => onChangeMode('month')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:px-3 ${
                mode === 'month'
                  ? 'bg-action text-action-label'
                  : 'text-label hover:text-label'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              aria-pressed={mode === 'week'}
              onClick={() => onChangeMode('week')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:px-3 ${
                mode === 'week'
                  ? 'bg-action text-action-label'
                  : 'text-label hover:text-label'
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Weekday Column Headers */}
      <div className="grid grid-cols-7 border-b border-edge bg-tint">
        {WEEKDAYS.map((day, idx) => (
          <div
            key={day}
            className="py-2 text-center text-xs font-medium text-secondary"
          >
            <span className="hidden sm:inline">{day}</span>
            <span className="sm:hidden">{MOBILE_WEEKDAYS[idx]}</span>
          </div>
        ))}
      </div>

      {/* Day Grid */}
      <div className="calendar-days grid grid-cols-7 divide-x divide-y divide-divider">
        {cells.map((cell) => {
          const dayEntries = entriesByDate[cell.iso] || [];
          const count = dayEntries.length;
          const completedCount = dayEntries.filter((e) => e.status === 'completed').length;
          const blockedCount = dayEntries.filter((e) => e.status === 'blocked').length;
          const avgProgress =
            count > 0
              ? Math.round(dayEntries.reduce((sum, e) => sum + e.progress, 0) / count)
              : 0;
          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === todayIso;
          const ariaLabel = `${cell.iso}${isToday ? ', today' : ''}${
            count > 0 ? `, ${count} ${count === 1 ? 'task' : 'tasks'}, ${avgProgress}% average progress` : ', no tasks'
          }`;

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelectDate(cell.iso)}
              aria-label={ariaLabel}
              aria-pressed={isSelected}
              className={`group relative flex min-h-[46px] flex-col items-center justify-between p-1 text-left transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emphasis sm:items-stretch sm:px-2 sm:py-2 ${
                mode === 'week' ? 'sm:min-h-[160px]' : 'sm:min-h-[88px]'
              } ${
                isSelected
                  ? 'bg-tint'
                  : !cell.inCurrentMonth && mode === 'month'
                    ? 'bg-tint text-secondary hover:bg-tint'
                    : cell.isWeekend
                      ? 'bg-tint hover:bg-tint'
                      : 'bg-surface hover:bg-tint'
              }`}
            >
              {/* Top row: Day number + count */}
              <div className="flex w-full items-center justify-center sm:justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-action text-action-label'
                      : isToday
                        ? 'bg-inverse text-action-label'
                        : !cell.inCurrentMonth && mode === 'month'
                          ? 'text-secondary'
                          : 'text-label group-hover:text-label'
                  }`}
                >
                  {cell.day}
                </span>
                {count > 0 && (
                  <span className="hidden font-mono text-[11px] font-medium text-secondary tabular-nums sm:inline">
                    {completedCount}/{count}
                  </span>
                )}
              </div>

              {/* Mobile compact status indicator bar */}
              <div className="mt-0.5 flex h-1.5 items-center justify-center gap-0.5 sm:hidden">
                {dayEntries.slice(0, 3).map((entry) => (
                  <span
                    key={entry.id}
                    aria-hidden="true"
                    className={`h-1 w-2 rounded-sm ${STATUS_META[entry.status].barClass}`}
                  />
                ))}
                {count > 3 && (
                  <span aria-hidden="true" className="text-[9px] leading-none font-semibold text-secondary">
                    +
                  </span>
                )}
              </div>

              {/* Desktop concise preview lines */}
              <div className="mt-1.5 hidden min-w-0 flex-1 flex-col gap-0.5 sm:flex">
                {dayEntries.slice(0, mode === 'week' ? 4 : 2).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex min-w-0 items-center justify-between gap-1 text-[11px] leading-tight"
                  >
                    <span
                      className={`min-w-0 truncate font-medium ${
                        entry.status === 'completed'
                          ? 'text-secondary line-through decoration-edge'
                          : entry.status === 'blocked'
                            ? 'text-label notice'
                            : 'text-label'
                      }`}
                    >
                      {entry.project}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-secondary tabular-nums">
                      {entry.progress}%
                    </span>
                  </div>
                ))}
                {count > (mode === 'week' ? 4 : 2) && (
                  <span className="text-[10px] font-medium text-secondary">
                    +{count - (mode === 'week' ? 4 : 2)} more
                  </span>
                )}
              </div>

              {/* Desktop bottom hairline progress bar */}
              {count > 0 && (
                <div className="mt-1.5 hidden sm:block">
                  <div className="h-1 w-full overflow-hidden rounded-full progress-track bg-tint">
                    <div
                      className={`h-full transition-all duration-200 ${
                        blockedCount > 0
                          ? 'status-blocked'
                          : avgProgress === 100
                            ? 'status-done'
                            : 'status-active'
                      }`}
                      style={{ width: `${avgProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Quiet Calendar Key (unboxed typography, zero pills) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-tint px-4 py-2 text-xs text-secondary sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-sm status-active" />
            In progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-sm status-done" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-sm status-blocked" />
            Blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-sm status-planned" />
            Planned
          </span>
        </div>
        <span className="hidden font-mono text-[11px] tabular-nums sm:inline">
          Done / Total per day
        </span>
      </div>
    </section>
  );
}
