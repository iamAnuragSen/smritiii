import { Check, Copy, Sparkles } from './FreehandIcons';
import { useMemo, useState } from 'react';
import type {
  AiRefineMode,
  BlockerRecord,
  DailyReview,
  JobEntry,
  ReportFormatType,
  UserPreferences,
} from '../types/jobEntry';
import {
  formatFullDayHeading,
  formatReadableDate,
  getNextWorkingDay,
  getWeekDays,
  isDateInMonth,
  parseIsoDate,
} from '../utils/calendar';
import { formatConciseBrief } from '../utils/entries';
import { generateFormattedReport } from '../utils/v2Logic';
import { refineReportWithAi } from '../lib/aiClient';

interface StandupViewProps {
  entries: JobEntry[];
  selectedDate: string;
  todayIso: string;
  blockers?: BlockerRecord[];
  dailyReviews?: DailyReview[];
  prefs?: UserPreferences;
  aiAvailable?: boolean;
  onCopied: (label: string) => void;
}

type RangeMode = 'day' | 'week' | 'month';
type BriefFormat = 'plain' | 'markdown';

const FORMAT_LABELS: Record<ReportFormatType, string> = {
  standup_5pt: '5-point Brief',
  detailed_eod: 'Detailed EOD',
  short_manager: 'Manager Update',
  teams: 'Teams Message',
  email: 'Email Update',
};

