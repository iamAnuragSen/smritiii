import { CheckCircle2, X, Copy, MessageSquarePlus, Search, Sparkles } from './FreehandIcons';
import { Description } from './Description';
import { useMemo, useState } from 'react';
import {
  BLOCKER_TYPE_LABELS,
  CHANNEL_LABELS,
  FOLLOWUP_TONE_LABELS,
  type BlockerRecord,
  type FollowUpChannel,
  type FollowUpRecord,
  type FollowUpTone,
  type JobEntry,
  type UserPreferences,
} from '../types/jobEntry';
import { addDaysIso, daysBetweenIso, formatShortDate } from '../utils/calendar';
import { generateFollowUpTemplate, groupFollowUps } from '../utils/v2Logic';
import { draftFollowUpWithAi } from '../lib/aiClient';

interface FollowUpsViewProps {
  todayIso: string;
  entries: JobEntry[];
  blockers: BlockerRecord[];
  followUps: FollowUpRecord[];
  prefs: UserPreferences;
  aiAvailable: boolean;
  onRecordFollowUp: (
    blocker: BlockerRecord,
    record: Omit<FollowUpRecord, 'id' | 'ownerId' | 'createdAt'>
  ) => Promise<void>;
  onSaveDraftMessage: (blocker: BlockerRecord, draftMessage: string) => Promise<void>;
  onResolveBlocker: (
    blocker: BlockerRecord,
    resolutionNote: string,
    moveTaskToInProgress: boolean
  ) => Promise<void>;
  onOpenTask: (taskId: string) => void;
}

