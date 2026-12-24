import { X, History } from './FreehandIcons';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BLOCKER_TYPE_LABELS,
  BLUEPRINT_LIMITS,
  PRIORITY_META,
  PRIORITY_ORDER,
  STATUS_META,
  STATUS_ORDER,
  type BlockerRecord,
  type BlockerType,
  type EntryStatus,
  type FollowUpFrequency,
  type JobEntry,
  type JobEntryDraft,
  type TaskActivity,
  type TaskPriority,
} from '../types/jobEntry';
import { formatDateTimeLabel } from '../utils/calendar';
import {
  alignStatusAndProgress,
  validateEntryDraft,
  type ValidationErrors,
} from '../utils/entries';

const DescriptionEditor = lazy(() => import('./DescriptionEditor'));

export interface BlockerFormPayload {
  title: string;
  blockerType: BlockerType;
  description: string;
  descriptionHtml?: string;
  waitingOn: string;
  organization?: string;
  blockedSince: string;
  expectedResolutionDate?: string;
  nextFollowUpAt?: string;
  followUpFrequency?: FollowUpFrequency;
  escalationDate?: string;
  notes?: string;
}

interface EntryFormModalProps {
  open: boolean;
  initialDate: string;
  editingEntry: JobEntry | null;
  existingProjects: string[];
  saving: boolean;
  existingBlocker?: BlockerRecord | null;
  activities?: TaskActivity[];
  initialDraftOverride?: Partial<JobEntryDraft> | null;
  onClose: () => void;
  onSubmit: (
    draft: JobEntryDraft,
    existingEntry: JobEntry | null,
    blockerPayload?: BlockerFormPayload
  ) => Promise<void>;
}

const PROGRESS_PRESETS = [0, 25, 50, 75, 100];

const EVENT_LABELS: Record<TaskActivity['eventType'], string> = {
  created: 'Created task',
  progress_changed: 'Progress updated',
  status_changed: 'Status changed',
  update_added: 'Update note changed',
  eta_changed: 'ETA updated',
  priority_changed: 'Priority changed',
  carried_forward: 'Carried forward',
  rescheduled: 'Rescheduled',
  blocker_added: 'Blocker recorded',
  followup_recorded: 'Follow-up recorded',
  blocker_resolved: 'Blocker resolved',
  completed: 'Marked completed',
  reopened: 'Reopened task',
};