export function StandupView({
  entries,
  selectedDate,
  todayIso,
  blockers = [],
  dailyReviews = [],
  prefs,
  aiAvailable = false,
  onCopied,
}: StandupViewProps) {
  const [range, setRange] = useState<RangeMode>('day');
  const [format, setFormat] = useState<BriefFormat>('plain');
  const [reportType, setReportType] = useState<ReportFormatType>('standup_5pt');
  const [refinedOverride, setRefinedOverride] = useState<string | null>(null);
  const [refineMode, setRefineMode] = useState<AiRefineMode>('professional');
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState('');
  const [justCopied, setJustCopied] = useState(false);

  const anchorDate = parseIsoDate(selectedDate);
  const weekSet = useMemo(() => new Set(getWeekDays(selectedDate).map((d) => d.iso)), [selectedDate]);

  const scopedEntries = useMemo(
    () =>
      entries.filter((entry) => {
        if (range === 'day') return entry.date === selectedDate || entry.plannedDate === selectedDate;
        if (range === 'week') return weekSet.has(entry.date);
        return isDateInMonth(entry.date, anchorDate.getFullYear(), anchorDate.getMonth());
      }),
    [entries, range, selectedDate, weekSet, anchorDate]
  );

  const heading =
    range === 'day'
      ? `Daily Job Brief — ${formatReadableDate(selectedDate, todayIso)}`
      : range === 'week'
        ? `Weekly Job Brief (${Array.from(weekSet)[0]} to ${Array.from(weekSet)[6]})`
        : `Monthly Job Brief — ${anchorDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}`;

  const baseOutput = useMemo(() => {
    if (reportType === 'standup_5pt') {
      return formatConciseBrief(scopedEntries, heading, format);
    }
    const nextWork = prefs
      ? getNextWorkingDay(selectedDate, prefs.workingDays, prefs.excludedDates)
      : selectedDate;
    return generateFormattedReport({
      format: reportType,
      reviewDate: selectedDate,
      nextWorkingDate: nextWork,
      completed: scopedEntries.filter((e) => e.status === 'completed'),
      inProgress: scopedEntries.filter((e) => e.status === 'in_progress'),
      blocked: scopedEntries.filter((e) => e.status === 'blocked'),
      followUps: blockers.filter((b) => b.status !== 'resolved'),
      tomorrowPlan: scopedEntries.filter((e) => e.status !== 'completed').slice(0, 3),
      markdown: format === 'markdown',
    });
  }, [reportType, scopedEntries, heading, format, blockers, prefs, selectedDate]);

  const output = refinedOverride ?? baseOutput;

  const handleRefine = async () => {
    if (prefs && !prefs.aiEnabled) {
      setRefineError('AI assistance is disabled in Preferences.');
      return;
    }
    if (!aiAvailable) {
      setRefineError('Server AI is currently unavailable.');
      return;
    }
    setRefining(true);
    setRefineError('');
    const res = await refineReportWithAi({
      draft: output,
      mode: refineMode,
      format: reportType,
    });
    setRefining(false);
    if (!res.ok || !res.data?.refinedText) {
      setRefineError(res.error || 'Could not refine report.');
      return;
    }
    setRefinedOverride(res.data.refinedText);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      setJustCopied(true);
      onCopied('Report copied to clipboard');
      window.setTimeout(() => setJustCopied(false), 2000);
    } catch {
      onCopied('Select the text below to copy manually');
    }
  };

  const sortedHistory = useMemo(
    () => [...dailyReviews].sort((a, b) => b.reviewDate.localeCompare(a.reviewDate)).slice(0, 6),
    [dailyReviews]
  );

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-edge bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-label">
              5-point standup &amp; EOD reports
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              Ready-to-paste concise summary for Slack, Teams, or email updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Report format"
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value as ReportFormatType);
                setRefinedOverride(null);
                setRefineError('');
              }}
              className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label"
            >
              {Object.entries(FORMAT_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <div role="group" aria-label="Brief range" className="inline-flex rounded-lg bg-tint p-0.5">
              {(['day', 'week', 'month'] as RangeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={range === mode}
                  onClick={() => {
                    setRange(mode);
                    setRefinedOverride(null);
                  }}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    range === mode
                      ? 'bg-action text-action-label'
                      : 'text-label hover:text-label'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div role="group" aria-label="Brief format" className="inline-flex rounded-lg bg-tint p-0.5">
              <button
                type="button"
                aria-pressed={format === 'plain'}
                onClick={() => {
                  setFormat('plain');
                  setRefinedOverride(null);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  format === 'plain'
                    ? 'bg-action text-action-label'
                    : 'text-label hover:text-label'
                }`}
              >
                Plain text
              </button>
              <button
                type="button"
                aria-pressed={format === 'markdown'}
                onClick={() => {
                  setFormat('markdown');
                  setRefinedOverride(null);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  format === 'markdown'
                    ? 'bg-action text-action-label'
                    : 'text-label hover:text-label'
                }`}
              >
                Markdown
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-action px-3.5 text-xs font-medium text-action-label transition-colors"
            >
              {justCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy brief
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-3 bg-tint p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="AI refinement mode"
                value={refineMode}
                onChange={(e) => setRefineMode(e.target.value as AiRefineMode)}
                className="h-8 rounded-lg border border-edge bg-surface px-2 text-xs"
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                {refining ? 'Refining...' : 'Refine with AI'}
              </button>
              {refinedOverride && (
                <button
                  type="button"
                  onClick={() => setRefinedOverride(null)}
                  className="text-xs font-medium text-secondary hover:text-label"
                >
                  Revert to original
                </button>
              )}
            </div>
            <p className="text-xs text-secondary tabular-nums">
              {scopedEntries.length} {scopedEntries.length === 1 ? 'task' : 'tasks'}
            </p>
          </div>

          {refineError && (
            <p className="rounded-lg border border-edge bg-tint px-3 py-2 text-xs text-label notice">
              {refineError}
            </p>
          )}

          <pre className="max-h-[520px] overflow-auto rounded-lg border border-edge bg-surface p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-label">
            {output}
          </pre>
        </div>
      </section>

      {sortedHistory.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-edge bg-surface">
          <div className="border-b border-edge px-5 py-3">
            <h3 className="text-sm font-semibold text-label">Saved EOD reports</h3>
          </div>
          <div className="divide-y divide-divider">
            {sortedHistory.map((rev) => (
              <div key={rev.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                <div>
                  <p className="font-medium text-label">{formatFullDayHeading(rev.reviewDate)}</p>
                  <p className="text-secondary">
                    {FORMAT_LABELS[rev.reportFormat] || rev.reportFormat} · {rev.reviewStatus}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRefinedOverride(rev.reportContent);
                    setReportType(rev.reportFormat);
                  }}
                  className="font-medium text-emphasis hover:underline"
                >
                  Load preview
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