export function FollowUpsView({
  todayIso,
  entries,
  blockers,
  followUps,
  prefs,
  aiAvailable,
  onRecordFollowUp,
  onSaveDraftMessage,
  onResolveBlocker,
  onOpenTask,
}: FollowUpsViewProps) {
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [showResolved, setShowResolved] = useState(false);

  // Dialog states
  const [recordingFor, setRecordingFor] = useState<BlockerRecord | null>(null);
  const [recContact, setRecContact] = useState('');
  const [recChannel, setRecChannel] = useState<FollowUpChannel>('email');
  const [recNotes, setRecNotes] = useState('');
  const [recResponse, setRecResponse] = useState('');
  const [recStatus, setRecStatus] = useState<'recorded' | 'waiting_response'>('waiting_response');
  const [recNextDate, setRecNextDate] = useState('');

  const [draftingFor, setDraftingFor] = useState<BlockerRecord | null>(null);
  const [draftTone, setDraftTone] = useState<FollowUpTone>('professional');
  const [draftText, setDraftText] = useState('');
  const [draftSource, setDraftSource] = useState<'ai' | 'template'>('template');
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  const [resolvingFor, setResolvingFor] = useState<BlockerRecord | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [moveToActive, setMoveToActive] = useState(true);

  const taskMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const projects = useMemo(() => {
    const set = new Set<string>();
    for (const b of blockers) {
      const task = taskMap.get(b.taskId);
      if (task?.project) set.add(task.project);
    }
    return Array.from(set).sort();
  }, [blockers, taskMap]);

  const filteredBlockers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blockers.filter((b) => {
      const task = taskMap.get(b.taskId);
      if (projectFilter !== 'all' && task?.project !== projectFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.waitingOn.toLowerCase().includes(q) ||
        (task?.usecase.toLowerCase().includes(q) ?? false) ||
        (task?.project.toLowerCase().includes(q) ?? false)
      );
    });
  }, [blockers, taskMap, search, projectFilter]);

  const groups = useMemo(() => groupFollowUps(filteredBlockers, todayIso), [filteredBlockers, todayIso]);

  const openRecordDialog = (b: BlockerRecord) => {
    setRecordingFor(b);
    setRecContact(b.waitingOn);
    setRecChannel('email');
    setRecNotes('');
    setRecResponse('');
    setRecStatus('waiting_response');
    setRecNextDate(addDaysIso(todayIso, 2));
  };

  const submitRecordFollowUp = async () => {
    if (!recordingFor || !recNotes.trim()) return;
    await onRecordFollowUp(recordingFor, {
      blockerId: recordingFor.id,
      taskId: recordingFor.taskId,
      contact: recContact.trim() || recordingFor.waitingOn,
      channel: recChannel,
      recordedAt: new Date().toISOString(),
      notes: recNotes.trim(),
      response: recResponse.trim() || undefined,
      status: recStatus,
      nextFollowUpAt: recNextDate || undefined,
    });
    setRecordingFor(null);
  };

  const openDraftDialog = (b: BlockerRecord) => {
    const task = taskMap.get(b.taskId);
    setDraftingFor(b);
    setDraftTone('professional');
    setDraftError('');
    setCopiedId(false);
    if (b.draftMessage) {
      setDraftText(b.draftMessage);
      setDraftSource('template');
    } else {
      const lastLog = followUps
        .filter((f) => f.blockerId === b.id)
        .sort((a, c) => c.createdAt - a.createdAt)[0];
      setDraftText(
        generateFollowUpTemplate({
          tone: 'professional',
          taskTitle: task?.usecase || b.title,
          project: task?.project || 'Project',
          blockerReason: b.title,
          waitingOn: b.waitingOn,
          eta: task?.eta,
          lastNote: lastLog?.notes,
        })
      );
      setDraftSource('template');
    }
  };

  const applyTemplateDraft = (tone: FollowUpTone) => {
    if (!draftingFor) return;
    const task = taskMap.get(draftingFor.taskId);
    const lastLog = followUps
      .filter((f) => f.blockerId === draftingFor.id)
      .sort((a, c) => c.createdAt - a.createdAt)[0];
    setDraftText(
      generateFollowUpTemplate({
        tone,
        taskTitle: task?.usecase || draftingFor.title,
        project: task?.project || 'Project',
        blockerReason: draftingFor.title,
        waitingOn: draftingFor.waitingOn,
        eta: task?.eta,
        lastNote: lastLog?.notes,
      })
    );
    setDraftSource('template');
    setDraftError('');
  };

  const handleGenerateAiDraft = async () => {
    if (!draftingFor) return;
    if (!prefs.aiEnabled) {
      setDraftError('AI is disabled in Preferences. Using deterministic template.');
      applyTemplateDraft(draftTone);
      return;
    }
    const task = taskMap.get(draftingFor.taskId);
    const lastLog = followUps
      .filter((f) => f.blockerId === draftingFor.id)
      .sort((a, c) => c.createdAt - a.createdAt)[0];
    setDraftLoading(true);
    setDraftError('');
    const res = await draftFollowUpWithAi({
      tone: draftTone,
      taskTitle: task?.usecase || draftingFor.title,
      project: task?.project || 'Project',
      blockerTitle: draftingFor.title,
      blockerDescription: draftingFor.description,
      waitingOn: draftingFor.waitingOn,
      organization: draftingFor.organization,
      blockedSince: draftingFor.blockedSince,
      eta: task?.eta || todayIso,
      lastFollowUpNote: lastLog?.notes,
    });
    setDraftLoading(false);
    if (!res.ok || !res.data?.message) {
      setDraftError(`${res.error || 'AI unavailable.'} You can keep editing the template below.`);
      return;
    }
    const combined = res.data.subject
      ? `Subject: ${res.data.subject}\n\n${res.data.message}`
      : res.data.message;
    setDraftText(combined);
    setDraftSource('ai');
  };

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const openResolveDialog = (b: BlockerRecord) => {
    setResolvingFor(b);
    setResolutionNote('');
    setMoveToActive(true);
  };

  const confirmResolve = async () => {
    if (!resolvingFor) return;
    await onResolveBlocker(
      resolvingFor,
      resolutionNote.trim() || 'Blocker resolved.',
      moveToActive
    );
    setResolvingFor(null);
  };

  const renderBlockerCard = (b: BlockerRecord) => {
    const task = taskMap.get(b.taskId);
    const history = followUps
      .filter((f) => f.blockerId === b.id)
      .sort((a, c) => c.createdAt - a.createdAt);
    const blockedDays = daysBetweenIso(b.blockedSince, todayIso);
    const isResolved = b.status === 'resolved';

    return (
      <div key={b.id} className="space-y-2.5 px-4 py-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-label">{b.title}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary">
              {task && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    className="font-medium text-emphasis hover:underline"
                  >
                    {task.usecase}
                  </button>
                  <span className="whitespace-nowrap">· {task.project}</span>
                </>
              )}
              <span className="whitespace-nowrap">· Waiting on {b.waitingOn}</span>
              <span className="whitespace-nowrap">· {BLOCKER_TYPE_LABELS[b.blockerType]}</span>
              <span className="whitespace-nowrap font-mono tabular-nums">
                · {isResolved ? 'Resolved' : `Blocked ${blockedDays}d`}
              </span>
              {b.nextFollowUpAt && !isResolved && (
                <span
                  className={`whitespace-nowrap font-mono tabular-nums ${
                    b.nextFollowUpAt.slice(0, 10) < todayIso
                      ? 'font-medium text-label notice'
                      : b.nextFollowUpAt.slice(0, 10) === todayIso
                        ? 'font-medium text-label notice'
                        : 'text-label'
                  }`}
                >
                  · Next follow-up {formatShortDate(b.nextFollowUpAt.slice(0, 10))}
                </span>
              )}
            </p>
            {b.description && <div className="mt-1.5 text-xs text-label"><Description text={b.description} html={b.descriptionHtml} /></div>}
            {isResolved && b.resolutionNote && (
              <p className="mt-1 text-xs font-medium text-emphasis">
                Resolution: {b.resolutionNote}
              </p>
            )}
          </div>

          {!isResolved && (
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openRecordDialog(b)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                Record follow-up
              </button>
              <button
                type="button"
                onClick={() => openDraftDialog(b)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint"
              >
                <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                Draft
              </button>
              <button
                type="button"
                onClick={() => openResolveDialog(b)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-tint px-2.5 text-xs font-medium text-emphasis hover:bg-tint"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Resolve
              </button>
            </div>
          )}
        </div>

        {history.length > 0 && (
          <div className="rounded-lg bg-tint px-3 py-2 text-xs text-label">
            <p className="font-medium text-label">
              Latest follow-up ({CHANNEL_LABELS[history[0].channel]} ·{' '}
              {formatShortDate(history[0].recordedAt.slice(0, 10))})
            </p>
            <p className="mt-0.5">{history[0].notes}</p>
            {history[0].response && (
              <p className="mt-0.5 text-secondary">Response: {history[0].response}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderGroup = (title: string, items: BlockerRecord[], accent?: string) => {
    if (items.length === 0) return null;
    return (
      <section className="overflow-hidden rounded-xl border border-edge bg-surface">
        <div className="flex items-center justify-between border-b border-edge px-4 py-2.5">
          <h2 className={`text-xs font-semibold tracking-wide uppercase ${accent || 'text-label'}`}>
            {title}
          </h2>
          <span className="font-mono text-xs text-secondary tabular-nums">{items.length}</span>
        </div>
        <div className="divide-y divide-divider">{items.map(renderBlockerCard)}</div>
      </section>
    );
  };

  const summary = [
    { label: 'Due Today', value: groups.dueToday.length, cls: groups.dueToday.length > 0 ? 'text-label notice' : undefined },
    { label: 'Overdue', value: groups.overdue.length, cls: groups.overdue.length > 0 ? 'text-label notice' : undefined },
    { label: 'Waiting Response', value: groups.waitingResponse.length },
    { label: 'Upcoming', value: groups.upcoming.length },
    { label: 'Resolved', value: groups.resolved.length, cls: 'text-emphasis' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-label">Follow-ups &amp; Blockers</h1>
        <p className="mt-0.5 text-sm text-label">
          Track external dependencies, record check-ins, draft messages, and resolve blockers without auto-completing tasks.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {summary.map((s) => (
          <div key={s.label} className="rounded-xl border border-edge bg-surface p-3.5">
            <p className="text-[11px] font-medium text-secondary">{s.label}</p>
            <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${s.cls || 'text-label'}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-secondary" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search blockers, people, or projects..."
            className="h-9 w-full rounded-lg border border-edge bg-surface pr-3 pl-9 text-xs"
          />
        </div>
        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label"
        >
          <option value="all">All projects</option>
          {projects.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="rounded border-edge text-emphasis"
          />
          Show resolved
        </label>
      </div>

      {filteredBlockers.length === 0 ? (
        <div className="rounded-xl border border-edge bg-surface px-6 py-10 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-emphasis" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-label">No blockers tracked</p>
          <p className="mt-1 text-xs text-secondary">
            Mark any task as Blocked and add waiting-on details to track follow-ups here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {renderGroup('Overdue Follow-ups', groups.overdue, 'text-label notice')}
          {renderGroup('Due Today', groups.dueToday, 'text-label notice')}
          {renderGroup('Waiting for Response', groups.waitingResponse)}
          {renderGroup('Upcoming Follow-ups', groups.upcoming, 'text-emphasis')}
          {renderGroup('Unscheduled Blockers', groups.unscheduled)}
          {showResolved && renderGroup('Resolved', groups.resolved, 'text-emphasis')}
        </div>
      )}

      {/* Record Follow-up Dialog */}
      {recordingFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-edge bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-edge px-5 py-3.5">
              <h2 className="text-sm font-semibold text-label">Record follow-up</h2>
              <button type="button" onClick={() => setRecordingFor(null)} className="text-secondary hover:text-label">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-label">Contact</label>
                  <input
                    type="text"
                    value={recContact}
                    onChange={(e) => setRecContact(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-label">Channel</label>
                  <select
                    value={recChannel}
                    onChange={(e) => setRecChannel(e.target.value as FollowUpChannel)}
                    className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
                  >
                    {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-medium text-label">Notes</label>
                <textarea
                  rows={3}
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="Summary of the follow-up..."
                  className="mt-1 w-full rounded-lg border border-edge px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-label">Response received (optional)</label>
                <input
                  type="text"
                  value={recResponse}
                  onChange={(e) => setRecResponse(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-label">Status</label>
                  <select
                    value={recStatus}
                    onChange={(e) => setRecStatus(e.target.value as 'recorded' | 'waiting_response')}
                    className="mt-1 h-9 w-full rounded-lg border border-edge bg-surface px-2.5 text-xs"
                  >
                    <option value="waiting_response">Waiting response</option>
                    <option value="recorded">Recorded</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-label">Next follow-up</label>
                  <input
                    type="date"
                    value={recNextDate}
                    onChange={(e) => setRecNextDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-edge px-2.5 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-edge bg-tint px-5 py-3">
              <button
                type="button"
                onClick={() => setRecordingFor(null)}
                className="h-9 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!recNotes.trim()}
                onClick={submitRecordFollowUp}
                className="h-9 rounded-lg bg-action px-4 text-xs font-medium text-action-label disabled:opacity-50"
              >
                Save follow-up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Draft Follow-up Dialog */}
      {draftingFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]">
          <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-xl border border-edge bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-edge px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-label">Draft follow-up message</h2>
                <p className="text-[11px] text-secondary">
                  Drafts are never sent automatically. Source: {draftSource === 'ai' ? 'AI generated' : 'Standard template'}.
                </p>
              </div>
              <button type="button" onClick={() => setDraftingFor(null)} className="text-secondary hover:text-label">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draftTone}
                  onChange={(e) => {
                    const nextTone = e.target.value as FollowUpTone;
                    setDraftTone(nextTone);
                    applyTemplateDraft(nextTone);
                  }}
                  className="h-9 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium"
                >
                  {Object.entries(FOLLOWUP_TONE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={draftLoading}
                  onClick={handleGenerateAiDraft}
                  title={aiAvailable ? 'Draft using AI' : 'AI requires server configuration'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                  {draftLoading ? 'Drafting...' : 'Generate with AI'}
                </button>
              </div>

              {draftError && (
                <p className="rounded-lg border border-edge bg-tint px-3 py-2 text-xs text-label notice">
                  {draftError}
                </p>
              )}

              <textarea
                rows={8}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="w-full rounded-lg border border-edge px-3 py-2.5 text-xs leading-relaxed text-label focus:border-emphasis focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-tint px-5 py-3">
              <button
                type="button"
                onClick={async () => {
                  await onSaveDraftMessage(draftingFor, draftText);
                  setDraftingFor(null);
                }}
                className="h-9 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
              >
                Save draft
              </button>
              <button
                type="button"
                onClick={handleCopyDraft}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-action px-4 text-xs font-medium text-action-label"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copiedId ? 'Copied' : 'Copy message'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Blocker Dialog */}
      {resolvingFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-edge bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-edge px-5 py-3.5">
              <h2 className="text-sm font-semibold text-label">Mark blocker resolved</h2>
              <button type="button" onClick={() => setResolvingFor(null)} className="text-secondary hover:text-label">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs text-label">
                Resolving this blocker stops reminders and preserves full follow-up history. It never auto-completes the underlying task.
              </p>
              <div>
                <label className="text-[11px] font-medium text-label">Resolution note</label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="How was this unblocked?"
                  className="mt-1 w-full rounded-lg border border-edge px-2.5 py-2 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-label">
                <input
                  type="checkbox"
                  checked={moveToActive}
                  onChange={(e) => setMoveToActive(e.target.checked)}
                  className="rounded border-edge text-emphasis"
                />
                Move linked task status back to In Progress
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-edge bg-tint px-5 py-3">
              <button
                type="button"
                onClick={() => setResolvingFor(null)}
                className="h-9 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmResolve}
                className="h-9 rounded-lg bg-action px-4 text-xs font-medium text-action-label"
              >
                Mark resolved
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