export function EntryFormModal({
  open,
  initialDate,
  editingEntry,
  existingProjects,
  saving,
  existingBlocker,
  activities = [],
  initialDraftOverride,
  onClose,
  onSubmit,
}: EntryFormModalProps) {
  const [date, setDate] = useState(initialDate);
  const [usecase, setUsecase] = useState('');
  const [project, setProject] = useState('');
  const [updateHtml, setUpdateHtml] = useState<string>();
  const [descriptionHtml, setDescriptionHtml] = useState<string>();
  const [update, setUpdate] = useState('');
  const [eta, setEta] = useState(initialDate);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<EntryStatus>('in_progress');

  // Optional v2.0 productivity fields
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [plannedDate, setPlannedDate] = useState(initialDate);
  const [nextAction, setNextAction] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [remainingMinutes, setRemainingMinutes] = useState('');
  const [businessImpact, setBusinessImpact] = useState('');
  const [excludeFromCarryForward, setExcludeFromCarryForward] = useState(false);
  const [backlog, setBacklog] = useState(false);

  // Blocker details (shown when status === 'blocked')
  const [showBlockerDetails, setShowBlockerDetails] = useState(true);
  const [blkTitle, setBlkTitle] = useState('');
  const [blkType, setBlkType] = useState<BlockerType>('customer_dependency');
  const [blkDescription, setBlkDescription] = useState('');
  const [blkWaitingOn, setBlkWaitingOn] = useState('');
  const [blkOrg, setBlkOrg] = useState('');
  const [blkSince, setBlkSince] = useState(initialDate);
  const [blkExpectedRes, setBlkExpectedRes] = useState('');
  const [blkNextFollowUp, setBlkNextFollowUp] = useState('');
  const [blkFrequency, setBlkFrequency] = useState<FollowUpFrequency>('every_2_days');
  const [blkEscalation, setBlkEscalation] = useState('');
  const [blkNotes, setBlkNotes] = useState('');

  // History timeline toggle
  const [showHistory, setShowHistory] = useState(false);

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setDate(editingEntry.date);
      setUsecase(editingEntry.usecase);
      setProject(editingEntry.project);
      setUpdate(editingEntry.update);
      setUpdateHtml(editingEntry.updateHtml);
      setEta(editingEntry.eta);
      setProgress(editingEntry.progress);
      setStatus(editingEntry.status);
      setPriority(editingEntry.priority || 'medium');
      setPlannedDate(editingEntry.plannedDate || editingEntry.date);
      setNextAction(editingEntry.nextAction || '');
      setEstimatedMinutes(
        typeof editingEntry.estimatedMinutes === 'number' ? String(editingEntry.estimatedMinutes) : ''
      );
      setRemainingMinutes(
        typeof editingEntry.remainingMinutes === 'number' ? String(editingEntry.remainingMinutes) : ''
      );
      setBusinessImpact(editingEntry.businessImpact || '');
      setExcludeFromCarryForward(Boolean(editingEntry.excludeFromCarryForward));
      setBacklog(Boolean(editingEntry.backlog));
      setShowMoreOptions(false);
    } else {
      const ov = initialDraftOverride || {};
      setDate(ov.date || initialDate);
      setUsecase(ov.usecase || '');
      setProject(ov.project || '');
      setUpdateHtml(ov.updateHtml);
      setUpdate(ov.update || '');
      setEta(ov.eta || initialDate);
      setProgress(typeof ov.progress === 'number' ? ov.progress : 25);
      setStatus(ov.status || 'in_progress');
      setPriority(ov.priority || 'medium');
      setPlannedDate(ov.plannedDate || ov.date || initialDate);
      setNextAction(ov.nextAction || '');
      setEstimatedMinutes(typeof ov.estimatedMinutes === 'number' ? String(ov.estimatedMinutes) : '');
      setRemainingMinutes(typeof ov.remainingMinutes === 'number' ? String(ov.remainingMinutes) : '');
      setBusinessImpact(ov.businessImpact || '');
      setExcludeFromCarryForward(Boolean(ov.excludeFromCarryForward));
      setBacklog(Boolean(ov.backlog));
      setShowMoreOptions(Boolean(initialDraftOverride));
    }

    if (existingBlocker) {
      setBlkTitle(existingBlocker.title);
      setBlkType(existingBlocker.blockerType);
      setBlkDescription(existingBlocker.description);
      setDescriptionHtml(existingBlocker.descriptionHtml);
      setBlkWaitingOn(existingBlocker.waitingOn);
      setBlkOrg(existingBlocker.organization || '');
      setBlkSince(existingBlocker.blockedSince);
      setBlkExpectedRes(existingBlocker.expectedResolutionDate || '');
      setBlkNextFollowUp(existingBlocker.nextFollowUpAt ? existingBlocker.nextFollowUpAt.slice(0, 10) : '');
      setBlkFrequency(existingBlocker.followUpFrequency || 'every_2_days');
      setBlkEscalation(existingBlocker.escalationDate || '');
      setBlkNotes(existingBlocker.notes || '');
      setShowBlockerDetails(true);
    } else {
      setBlkTitle('');
      setBlkType('customer_dependency');
      setBlkDescription('');
      setDescriptionHtml(undefined);
      setBlkWaitingOn('');
      setBlkOrg('');
      setBlkSince(initialDate);
      setBlkExpectedRes('');
      setBlkNextFollowUp(initialDate);
      setBlkFrequency('every_2_days');
      setBlkEscalation('');
      setBlkNotes('');
      setShowBlockerDetails(true);
    }

    setShowHistory(false);
    setErrors({});
    setSubmitError('');
    // Polling replaces blocker objects. Only a different record should reset the form.
  }, [open, editingEntry, initialDate, existingBlocker?.id, initialDraftOverride]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sortedHistory = useMemo(() => {
    if (!editingEntry) return [];
    return activities
      .filter((a) => a.taskId === editingEntry.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [activities, editingEntry]);

  if (!open) return null;

  const handleProgressChange = (nextVal: number) => {
    const aligned = alignStatusAndProgress(
      nextVal === 100 ? 'completed' : status === 'completed' ? 'in_progress' : status,
      nextVal
    );
    setProgress(aligned.progress);
    setStatus(aligned.status);
  };

  const handleStatusChange = (nextStatus: EntryStatus) => {
    if (nextStatus === 'completed') {
      setStatus('completed');
      setProgress(100);
    } else {
      setStatus(nextStatus);
      if (progress === 100) setProgress(75);
      if (nextStatus === 'blocked') setShowBlockerDetails(true);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const draft: JobEntryDraft = {
      date: date.trim(),
      usecase: usecase.trim(),
      project: project.trim(),
      update: update.trim(),
      updateHtml,
      eta: eta.trim(),
      progress: Number(progress),
      status,
      priority,
      plannedDate: plannedDate.trim() || date.trim(),
      nextAction: nextAction.trim() || undefined,
      estimatedMinutes: estimatedMinutes.trim() ? Math.max(0, Math.round(Number(estimatedMinutes))) : undefined,
      remainingMinutes: remainingMinutes.trim() ? Math.max(0, Math.round(Number(remainingMinutes))) : undefined,
      businessImpact: businessImpact.trim() || undefined,
      excludeFromCarryForward,
      backlog,
    };

    const nextErrors = validateEntryDraft(draft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const aligned = alignStatusAndProgress(draft.status, draft.progress);
    const finalDraft: JobEntryDraft = {
      ...draft,
      status: aligned.status,
      progress: aligned.progress,
    };

    let blockerPayload: BlockerFormPayload | undefined;
    if (finalDraft.status === 'blocked' && (blkWaitingOn.trim() || blkTitle.trim() || blkDescription.trim() || existingBlocker)) {
      blockerPayload = {
        title: blkTitle.trim() || finalDraft.usecase.slice(0, 120),
        blockerType: blkType,
        descriptionHtml: blkDescription.trim() ? descriptionHtml : updateHtml,
        description: blkDescription.trim() || finalDraft.update,
        waitingOn: blkWaitingOn.trim() || 'External team',
        organization: blkOrg.trim() || undefined,
        blockedSince: blkSince || initialDate,
        expectedResolutionDate: blkExpectedRes || undefined,
        nextFollowUpAt: blkNextFollowUp || undefined,
        followUpFrequency: blkFrequency,
        escalationDate: blkEscalation || undefined,
        notes: blkNotes.trim() || undefined,
      };
    }

    setErrors({});
    setSubmitError('');
    try {
      await onSubmit(finalDraft, editingEntry, blockerPayload);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save entry.');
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
        aria-labelledby="entry-modal-title"
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:max-w-xl md:rounded-xl md:border md:border-edge"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-tint md:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between border-b border-edge px-5 py-4">
          <div>
            <h2 id="entry-modal-title" className="text-base font-semibold tracking-tight text-label">
              {editingEntry ? 'Edit task entry' : 'Log 5-point task'}
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              Keep each point concise for quick daily scanning.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto" noValidate>
          <div className="space-y-4 px-5 py-5">
            {submitError && (
              <div
                role="alert"
                className="rounded-lg border border-edge bg-tint px-3.5 py-2.5 text-xs font-medium text-label notice"
              >
                {submitError}
              </div>
            )}

            {/* Point 1: Usecase */}
            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="entry-usecase" className="text-xs font-semibold text-label">
                  1. Usecase
                </label>
                <span className="font-mono text-[11px] text-secondary tabular-nums">
                  {usecase.length}/{BLUEPRINT_LIMITS.usecaseMaxLength}
                </span>
              </div>
              <input
                id="entry-usecase"
                type="text"
                required
                autoFocus
                maxLength={BLUEPRINT_LIMITS.usecaseMaxLength}
                value={usecase}
                onChange={(e) => {
                  setUsecase(e.target.value);
                  if (errors.usecase) setErrors((prev) => ({ ...prev, usecase: undefined }));
                }}
                placeholder="e.g., Reduce checkout API p95 latency under 250ms"
                className={`mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 text-sm text-label placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-emphasis md:h-10 ${
                  errors.usecase ? 'border-edge' : 'border-edge focus:border-emphasis'
                }`}
              />
              {errors.usecase && <p className="mt-1 text-xs text-label notice">{errors.usecase}</p>}
            </div>

            {/* Point 2: Project + Log Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="entry-project" className="text-xs font-semibold text-label">
                  2. Project name
                </label>
                <input
                  id="entry-project"
                  type="text"
                  list="project-suggestions"
                  required
                  maxLength={BLUEPRINT_LIMITS.projectMaxLength}
                  value={project}
                  onChange={(e) => {
                    setProject(e.target.value);
                    if (errors.project) setErrors((prev) => ({ ...prev, project: undefined }));
                  }}
                  placeholder="e.g., Payments Core"
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 text-sm text-label placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-emphasis md:h-10 ${
                    errors.project ? 'border-edge' : 'border-edge focus:border-emphasis'
                  }`}
                />
                <datalist id="project-suggestions">
                  {existingProjects.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                {errors.project && <p className="mt-1 text-xs text-label notice">{errors.project}</p>}
              </div>

              <div>
                <label htmlFor="entry-date" className="text-xs font-semibold text-label">
                  Calendar date
                </label>
                <input
                  id="entry-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
                  }}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 font-mono text-sm text-label tabular-nums focus:outline-none focus:ring-2 focus:ring-emphasis md:h-10 ${
                    errors.date ? 'border-edge' : 'border-edge focus:border-emphasis'
                  }`}
                />
                {errors.date && <p className="mt-1 text-xs text-label notice">{errors.date}</p>}
              </div>
            </div>

            {/* Point 3: Concise Update */}
            <div>
              <div className="flex items-baseline justify-between">
                <label onClick={() => document.getElementById("entry-update")?.focus()} className="text-xs font-semibold text-label">
                  3. Update
                </label>
                <span className="font-mono text-[11px] text-secondary tabular-nums">
                  {update.length}/{BLUEPRINT_LIMITS.updateMaxLength}
                </span>
              </div>
              <Suspense fallback={<div className="h-32" />}>
                <DescriptionEditor id="entry-update" label="Update" value={update} html={updateHtml}
                  invalid={Boolean(errors.update)} placeholder="What changed? Add details or a short list…"
                  onChange={(text, html) => {
                    setUpdate(text);
                    setUpdateHtml(html);
                    if (errors.update) setErrors(prev => ({ ...prev, update: undefined }));
                  }} />
              </Suspense>
              {errors.update && <p className="mt-1 text-xs text-label notice">{errors.update}</p>}
            </div>

            {/* Point 4: ETA + Status */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="entry-eta" className="text-xs font-semibold text-label">
                  4. ETA
                </label>
                <input
                  id="entry-eta"
                  type="date"
                  required
                  value={eta}
                  onChange={(e) => {
                    setEta(e.target.value);
                    if (errors.eta) setErrors((prev) => ({ ...prev, eta: undefined }));
                  }}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 font-mono text-sm text-label tabular-nums focus:outline-none focus:ring-2 focus:ring-emphasis md:h-10 ${
                    errors.eta ? 'border-edge' : 'border-edge focus:border-emphasis'
                  }`}
                />
                {errors.eta && <p className="mt-1 text-xs text-label notice">{errors.eta}</p>}
              </div>

              <div>
                <label htmlFor="entry-status" className="text-xs font-semibold text-label">
                  Status
                </label>
                <select
                  id="entry-status"
                  value={status}
                  onChange={(e) => handleStatusChange(e.target.value as EntryStatus)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-edge bg-surface px-3 text-sm text-label focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis md:h-10"
                >
                  {STATUS_ORDER.map((key) => (
                    <option key={key} value={key}>
                      {STATUS_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Point 5: Progress */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="entry-progress" className="text-xs font-semibold text-label">
                  5. Progress
                </label>
                <span className="font-mono text-sm font-semibold text-label tabular-nums">
                  {progress}%
                </span>
              </div>
              <input
                id="entry-progress"
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(e) => handleProgressChange(Number(e.target.value))}
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full progress-track bg-tint accent-emphasis"
              />
              <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                {PROGRESS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleProgressChange(preset)}
                    className={`h-8 rounded-md border font-mono text-xs font-medium tabular-nums transition-colors ${
                      progress === preset
                        ? 'border-emphasis bg-action text-action-label'
                        : 'border-edge bg-surface text-label hover:bg-tint hover:text-label'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              {errors.progress && <p className="mt-1 text-xs text-label notice">{errors.progress}</p>}
            </div>

            {/* Expandable Blocker & Follow-up Details */}
            {status === 'blocked' && (
              <div className="overflow-hidden rounded-lg border border-edge bg-tint">
                <button
                  type="button"
                  onClick={() => setShowBlockerDetails((v) => !v)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-label notice"
                >
                  <span>Blocker &amp; Follow-up Details</span>
                  {showBlockerDetails ? (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {showBlockerDetails && (
                  <div className="space-y-3 border-t border-edge bg-surface px-3.5 py-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="blk-title" className="text-[11px] font-medium text-label">
                          Blocker summary
                        </label>
                        <input
                          id="blk-title"
                          type="text"
                          value={blkTitle}
                          onChange={(e) => setBlkTitle(e.target.value)}
                          placeholder="e.g., Pending IdP certificate rotation"
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs focus:border-emphasis focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-type" className="text-[11px] font-medium text-label">
                          Blocker type
                        </label>
                        <select
                          id="blk-type"
                          value={blkType}
                          onChange={(e) => setBlkType(e.target.value as BlockerType)}
                          className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs focus:border-emphasis focus:outline-none"
                        >
                          {Object.entries(BLOCKER_TYPE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="blk-waiting" className="text-[11px] font-medium text-label">
                          Waiting on (person / team)
                        </label>
                        <input
                          id="blk-waiting"
                          type="text"
                          value={blkWaitingOn}
                          onChange={(e) => setBlkWaitingOn(e.target.value)}
                          placeholder="e.g., Security Architecture Team"
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs focus:border-emphasis focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-org" className="text-[11px] font-medium text-label">
                          Organization (optional)
                        </label>
                        <input
                          id="blk-org"
                          type="text"
                          value={blkOrg}
                          onChange={(e) => setBlkOrg(e.target.value)}
                          placeholder="e.g., Acme Corp"
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs focus:border-emphasis focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-since" className="text-[11px] font-medium text-label">
                          Blocked since
                        </label>
                        <input
                          id="blk-since"
                          type="date"
                          value={blkSince}
                          onChange={(e) => setBlkSince(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-followup" className="text-[11px] font-medium text-label">
                          Next follow-up date
                        </label>
                        <input
                          id="blk-followup"
                          type="date"
                          value={blkNextFollowUp}
                          onChange={(e) => setBlkNextFollowUp(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-freq" className="text-[11px] font-medium text-label">
                          Follow-up frequency
                        </label>
                        <select
                          id="blk-freq"
                          value={blkFrequency}
                          onChange={(e) => setBlkFrequency(e.target.value as FollowUpFrequency)}
                          className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
                        >
                          <option value="daily">Daily</option>
                          <option value="every_2_days">Every 2 days</option>
                          <option value="weekly">Weekly</option>
                          <option value="custom">Custom</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="blk-esc" className="text-[11px] font-medium text-label">
                          Escalation date (optional)
                        </label>
                        <input
                          id="blk-esc"
                          type="date"
                          value={blkEscalation}
                          onChange={(e) => setBlkEscalation(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label onClick={() => document.getElementById("blk-desc")?.focus()} className="text-[11px] font-medium text-label">
                        Details / notes
                      </label>
                      <Suspense fallback={<div className="h-32" />}>
                        <DescriptionEditor id="blk-desc" label="Details / notes" value={blkDescription}
                          html={descriptionHtml} placeholder="Context or escalation notes…"
                          onChange={(text, html) => {
                            setBlkDescription(text);
                            setDescriptionHtml(html);
                          }} />
                      </Suspense>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Priority, Schedule & Effort */}
            <div className="overflow-hidden rounded-lg border border-edge">
              <button
                type="button"
                onClick={() => setShowMoreOptions((v) => !v)}
                className="flex w-full items-center justify-between bg-tint px-3.5 py-2.5 text-left text-xs font-semibold text-label hover:bg-tint"
              >
                <span>Priority, Schedule &amp; Effort (optional)</span>
                {showMoreOptions ? (
                  <ChevronDown className="h-4 w-4 text-secondary" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-secondary" aria-hidden="true" />
                )}
              </button>
              {showMoreOptions && (
                <div className="space-y-3 border-t border-edge bg-surface px-3.5 py-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="entry-priority" className="text-[11px] font-medium text-label">
                        Priority
                      </label>
                      <select
                        id="entry-priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as TaskPriority)}
                        className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
                      >
                        {PRIORITY_ORDER.map((k) => (
                          <option key={k} value={k}>
                            {PRIORITY_META[k].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="entry-planned" className="text-[11px] font-medium text-label">
                        Planned working date
                      </label>
                      <input
                        id="entry-planned"
                        type="date"
                        value={plannedDate}
                        onChange={(e) => setPlannedDate(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="entry-est" className="text-[11px] font-medium text-label">
                        Estimated effort (mins)
                      </label>
                      <input
                        id="entry-est"
                        type="number"
                        min={0}
                        max={2880}
                        value={estimatedMinutes}
                        onChange={(e) => setEstimatedMinutes(e.target.value)}
                        placeholder="e.g., 90"
                        className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="entry-rem" className="text-[11px] font-medium text-label">
                        Remaining effort (mins)
                      </label>
                      <input
                        id="entry-rem"
                        type="number"
                        min={0}
                        max={2880}
                        value={remainingMinutes}
                        onChange={(e) => setRemainingMinutes(e.target.value)}
                        placeholder="Optional override"
                        className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="entry-next" className="text-[11px] font-medium text-label">
                      Next action
                    </label>
                    <input
                      id="entry-next"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.nextActionMaxLength}
                      value={nextAction}
                      onChange={(e) => setNextAction(e.target.value)}
                      placeholder="Single concrete next step"
                      className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="entry-impact" className="text-[11px] font-medium text-label">
                      Business impact (optional)
                    </label>
                    <input
                      id="entry-impact"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.businessImpactMaxLength}
                      value={businessImpact}
                      onChange={(e) => setBusinessImpact(e.target.value)}
                      placeholder="Why this matters"
                      className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-label">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={excludeFromCarryForward}
                        onChange={(e) => setExcludeFromCarryForward(e.target.checked)}
                        className="rounded border-edge text-emphasis"
                      />
                      Exclude from carry-forward
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={backlog}
                        onChange={(e) => setBacklog(e.target.checked)}
                        className="rounded border-edge text-emphasis"
                      />
                      Keep in backlog
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Expandable Activity History Timeline (Edit mode only) */}
            {editingEntry && (
              <div className="overflow-hidden rounded-lg border border-edge">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="flex w-full items-center justify-between bg-tint px-3.5 py-2.5 text-left text-xs font-semibold text-label hover:bg-tint"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                    Activity History ({sortedHistory.length})
                  </span>
                  {showHistory ? (
                    <ChevronDown className="h-4 w-4 text-secondary" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-secondary" aria-hidden="true" />
                  )}
                </button>
                {showHistory && (
                  <div className="max-h-48 divide-y divide-divider overflow-y-auto border-t border-edge bg-surface px-3.5">
                    {sortedHistory.length === 0 ? (
                      <p className="py-3 text-xs text-secondary">
                        No activity events recorded yet for this task.
                      </p>
                    ) : (
                      sortedHistory.map((item) => (
                        <div key={item.id} className="py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-label">
                              {EVENT_LABELS[item.eventType] || item.eventType}
                            </span>
                            <span className="font-mono text-[10px] text-secondary tabular-nums">
                              {formatDateTimeLabel(new Date(item.createdAt).toISOString())}
                            </span>
                          </div>
                          {(item.previousValue || item.newValue) && (
                            <p className="mt-0.5 text-label">
                              {item.previousValue ? `${item.previousValue} → ` : ''}
                              {item.newValue || ''}
                            </p>
                          )}
                          {item.note && <p className="mt-0.5 text-secondary">{item.note}</p>}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-edge bg-tint px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-edge bg-surface px-4 text-sm font-medium text-label transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-emphasis"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-action px-5 text-sm font-medium text-action-label transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emphasis"
            >
              {saving ? 'Saving...' : editingEntry ? 'Save changes' : 'Save entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
