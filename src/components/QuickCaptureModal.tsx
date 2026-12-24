import { MicOff, X, Mic, Sparkles } from './FreehandIcons';
import { useEffect, useRef, useState } from 'react';
import {
  PRIORITY_ORDER,
  STATUS_META,
  STATUS_ORDER,
  type EntryStatus,
  type ExtractedTaskPreview,
  type JobEntry,
  type JobEntryDraft,
  type TaskPriority,
  type UserPreferences,
} from '../types/jobEntry';
import {
  findSimilarTaskTitle,
  matchProjectName,
  parseQuickCaptureLocal,
} from '../utils/v2Logic';
import { extractTasksWithAi } from '../lib/aiClient';

interface QuickCaptureModalProps {
  open: boolean;
  todayIso: string;
  existingProjects: string[];
  existingEntries: JobEntry[];
  prefs: UserPreferences;
  aiAvailable: boolean;
  onClose: () => void;
  onSaveTasks: (items: ExtractedTaskPreview[]) => Promise<void>;
  onEditInFullForm: (draft: Partial<JobEntryDraft>) => void;
}

const EXAMPLE_PROMPTS = [
  'Finish SSO migration deck under Identity Platform ETA tomorrow 50% 2h high priority',
  'Waiting on security team approval for production firewall change blocked',
  'Review Q1 API metrics under Core Platform\nPrepare incident retrospective for Payments Core',
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function QuickCaptureModal({
  open,
  todayIso,
  existingProjects,
  existingEntries,
  prefs,
  aiAvailable,
  onClose,
  onSaveTasks,
  onEditInFullForm,
}: QuickCaptureModalProps) {
  const [input, setInput] = useState('');
  const [previews, setPreviews] = useState<ExtractedTaskPreview[]>([]);
  const [sourceLabel, setSourceLabel] = useState<'ai' | 'local' | ''>('');
  const [errorMsg, setErrorMsg] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (!open) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    setErrorMsg('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const speechSupported = Boolean(getSpeechRecognition());

  const toggleVoice = () => {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setErrorMsg('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) parts.push(item);
        }
        const transcript = parts.join(' ').trim();
        if (transcript) {
          setInput((prev) => (prev.trim() ? `${prev.trim()}\n${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setErrorMsg('Microphone capture failed or was denied.');
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
      setErrorMsg('');
    } catch {
      setListening(false);
      setErrorMsg('Could not start voice capture.');
    }
  };

  const runLocalFallback = (notice?: string) => {
    const parsed = parseQuickCaptureLocal(
      input,
      todayIso,
      existingProjects,
      existingEntries,
      prefs
    );
    setPreviews(parsed);
    setSourceLabel('local');
    setErrorMsg(notice || '');
  };

  const handleExtract = async () => {
    if (!input.trim()) return;
    setErrorMsg('');

    if (!prefs.aiEnabled || !aiAvailable) {
      runLocalFallback(
        !prefs.aiEnabled
          ? 'AI is disabled in Preferences. Parsed locally using rule-based extraction.'
          : 'Server AI is unavailable right now. Parsed locally so you can review and save.'
      );
      return;
    }

    setExtracting(true);
    const res = await extractTasksWithAi({
      input: input.trim(),
      todayIso,
      existingProjects,
      workingDays: prefs.workingDays,
    });
    setExtracting(false);

    if (!res.ok || !res.data?.tasks || res.data.tasks.length === 0) {
      runLocalFallback(
        `${res.error || 'AI extraction failed.'} Showing local rule-based preview instead.`
      );
      return;
    }

    const mapped: ExtractedTaskPreview[] = res.data.tasks.map((t, idx) => {
      const pMatch = matchProjectName(t.projectName || '', existingProjects);
      return {
        tempId: `ai_${Date.now()}_${idx}`,
        selected: true,
        title: (t.title || 'Untitled task').slice(0, 140),
        projectName: pMatch.matched || t.projectName || '',
        matchedProjectCandidates: pMatch.candidates,
        isNewProject: pMatch.isNew || !pMatch.matched,
        update: (t.update || 'Captured via Quick Capture').slice(0, 240),
        plannedDate: t.plannedDate || todayIso,
        eta: t.eta || todayIso,
        priority: PRIORITY_ORDER.includes(t.priority) ? t.priority : 'medium',
        status: STATUS_ORDER.includes(t.status) ? t.status : 'planned',
        progress:
          t.status === 'completed'
            ? 100
            : Math.max(0, Math.min(99, Math.round(Number(t.progress) || 0))),
        estimatedMinutes:
          typeof t.estimatedMinutes === 'number' && t.estimatedMinutes > 0
            ? Math.round(t.estimatedMinutes)
            : undefined,
        nextAction: t.nextAction,
        waitingOn: t.waitingOn,
        followUpAt: t.followUpAt,
        needsClarification: Boolean(t.needsClarification) || !pMatch.matched || pMatch.candidates.length > 1,
        clarificationQuestions: t.clarificationQuestions || [],
        duplicateWarning: findSimilarTaskTitle(t.title || '', existingEntries),
      };
    });

    setPreviews(mapped);
    setSourceLabel('ai');
  };

  const updatePreview = (tempId: string, patch: Partial<ExtractedTaskPreview>) => {
    setPreviews((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item))
    );
  };

  const handleSave = async (keepOpen: boolean) => {
    const selected = previews.filter((p) => p.selected && p.title.trim() && p.projectName.trim());
    if (selected.length === 0) {
      setErrorMsg('Select at least one task and confirm its title and project name.');
      return;
    }
    setSaving(true);
    try {
      await onSaveTasks(selected);
      setPreviews([]);
      setInput('');
      setSourceLabel('');
      setErrorMsg('');
      if (!keepOpen) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save tasks.');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = previews.filter((p) => p.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-[2px] md:items-start md:pt-16 md:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-title"
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:max-w-2xl md:rounded-xl md:border md:border-edge"
      >
        <div className="flex items-center justify-between border-b border-edge px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emphasis" aria-hidden="true" />
            <div>
              <h2 id="qc-title" className="text-sm font-semibold text-label">
                Quick Capture
              </h2>
              <p className="text-[11px] text-secondary">
                Type one or multiple tasks in plain language. Review before saving.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Capture"
            className="rounded-lg p-1.5 text-secondary hover:bg-tint hover:text-label"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <textarea
              autoFocus
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g., Update migration runbook under Core Platform ETA Friday 40% 90m"
              className="w-full resize-none rounded-lg border border-edge px-3 py-2.5 text-sm text-label placeholder:text-secondary focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleVoice}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
                      listening
                        ? 'border-edge bg-tint text-label notice'
                        : 'border-edge bg-surface text-label hover:bg-tint'
                    }`}
                  >
                    {listening ? <MicOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
                    {listening ? 'Stop recording' : 'Voice'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => runLocalFallback('')}
                  disabled={!input.trim()}
                  className="h-8 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint disabled:opacity-50"
                >
                  Parse locally
                </button>
              </div>
              <button
                type="button"
                disabled={!input.trim() || extracting}
                onClick={handleExtract}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-action px-3.5 text-xs font-medium text-action-label disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {extracting ? 'Extracting...' : 'Extract tasks'}
              </button>
            </div>
          </div>

          {previews.length === 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-secondary">Examples</p>
              <div className="flex flex-col gap-1.5">
                {EXAMPLE_PROMPTS.map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setInput(ex)}
                    className="rounded-lg border border-edge bg-tint px-3 py-2 text-left text-xs text-label hover:bg-tint"
                  >
                    {ex.replace(/\n/g, ' · ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-edge bg-tint px-3.5 py-2 text-xs text-label notice">
              {errorMsg}
            </div>
          )}

          {previews.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-label">
                  Preview ({selectedCount}/{previews.length} selected)
                </span>
                <span className="text-secondary">
                  Source: {sourceLabel === 'ai' ? 'AI extraction' : 'Rule-based local parser'}
                </span>
              </div>

              {previews.map((item) => (
                <div
                  key={item.tempId}
                  className={`space-y-2.5 rounded-xl border p-3.5 ${
                    item.selected ? 'border-edge bg-surface' : 'border-edge bg-tint opacity-70'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) => updatePreview(item.tempId, { selected: e.target.checked })}
                      className="mt-1 rounded border-edge text-emphasis"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updatePreview(item.tempId, { title: e.target.value })}
                        placeholder="Task title / usecase"
                        className="h-8 w-full rounded-md border border-edge px-2.5 text-xs font-medium text-label"
                      />

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          list="qc-projects"
                          value={item.projectName}
                          onChange={(e) =>
                            updatePreview(item.tempId, {
                              projectName: e.target.value,
                              isNewProject: !existingProjects.some(
                                (p) => p.toLowerCase() === e.target.value.trim().toLowerCase()
                              ),
                            })
                          }
                          placeholder="Project (required)"
                          className={`h-8 rounded-md border px-2 text-xs ${
                            !item.projectName.trim() ? 'border-edge' : 'border-edge'
                          }`}
                        />
                        <input
                          type="date"
                          value={item.eta}
                          onChange={(e) => updatePreview(item.tempId, { eta: e.target.value })}
                          className="h-8 rounded-md border border-edge px-2 font-mono text-xs tabular-nums"
                        />
                        <div className="flex gap-1.5">
                          <select
                            value={item.priority}
                            onChange={(e) =>
                              updatePreview(item.tempId, { priority: e.target.value as TaskPriority })
                            }
                            className="h-8 flex-1 rounded-md border border-edge bg-surface px-1.5 text-[11px]"
                          >
                            {PRIORITY_ORDER.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                          <select
                            value={item.status}
                            onChange={(e) => {
                              const nextS = e.target.value as EntryStatus;
                              updatePreview(item.tempId, {
                                status: nextS,
                                progress: nextS === 'completed' ? 100 : item.progress === 100 ? 75 : item.progress,
                              });
                            }}
                            className="h-8 flex-1 rounded-md border border-edge bg-surface px-1.5 text-[11px]"
                          >
                            {STATUS_ORDER.map((k) => (
                              <option key={k} value={k}>
                                {STATUS_META[k].shortLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {item.isNewProject && item.projectName.trim() && (
                        <p className="text-[11px] text-emphasis">
                          Will create new project: &ldquo;{item.projectName.trim()}&rdquo;
                        </p>
                      )}
                      {item.matchedProjectCandidates.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-label">
                          <span>Matched projects:</span>
                          {item.matchedProjectCandidates.map((cand) => (
                            <button
                              key={cand}
                              type="button"
                              onClick={() => updatePreview(item.tempId, { projectName: cand, isNewProject: false })}
                              className="rounded border border-edge bg-surface px-2 py-0.5 hover:border-emphasis"
                            >
                              {cand}
                            </button>
                          ))}
                        </div>
                      )}
                      {item.duplicateWarning && (
                        <p className="text-[11px] text-label notice">
                          Similar task exists: &ldquo;{item.duplicateWarning}&rdquo;
                        </p>
                      )}
                      {item.clarificationQuestions.length > 0 && (
                        <p className="text-[11px] text-label notice">
                          Check: {item.clarificationQuestions.join(' ')}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEditInFullForm({
                              date: item.plannedDate || todayIso,
                              plannedDate: item.plannedDate || todayIso,
                              usecase: item.title,
                              project: item.projectName,
                              update: item.update,
                              eta: item.eta,
                              progress: item.progress,
                              status: item.status,
                              priority: item.priority,
                              estimatedMinutes: item.estimatedMinutes,
                              nextAction: item.nextAction,
                            });
                          }}
                          className="text-[11px] font-medium text-emphasis hover:underline"
                        >
                          Edit in full form
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <datalist id="qc-projects">
                {existingProjects.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        {previews.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-edge bg-tint px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="h-9 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label hover:bg-tint"
            >
              Save &amp; add another
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="h-9 rounded-lg bg-action px-4 text-xs font-medium text-action-label disabled:opacity-60"
            >
              {saving ? 'Saving...' : `Save selected (${selectedCount})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
