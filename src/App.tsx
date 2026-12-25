import { Cloud, X, LogIn, LogOut, Search } from './components/FreehandIcons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CalendarGrid } from './components/CalendarGrid';
import {
  CarryForwardModal,
  type CarryForwardDecision,
} from './components/CarryForwardModal';
import { DailyLogView } from './components/DailyLogView';
import { DayPanel } from './components/DayPanel';
import { EndDayWizardModal } from './components/EndDayWizardModal';
import {
  EntryFormModal,
  type BlockerFormPayload,
} from './components/EntryFormModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FollowUpsView } from './components/FollowUpsView';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { MyDayView } from './components/MyDayView';
import { NotificationCenterPopover } from './components/NotificationCenterPopover';
import { PreferencesView } from './components/PreferencesView';
import { ProjectsView } from './components/ProjectsView';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { StandupView } from './components/StandupView';
import { fetchAiStatus } from './lib/aiClient';
import {
  createCloudActivity,
  createCloudEntry,
  createCloudFollowUp,
  deleteCloudEntry,
  importEntriesBatch,
  loadCloudPreferences,
  onAuthStateChanged,
  patchCloudEntryFields,
  quickUpdateCloudProgress,
  saveCloudPreferences,
  signOutUser,
  subscribeCollection,
  subscribeUserEntries,
  updateCloudEntry,
  upsertCloudBlocker,
  upsertCloudDailyPlan,
  upsertCloudDailyReview,
  type AppUser,
} from './lib/cloud';
import {
  ensureStarterBlockerForLocalPreview,
  loadCarryForwardPromptDate,
  loadDismissedNotifications,
  loadLocalActivities,
  loadLocalBlockers,
  loadLocalDailyPlans,
  loadLocalDailyReviews,
  loadLocalFollowUps,
  loadLocalPreferences,
  saveCarryForwardPromptDate,
  saveDismissedNotifications,
  saveLocalActivities,
  saveLocalBlockers,
  saveLocalDailyPlans,
  saveLocalDailyReviews,
  saveLocalFollowUps,
  saveLocalPreferences,
} from './lib/localStore';
import {
  STATUS_META,
  type ActiveTab,
  type ActivityEventType,
  type BlockerRecord,
  type CalendarMode,
  type DailyPlan,
  type DailyReview,
  type EntryStatus,
  type ExtractedTaskPreview,
  type FollowUpRecord,
  type InAppNotification,
  type JobEntry,
  type JobEntryDraft,
  type TaskActivity,
  type TaskPriority,
  type UserPreferences,
} from './types/jobEntry';
import {
  addDaysIso,
  formatReadableDate,
  getTodayIso,
  parseIsoDate,
  shiftMonth,
} from './utils/calendar';
import {
  calculateDashboardStats,
  createSampleEntries,
  entriesToCsv,
  filterEntries,
  formatConciseBrief,
  generateSafeId,
  getUniqueProjects,
  sanitizeDraft,
} from './utils/entries';
import {
  buildInAppNotifications,
  getCarryForwardCandidates,
  getEffectivePlannedDate,
  groupFollowUps,
} from './utils/v2Logic';

const LOCAL_STORAGE_KEY = 'cadence_job_entries_v1';

function loadLocalEntries(todayIso: string): JobEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as JobEntry[];
    }
  } catch {
    // Ignore storage read issues and fall back to starter entries.
  }
  const seeded = createSampleEntries(todayIso, 'local');
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
  } catch {
    // Ignore quota failures.
  }
  return seeded;
}

function saveLocalEntries(entries: JobEntry[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota failures.
  }
}

function groupByPlannedDate(entries: JobEntry[]): Record<string, JobEntry[]> {
  const map: Record<string, JobEntry[]> = {};
  for (const e of entries) {
    const d = getEffectivePlannedDate(e);
    if (!map[d]) map[d] = [];
    map[d].push(e);
  }
  return map;
}

function WorkspaceApp() {
  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDateObj = useMemo(() => parseIsoDate(todayIso), [todayIso]);

  // Auth & Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState('');
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');

  // Preferences (loaded synchronously so landing page respects user choice immediately)
  const [localPrefs, setLocalPrefs] = useState<UserPreferences>(() => loadLocalPreferences());
  const [cloudPrefs, setCloudPrefs] = useState<UserPreferences | null>(null);
  const prefs = user && cloudPrefs ? cloudPrefs : localPrefs;

  // AI availability check
  const [aiAvailable, setAiAvailable] = useState(false);
  const [aiReason, setAiReason] = useState<string | undefined>(undefined);

  // Local state (v1.0 entries + v2.0 collections)
  const [localEntries, setLocalEntries] = useState<JobEntry[]>(() => loadLocalEntries(todayIso));
  const [localActivities, setLocalActivities] = useState<TaskActivity[]>(() => loadLocalActivities());
  const [localBlockers, setLocalBlockers] = useState<BlockerRecord[]>(() => {
    const existing = loadLocalBlockers();
    return ensureStarterBlockerForLocalPreview(loadLocalEntries(todayIso), existing, todayIso);
  });
  const [localFollowUps, setLocalFollowUps] = useState<FollowUpRecord[]>(() => loadLocalFollowUps());
  const [localPlans, setLocalPlans] = useState<DailyPlan[]>(() => loadLocalDailyPlans());
  const [localReviews, setLocalReviews] = useState<DailyReview[]>(() => loadLocalDailyReviews());

  // Cloud state
  const [cloudEntries, setCloudEntries] = useState<JobEntry[]>([]);
  const [cloudActivities, setCloudActivities] = useState<TaskActivity[]>([]);
  const [cloudBlockers, setCloudBlockers] = useState<BlockerRecord[]>([]);
  const [cloudFollowUps, setCloudFollowUps] = useState<FollowUpRecord[]>([]);
  const [cloudPlans, setCloudPlans] = useState<DailyPlan[]>([]);
  const [cloudReviews, setCloudReviews] = useState<DailyReview[]>([]);

  // Dismissed notifications & carry-forward prompt memory
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>(() => loadDismissedNotifications());
  const [cfDismissedDate, setCfDismissedDate] = useState<string>(() => loadCarryForwardPromptDate());
  const autoCarryRanRef = useRef(false);

  // Navigation & View states
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => loadLocalPreferences().defaultLandingPage || 'my-day');
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(initialDateObj.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EntryStatus>('all');

  // Modals / Popovers
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(todayIso);
  const [editingEntry, setEditingEntry] = useState<JobEntry | null>(null);
  const [draftOverride, setDraftOverride] = useState<Partial<JobEntryDraft> | null>(null);
  const [saving, setSaving] = useState(false);

  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [endDayOpen, setEndDayOpen] = useState(false);
  const [carryForwardOpen, setCarryForwardOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [dismissedImport, setDismissedImport] = useState(false);

  const showToast = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Check server AI status once
  useEffect(() => {
    let active = true;
    void fetchAiStatus().then((res) => {
      if (!active) return;
      setAiAvailable(res.available);
      setAiReason(res.reason);
    });
    return () => {
      active = false;
    };
  }, []);

  // Global Ctrl/Cmd+K shortcut for Quick Capture (guarded against active inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean((document.activeElement as HTMLElement | null)?.isContentEditable);
        if (isEditable && !quickCaptureOpen) return;
        e.preventDefault();
        setQuickCaptureOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickCaptureOpen]);

  // Restore the workspace session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError('');
      if (!nextUser) {
        setCloudEntries([]);
        setCloudActivities([]);
        setCloudBlockers([]);
        setCloudFollowUps([]);
        setCloudPlans([]);
        setCloudReviews([]);
        setCloudPrefs(null);
        setCloudError('');
      }
    });
    return unsubscribe;
  }, []);

  // Cloud sync when signed in
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setCloudLoading(true);
    setCloudError('');
    const unsubs = [
      subscribeUserEntries(
        uid,
        (items) => {
          setCloudEntries(items);
          setCloudLoading(false);
        },
        (err) => {
          setCloudLoading(false);
          setCloudError(err.message);
        }
      ),
      subscribeCollection<TaskActivity>(uid, 'activities', setCloudActivities, 400),
      subscribeCollection<BlockerRecord>(uid, 'blockers', setCloudBlockers, 200),
      subscribeCollection<FollowUpRecord>(uid, 'followUps', setCloudFollowUps, 300),
      subscribeCollection<DailyPlan>(uid, 'dailyPlans', setCloudPlans, 60),
      subscribeCollection<DailyReview>(uid, 'dailyReviews', setCloudReviews, 60),
    ];
    void loadCloudPreferences(uid).then((p) => {
      if (p) setCloudPrefs(p);
    });
    return () => unsubs.forEach((u) => u());
  }, [authReady, uid]);

  // Effective unified data collections
  const entries = user ? cloudEntries : localEntries;
  const activities = user ? cloudActivities : localActivities;
  const blockers = user ? cloudBlockers : localBlockers;
  const followUps = user ? cloudFollowUps : localFollowUps;
  const dailyPlans = user ? cloudPlans : localPlans;
  const dailyReviews = user ? cloudReviews : localReviews;

  const displayName =
    prefs.displayNameOverride ||
    user?.displayName?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    '';

  const existingProjects = useMemo(() => getUniqueProjects(entries), [entries]);

  const filteredEntries = useMemo(
    () =>
      filterEntries(entries, {
        search: searchQuery,
        project: projectFilter,
        status: statusFilter,
      }),
    [entries, searchQuery, projectFilter, statusFilter]
  );

  // Calendar displays tasks on their effective planned date while preserving original date & ETA
  const entriesByDate = useMemo(() => groupByPlannedDate(filteredEntries), [filteredEntries]);
  const selectedDayEntries = entriesByDate[selectedDate] || [];

  const monthStats = useMemo(() => calculateDashboardStats(filteredEntries, todayIso), [filteredEntries, todayIso]);
  const todayCount = useMemo(
    () =>
      filteredEntries.filter((e) => !e.backlog && getEffectivePlannedDate(e) === todayIso).length,
    [filteredEntries, todayIso]
  );

  const carryForwardCandidates = useMemo(
    () => getCarryForwardCandidates(entries, todayIso),
    [entries, todayIso]
  );

  const notifications = useMemo(
    () => buildInAppNotifications(entries, blockers, todayIso, new Set(dismissedNotifs)),
    [entries, blockers, todayIso, dismissedNotifs]
  );

  const followUpDueCount = useMemo(() => {
    const g = groupFollowUps(blockers, todayIso);
    return g.overdue.length + g.dueToday.length;
  }, [blockers, todayIso]);

  const todayPlan = useMemo(
    () => dailyPlans.find((p) => p.localDate === todayIso),
    [dailyPlans, todayIso]
  );

  const todayReview = useMemo(
    () => dailyReviews.find((r) => r.reviewDate === todayIso) || null,
    [dailyReviews, todayIso]
  );

  // Activity logger (idempotent via deterministic or unique operationId)
  const recordActivity = useCallback(
    async (
      taskId: string,
      eventType: ActivityEventType,
      opts: {
        previousValue?: string;
        newValue?: string;
        note?: string;
        operationId?: string;
      } = {}
    ) => {
      const opId = opts.operationId || `${eventType}_${taskId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const safeOp = opId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const act: TaskActivity = {
        id: safeOp,
        taskId,
        ownerId: user?.uid || 'local',
        eventType,
        previousValue: opts.previousValue?.slice(0, 240),
        newValue: opts.newValue?.slice(0, 240),
        note: opts.note?.slice(0, 600),
        activityDate: todayIso,
        operationId: safeOp,
        createdAt: Date.now(),
      };
      if (user) {
        await createCloudActivity(user.uid, act);
      } else {
        setLocalActivities((prev) => {
          if (prev.some((a) => a.operationId === safeOp)) return prev;
          const next = [act, ...prev];
          saveLocalActivities(next);
          return next;
        });
      }
    },
    [user, todayIso]
  );

  // Automatic carry-forward when explicitly configured to 'auto'
  useEffect(() => {
    if (autoCarryRanRef.current) return;
    if (prefs.carryForwardMode !== 'auto') return;
    if (carryForwardCandidates.length === 0) return;
    autoCarryRanRef.current = true;
    const decisions: CarryForwardDecision[] = carryForwardCandidates.map((c) => ({
      taskId: c.id,
      action: c.status === 'blocked' && prefs.blockedCarryMode === 'keep_separate' ? 'skip' : 'carry_today',
      targetDate: todayIso,
    }));
    void applyCarryForwardDecisions(decisions);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.carryForwardMode, carryForwardCandidates.length]);

  const handleSelectDate = (iso: string) => {
    setSelectedDate(iso);
    const parsed = parseIsoDate(iso);
    setViewYear(parsed.getFullYear());
    setViewMonthIndex(parsed.getMonth());
  };

  const handlePrevPeriod = () => {
    if (calendarMode === 'month') {
      const next = shiftMonth(viewYear, viewMonthIndex, -1);
      setViewYear(next.year);
      setViewMonthIndex(next.monthIndex);
    } else {
      handleSelectDate(addDaysIso(selectedDate, -7));
    }
  };

  const handleNextPeriod = () => {
    if (calendarMode === 'month') {
      const next = shiftMonth(viewYear, viewMonthIndex, 1);
      setViewYear(next.year);
      setViewMonthIndex(next.monthIndex);
    } else {
      handleSelectDate(addDaysIso(selectedDate, 7));
    }
  };

  const openNewEntry = (dateOverride?: string, overrideDraft?: Partial<JobEntryDraft>) => {
    setEditingEntry(null);
    setDraftOverride(overrideDraft || null);
    setModalDate(dateOverride || selectedDate);
    setModalOpen(true);
  };

  const openEditEntry = (entry: JobEntry) => {
    setEditingEntry(entry);
    setDraftOverride(null);
    setModalDate(entry.date);
    setModalOpen(true);
  };

  const upsertBlockerRecord = async (taskId: string, payload: BlockerFormPayload) => {
    const existing = blockers.find((b) => b.taskId === taskId && b.status !== 'resolved');
    const now = Date.now();
    const record: BlockerRecord = existing
      ? {
          ...existing,
          ...payload,
          updatedAt: now,
        }
      : {
          id: `blk_${generateSafeId()}`,
          taskId,
          ownerId: user?.uid || 'local',
          ...payload,
          status: 'open',
          createdAt: now,
          updatedAt: now,
        };
    if (user) {
      await upsertCloudBlocker(user.uid, record);
    } else {
      setLocalBlockers((prev) => {
        const next = existing
          ? prev.map((b) => (b.id === existing.id ? record : b))
          : [record, ...prev];
        saveLocalBlockers(next);
        return next;
      });
    }
    if (!existing) {
      await recordActivity(taskId, 'blocker_added', {
        newValue: payload.waitingOn,
        note: payload.title,
      });
    }
  };

  const handleSaveEntry = async (
    draft: JobEntryDraft,
    existing: JobEntry | null,
    blockerPayload?: BlockerFormPayload
  ) => {
    setSaving(true);
    try {
      const clean = sanitizeDraft(draft);
      const mergedDraft: JobEntryDraft = {
        ...draft,
        ...clean,
        plannedDate: draft.plannedDate || clean.date,
      };
      let taskId = existing?.id || generateSafeId();

      if (user) {
        if (existing) {
          await updateCloudEntry(user.uid, existing, mergedDraft, todayIso);
          showToast('Entry updated');
        } else {
          await createCloudEntry(user.uid, taskId, mergedDraft, todayIso);
          showToast('Task logged & synced');
        }
      } else {
        setLocalEntries((prev) => {
          const next = existing
            ? prev.map((item) =>
                item.id === existing.id
                  ? {
                      ...item,
                      ...mergedDraft,
                      originalLoggedDate: item.originalLoggedDate || item.date,
                      completedAt:
                        clean.status === 'completed'
                          ? item.completedAt || Date.now()
                          : null,
                      completedDate:
                        clean.status === 'completed'
                          ? item.completedDate || todayIso
                          : undefined,
                      updatedAt: Date.now(),
                    }
                  : item
              )
            : [
                {
                  id: taskId,
                  ownerId: 'local',
                  ...mergedDraft,
                  originalLoggedDate: clean.date,
                  completedAt: clean.status === 'completed' ? Date.now() : null,
                  completedDate: clean.status === 'completed' ? todayIso : undefined,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                },
                ...prev,
              ];
          saveLocalEntries(next);
          return next;
        });
        showToast(existing ? 'Entry updated locally' : 'Task logged locally');
      }

      if (!existing) {
        await recordActivity(taskId, 'created', {
          newValue: `${clean.progress}% · ${STATUS_META[clean.status].label}`,
          note: clean.usecase,
        });
      } else {
        if (existing.progress !== clean.progress) {
          await recordActivity(taskId, 'progress_changed', {
            previousValue: String(existing.progress),
            newValue: String(clean.progress),
          });
        }
        if (existing.status !== clean.status) {
          await recordActivity(
            taskId,
            clean.status === 'completed'
              ? 'completed'
              : existing.status === 'completed'
                ? 'reopened'
                : 'status_changed',
            {
              previousValue: STATUS_META[existing.status].label,
              newValue: STATUS_META[clean.status].label,
            }
          );
        }
        if (existing.eta !== clean.eta) {
          await recordActivity(taskId, 'eta_changed', {
            previousValue: existing.eta,
            newValue: clean.eta,
          });
        }
        if (draft.priority && existing.priority !== draft.priority) {
          await recordActivity(taskId, 'priority_changed', {
            previousValue: existing.priority || 'medium',
            newValue: draft.priority,
          });
        }
      }

      if (blockerPayload && clean.status === 'blocked') {
        await upsertBlockerRecord(taskId, blockerPayload);
      }

      handleSelectDate(mergedDraft.plannedDate || clean.date);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entry: JobEntry) => {
    if (user) {
      await deleteCloudEntry(user.uid, entry.id);
      showToast('Entry deleted');
    } else {
      setLocalEntries((prev) => {
        const next = prev.filter((item) => item.id !== entry.id);
        saveLocalEntries(next);
        return next;
      });
      showToast('Entry deleted');
    }
  };

  const handleQuickProgress = async (
    entry: JobEntry,
    nextProgress: number,
    nextStatus: EntryStatus
  ) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextProgress)));
    const alignedStatus: EntryStatus =
      clamped === 100 ? 'completed' : nextStatus === 'completed' ? 'in_progress' : nextStatus;
    const alignedProgress = alignedStatus === 'completed' ? 100 : clamped;

    if (user) {
      const prevEntries = cloudEntries;
      setCloudEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                progress: alignedProgress,
                status: alignedStatus,
                completedAt: alignedStatus === 'completed' ? Date.now() : null,
                completedDate: alignedStatus === 'completed' ? todayIso : undefined,
                updatedAt: Date.now(),
              }
            : item
        )
      );
      try {
        await quickUpdateCloudProgress(user.uid, entry, alignedProgress, alignedStatus, todayIso);
      } catch (err) {
        setCloudEntries(prevEntries);
        setCloudError(err instanceof Error ? err.message : 'Failed to sync progress update.');
        return;
      }
    } else {
      setLocalEntries((prev) => {
        const next = prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                progress: alignedProgress,
                status: alignedStatus,
                completedAt: alignedStatus === 'completed' ? Date.now() : null,
                completedDate: alignedStatus === 'completed' ? todayIso : undefined,
                updatedAt: Date.now(),
              }
            : item
        );
        saveLocalEntries(next);
        return next;
      });
    }

    await recordActivity(entry.id, alignedStatus === 'completed' ? 'completed' : 'progress_changed', {
      previousValue: String(entry.progress),
      newValue: String(alignedProgress),
    });

    showToast(
      alignedStatus === 'completed' ? 'Marked completed' : `Progress set to ${alignedProgress}%`
    );
  };

  const handleMoveToDate = async (entry: JobEntry, targetDate: string, isCarryForward = false) => {
    const prevDate = getEffectivePlannedDate(entry);
    if (prevDate === targetDate) return;
    const nextCarryCount = isCarryForward
      ? (entry.carryForwardCount || 0) + 1
      : entry.carryForwardCount || 0;

    if (user) {
      await patchCloudEntryFields(user.uid, entry.id, {
        plannedDate: targetDate,
        originalLoggedDate: entry.originalLoggedDate || entry.date,
        carryForwardCount: nextCarryCount,
        ...(isCarryForward ? { lastCarriedForwardAt: Date.now() } : {}),
      });
    } else {
      setLocalEntries((prev) => {
        const next = prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                plannedDate: targetDate,
                originalLoggedDate: item.originalLoggedDate || item.date,
                carryForwardCount: nextCarryCount,
                lastCarriedForwardAt: isCarryForward ? Date.now() : item.lastCarriedForwardAt,
                updatedAt: Date.now(),
              }
            : item
        );
        saveLocalEntries(next);
        return next;
      });
    }

    await recordActivity(entry.id, isCarryForward ? 'carried_forward' : 'rescheduled', {
      previousValue: prevDate,
      newValue: targetDate,
      operationId: isCarryForward ? `cf_${entry.id}_${targetDate}` : undefined,
    });
    showToast(isCarryForward ? `Carried forward to ${targetDate}` : `Moved to ${targetDate}`);
  };

  const handleChangePriority = async (entry: JobEntry, priority: TaskPriority) => {
    if (user) {
      await patchCloudEntryFields(user.uid, entry.id, { priority });
    } else {
      setLocalEntries((prev) => {
        const next = prev.map((item) =>
          item.id === entry.id ? { ...item, priority, updatedAt: Date.now() } : item
        );
        saveLocalEntries(next);
        return next;
      });
    }
    await recordActivity(entry.id, 'priority_changed', {
      previousValue: entry.priority || 'medium',
      newValue: priority,
    });
  };

  const applyCarryForwardDecisions = async (decisions: CarryForwardDecision[]) => {
    for (const dec of decisions) {
      const task = entries.find((e) => e.id === dec.taskId);
      if (!task || dec.action === 'skip') continue;
      if (dec.action === 'carry_today') {
        await handleMoveToDate(task, todayIso, true);
      } else if (dec.action === 'reschedule' && dec.targetDate) {
        await handleMoveToDate(task, dec.targetDate, false);
      } else if (dec.action === 'backlog') {
        if (user) {
          await patchCloudEntryFields(user.uid, task.id, { backlog: true });
        } else {
          setLocalEntries((prev) => {
            const next = prev.map((item) =>
              item.id === task.id ? { ...item, backlog: true, updatedAt: Date.now() } : item
            );
            saveLocalEntries(next);
            return next;
          });
        }
      } else if (dec.action === 'exclude') {
        if (user) {
          await patchCloudEntryFields(user.uid, task.id, { excludeFromCarryForward: true });
        } else {
          setLocalEntries((prev) => {
            const next = prev.map((item) =>
              item.id === task.id
                ? { ...item, excludeFromCarryForward: true, updatedAt: Date.now() }
                : item
            );
            saveLocalEntries(next);
            return next;
          });
        }
      }
    }
  };

  const handleSavePinnedIds = async (nextIds: string[], targetDate = todayIso) => {
    const now = Date.now();
    const existing = dailyPlans.find((p) => p.localDate === targetDate);
    const plan: DailyPlan = {
      id: targetDate,
      ownerId: user?.uid || 'local',
      localDate: targetDate,
      orderedPriorityTaskIds: nextIds.slice(0, 3),
      availableWorkingMinutes: Math.round(prefs.availableWorkingHours * 60),
      plannedTaskIds: existing?.plannedTaskIds || [],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    if (user) {
      await upsertCloudDailyPlan(user.uid, plan);
    } else {
      setLocalPlans((prev) => {
        const next = [plan, ...prev.filter((p) => p.localDate !== targetDate)];
        saveLocalDailyPlans(next);
        return next;
      });
    }
  };

  const handleSaveQuickCaptureTasks = async (items: ExtractedTaskPreview[]) => {
    for (const item of items) {
      const draft: JobEntryDraft = {
        date: item.plannedDate || todayIso,
        plannedDate: item.plannedDate || todayIso,
        usecase: item.title.trim().slice(0, 140),
        project: item.projectName.trim().slice(0, 64),
        update: item.update.trim().slice(0, 240) || 'Captured via Quick Capture',
        eta: item.eta || todayIso,
        progress: item.status === 'completed' ? 100 : Math.min(99, item.progress || 0),
        status: item.status,
        priority: item.priority,
        estimatedMinutes: item.estimatedMinutes,
        nextAction: item.nextAction,
      };
      const blockerPayload: BlockerFormPayload | undefined =
        item.status === 'blocked' && item.waitingOn
          ? {
              title: item.title.slice(0, 120),
              blockerType: 'customer_dependency',
              description: item.update,
              waitingOn: item.waitingOn,
              blockedSince: todayIso,
              nextFollowUpAt: item.followUpAt || todayIso,
              followUpFrequency: 'every_2_days',
            }
          : undefined;
      await handleSaveEntry(draft, null, blockerPayload);
    }
    showToast(`Saved ${items.length} ${items.length === 1 ? 'task' : 'tasks'}`);
  };

  const handleRecordFollowUp = async (
    blocker: BlockerRecord,
    record: Omit<FollowUpRecord, 'id' | 'ownerId' | 'createdAt'>
  ) => {
    const now = Date.now();
    const full: FollowUpRecord = {
      ...record,
      id: `fu_${generateSafeId()}`,
      ownerId: user?.uid || 'local',
      createdAt: now,
    };
    const updatedBlocker: BlockerRecord = {
      ...blocker,
      status: record.status === 'resolved' ? 'resolved' : 'waiting_response',
      lastFollowUpAt: record.recordedAt,
      nextFollowUpAt: record.nextFollowUpAt || blocker.nextFollowUpAt,
      updatedAt: now,
    };

    if (user) {
      await createCloudFollowUp(user.uid, full);
      await upsertCloudBlocker(user.uid, updatedBlocker);
    } else {
      setLocalFollowUps((prev) => {
        const next = [full, ...prev];
        saveLocalFollowUps(next);
        return next;
      });
      setLocalBlockers((prev) => {
        const next = prev.map((b) => (b.id === blocker.id ? updatedBlocker : b));
        saveLocalBlockers(next);
        return next;
      });
    }

    await recordActivity(blocker.taskId, 'followup_recorded', {
      newValue: `${record.contact} (${record.channel})`,
      note: record.notes,
    });
    showToast('Follow-up recorded');
  };

  const handleSaveDraftMessage = async (blocker: BlockerRecord, draftMessage: string) => {
    const updated: BlockerRecord = { ...blocker, draftMessage, updatedAt: Date.now() };
    if (user) {
      await upsertCloudBlocker(user.uid, updated);
    } else {
      setLocalBlockers((prev) => {
        const next = prev.map((b) => (b.id === blocker.id ? updated : b));
        saveLocalBlockers(next);
        return next;
      });
    }
    showToast('Draft saved');
  };

  const handleResolveBlocker = async (
    blocker: BlockerRecord,
    resolutionNote: string,
    moveTaskToInProgress: boolean
  ) => {
    const now = Date.now();
    const updated: BlockerRecord = {
      ...blocker,
      status: 'resolved',
      resolvedAt: now,
      resolutionNote,
      updatedAt: now,
    };
    if (user) {
      await upsertCloudBlocker(user.uid, updated);
    } else {
      setLocalBlockers((prev) => {
        const next = prev.map((b) => (b.id === blocker.id ? updated : b));
        saveLocalBlockers(next);
        return next;
      });
    }

    // Never auto-complete the task — optionally move back to in_progress
    if (moveTaskToInProgress) {
      const task = entries.find((e) => e.id === blocker.taskId);
      if (task && task.status === 'blocked') {
        await handleQuickProgress(task, task.progress, 'in_progress');
      }
    }

    await recordActivity(blocker.taskId, 'blocker_resolved', {
      note: resolutionNote,
    });
    showToast('Blocker marked resolved');
  };

  const handleSaveDailyReview = async (review: DailyReview) => {
    const withOwner: DailyReview = { ...review, ownerId: user?.uid || 'local' };
    if (user) {
      await upsertCloudDailyReview(user.uid, withOwner);
    } else {
      setLocalReviews((prev) => {
        const next = [withOwner, ...prev.filter((r) => r.reviewDate !== withOwner.reviewDate)];
        saveLocalDailyReviews(next);
        return next;
      });
    }
    showToast(review.reviewStatus === 'completed' ? 'End-of-Day review saved' : 'Review draft saved');
  };

  const handleCompleteEndDay = async (params: {
    review: DailyReview;
    unfinishedDecisions: Array<{ taskId: string; action: 'carry_next_day' | 'reschedule' | 'backlog' | 'skip'; targetDate: string }>;
    tomorrowPriorities: string[];
  }) => {
    await handleSaveDailyReview(params.review);
    const decisions: CarryForwardDecision[] = params.unfinishedDecisions.map((d) => ({
      taskId: d.taskId,
      action: d.action === 'carry_next_day' ? 'reschedule' : d.action,
      targetDate: d.targetDate,
    }));
    await applyCarryForwardDecisions(decisions);
    if (params.tomorrowPriorities.length > 0) {
      await handleSavePinnedIds(params.tomorrowPriorities, params.review.nextWorkingDate);
    }
    showToast('End of Day completed — tomorrow is ready');
  };

  const handleSavePreferences = async (next: UserPreferences) => {
    setLocalPrefs(next);
    saveLocalPreferences(next);
    if (user) {
      setCloudPrefs(next);
      await saveCloudPreferences(user.uid, next);
    }
    showToast('Preferences saved');
  };

  const handleDismissNotif = (id: string) => {
    const next = [...dismissedNotifs, id];
    setDismissedNotifs(next);
    saveDismissedNotifications(next);
  };

  const handleDismissAllNotifs = () => {
    const next = [...dismissedNotifs, ...notifications.map((n) => n.id)];
    setDismissedNotifs(next);
    saveDismissedNotifications(next);
  };

  const handleOpenNotifItem = (n: InAppNotification) => {
    if (n.kind === 'followup_due' || n.kind === 'followup_overdue' || n.kind === 'blocker_aging' || n.kind === 'escalation') {
      setActiveTab('follow-ups');
    } else if (n.taskId) {
      const target = entries.find((e) => e.id === n.taskId);
      if (target) openEditEntry(target);
    }
  };

  const handleSignIn = () => {
    setAuthError('');
    setAuthModalOpen(true);
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Signed out to local workspace');
  };

  const handleImportLocalToCloud = async () => {
    if (!user || localEntries.length === 0) return;
    const imported = await importEntriesBatch(user.uid, localEntries);
    setDismissedImport(true);
    showToast(`Synced ${imported} local ${imported === 1 ? 'entry' : 'entries'} to cloud`);
  };

  const handleCopyDayBrief = async () => {
    const heading = `Daily Job Brief — ${formatReadableDate(selectedDate, todayIso)}`;
    const text = formatConciseBrief(selectedDayEntries, heading, 'plain');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Daily 5-point brief copied');
    } catch {
      showToast('Open Standup tab to copy brief');
    }
  };

  const handleExportCsv = () => {
    const csv = entriesToCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smritiii-job-tracker-${todayIso}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('CSV exported');
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || projectFilter !== 'all' || statusFilter !== 'all';

  const showImportBanner =
    Boolean(user) && !cloudLoading && cloudEntries.length === 0 && localEntries.length > 0 && !dismissedImport;

  const showClassicToolbar = activeTab === 'calendar' || activeTab === 'log' || activeTab === 'projects';

  const activeBlockerForEditing = useMemo(
    () =>
      editingEntry
        ? blockers.find((b) => b.taskId === editingEntry.id && b.status !== 'resolved') || null
        : null,
    [blockers, editingEntry]
  );

  return (
    <div className="min-h-dvh bg-canvas text-label">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenNewEntry={() => openNewEntry()}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        unreadNotificationsCount={notifications.length}
        onToggleNotifications={() => setNotificationsOpen((v) => !v)}
        notificationsOpen={notificationsOpen}
      />

      <NotificationCenterPopover
        open={notificationsOpen}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onDismiss={handleDismissNotif}
        onDismissAll={handleDismissAllNotifs}
        onOpenItem={handleOpenNotifItem}
      />

      <main className="mx-auto max-w-[1440px] px-4 pt-4 pb-20 sm:px-6 md:pt-5 md:pb-10 lg:px-8">
        {/* Compact Sync Bar (visible across all views without crowding headings) */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-secondary">
            {showClassicToolbar ? 'Usecase · Project · Update · ETA · Progress' : ''}
          </div>
          {user ? (
            <div className="flex items-center gap-3 text-label">
              <span className="inline-flex items-center gap-1.5 font-medium text-label">
                <Cloud className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
                Synced · {user.displayName || user.email?.split('@')[0]}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint hover:text-label"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-label hover:bg-tint"
            >
              <LogIn className="h-3.5 w-3.5 text-emphasis" aria-hidden="true" />
              Sign in to sync phone &amp; desktop
            </button>
          )}
        </div>

        {/* Auth or Cloud Errors */}
        {(authError || cloudError) && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-edge bg-tint px-4 py-2.5 text-xs text-label notice"
          >
            <span className="truncate">
              {authError ||
                (cloudError.includes('Quota exceeded')
                  ? 'Daily cloud database quota exceeded. Resets at midnight Pacific.'
                  : 'Unable to sync with cloud database right now.')}
            </span>
            <button
              type="button"
              onClick={() => {
                setAuthError('');
                setCloudError('');
              }}
              aria-label="Dismiss error"
              className="shrink-0 p-1 hover:text-label"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* First-time Cloud Sync Prompt */}
        {showImportBanner && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-tint px-4 py-3">
            <p className="text-xs text-label">
              Your cloud account is empty. Move your {localEntries.length} local preview{' '}
              {localEntries.length === 1 ? 'entry' : 'entries'} into your synced calendar?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleImportLocalToCloud}
                className="h-8 whitespace-nowrap rounded-lg bg-action px-3 text-xs font-medium text-action-label"
              >
                Import to cloud
              </button>
              <button
                type="button"
                onClick={() => setDismissedImport(true)}
                className="h-8 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-label hover:bg-tint"
              >
                Start blank
              </button>
            </div>
          </div>
        )}

        {/* Classic v1.0 KPI Row + Filters on Calendar, Daily Log, Projects */}
        {showClassicToolbar && (
          <>
            <section
              aria-label="Summary metrics"
              className="grid grid-cols-2 overflow-hidden rounded-xl border border-edge bg-surface sm:grid-cols-4"
            >
              <div className="border-r border-b border-edge px-3.5 py-2.5 sm:border-b-0 sm:px-5 sm:py-3">
                <p className="text-[11px] font-medium text-secondary sm:text-xs">Scheduled today</p>
                <p className="mt-0.5 font-mono text-xl font-semibold tracking-tight text-label tabular-nums sm:text-2xl">
                  {todayCount}
                </p>
              </div>
              <div className="border-b border-edge px-3.5 py-2.5 sm:border-r sm:border-b-0 sm:px-5 sm:py-3">
                <p className="text-[11px] font-medium text-secondary sm:text-xs">Average progress</p>
                <p className="mt-0.5 font-mono text-xl font-semibold tracking-tight text-label tabular-nums sm:text-2xl">
                  {monthStats.avgProgress}%
                </p>
              </div>
              <div className="border-r border-edge px-3.5 py-2.5 sm:px-5 sm:py-3">
                <p className="text-[11px] font-medium text-secondary sm:text-xs">Completed</p>
                <p className="mt-0.5 font-mono text-xl font-semibold tracking-tight text-emphasis tabular-nums sm:text-2xl">
                  {monthStats.completed}
                  <span className="ml-1 text-xs font-normal text-secondary sm:text-sm">
                    / {monthStats.total}
                  </span>
                </p>
              </div>
              <div className="px-3.5 py-2.5 sm:px-5 sm:py-3">
                <p className="text-[11px] font-medium text-secondary sm:text-xs">Blocked / Overdue</p>
                <p
                  className={`mt-0.5 font-mono text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${
                    monthStats.attentionCount > 0
                      ? 'text-label notice'
                      : 'text-label'
                  }`}
                >
                  {monthStats.attentionCount}
                </p>
              </div>
            </section>

            <div className="mt-3.5 mb-4 flex flex-col gap-2 sm:mt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div className="flex gap-2 sm:max-w-xs sm:flex-1">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-secondary"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tasks..."
                    aria-label="Search tasks"
                    className="h-9 w-full rounded-lg border border-edge bg-surface pr-3 pl-9 text-sm text-label placeholder:text-secondary focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis"
                  />
                </div>
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  aria-label="Filter by project"
                  className="h-9 max-w-[132px] shrink-0 rounded-lg border border-edge bg-surface px-2 text-xs font-medium text-label sm:hidden"
                >
                  <option value="all">All projects</option>
                  {existingProjects.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  aria-label="Filter by project"
                  className="hidden h-9 rounded-lg border border-edge bg-surface px-3 text-xs font-medium text-label sm:block"
                >
                  <option value="all">All projects</option>
                  {existingProjects.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>

                <div
                  role="group"
                  aria-label="Filter by status"
                  className="grid w-full grid-cols-5 rounded-lg bg-tint p-0.5 sm:inline-flex sm:w-auto"
                >
                  {(['all', 'in_progress', 'blocked', 'planned', 'completed'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={statusFilter === key}
                      onClick={() => setStatusFilter(key)}
                      className={`whitespace-nowrap rounded-md px-2 py-1.5 text-center text-xs font-medium transition-colors sm:px-2.5 ${
                        statusFilter === key
                          ? 'bg-action text-action-label'
                          : 'text-label hover:text-label'
                      }`}
                    >
                      {key === 'all' ? 'All' : STATUS_META[key].shortLabel}
                    </button>
                  ))}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setProjectFilter('all');
                      setStatusFilter('all');
                    }}
                    className="h-8 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-emphasis hover:bg-tint"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {/* Active View Surface */}
        {cloudLoading && user ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-[440px] animate-pulse rounded-xl border border-edge bg-surface lg:col-span-8" />
            <div className="h-[440px] animate-pulse rounded-xl border border-edge bg-surface lg:col-span-4" />
          </div>
        ) : activeTab === 'my-day' ? (
          <MyDayView
            displayName={displayName}
            todayIso={todayIso}
            entries={entries}
            blockers={blockers}
            prefs={prefs}
            pinnedTaskIds={todayPlan?.orderedPriorityTaskIds || []}
            carryForwardCandidatesCount={
              prefs.carryForwardMode === 'manual' || cfDismissedDate === todayIso
                ? 0
                : carryForwardCandidates.length
            }
            aiAvailable={aiAvailable}
            onSavePinnedIds={(ids) => void handleSavePinnedIds(ids, todayIso)}
            onOpenNewEntry={() => openNewEntry(todayIso)}
            onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            onOpenEndDay={() => setEndDayOpen(true)}
            onOpenCarryForward={() => setCarryForwardOpen(true)}
            onEditEntry={openEditEntry}
            onQuickProgress={(e, p, s) => void handleQuickProgress(e, p, s)}
            onMoveToDate={(e, d) => void handleMoveToDate(e, d, false)}
            onChangePriority={(e, prio) => void handleChangePriority(e, prio)}
            onNavigateTab={setActiveTab}
          />
        ) : activeTab === 'calendar' ? (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <CalendarGrid
                year={viewYear}
                monthIndex={viewMonthIndex}
                mode={calendarMode}
                selectedDate={selectedDate}
                todayIso={todayIso}
                entriesByDate={entriesByDate}
                onSelectDate={handleSelectDate}
                onPrevPeriod={handlePrevPeriod}
                onNextPeriod={handleNextPeriod}
                onJumpToday={() => handleSelectDate(todayIso)}
                onChangeMode={setCalendarMode}
              />
            </div>
            <div className="lg:col-span-4">
              <DayPanel
                selectedDate={selectedDate}
                todayIso={todayIso}
                entries={selectedDayEntries}
                onAddEntryForDate={(d) => openNewEntry(d)}
                onEditEntry={openEditEntry}
                onDeleteEntry={handleDeleteEntry}
                onQuickProgress={handleQuickProgress}
                onCopyDayBrief={handleCopyDayBrief}
              />
            </div>
          </div>
        ) : activeTab === 'log' ? (
          <DailyLogView
            entries={filteredEntries}
            todayIso={todayIso}
            activities={activities}
            dailyReviews={dailyReviews}
            onEditEntry={openEditEntry}
            onDeleteEntry={handleDeleteEntry}
            onQuickProgress={handleQuickProgress}
            onOpenNewEntry={() => openNewEntry()}
            onExportCsv={handleExportCsv}
          />
        ) : activeTab === 'projects' ? (
          <ProjectsView
            entries={filteredEntries}
            todayIso={todayIso}
            onEditEntry={openEditEntry}
            onOpenNewEntry={() => openNewEntry()}
          />
        ) : activeTab === 'follow-ups' ? (
          <FollowUpsView
            todayIso={todayIso}
            entries={entries}
            blockers={blockers}
            followUps={followUps}
            prefs={prefs}
            aiAvailable={aiAvailable}
            onRecordFollowUp={handleRecordFollowUp}
            onSaveDraftMessage={handleSaveDraftMessage}
            onResolveBlocker={handleResolveBlocker}
            onOpenTask={(id) => {
              const target = entries.find((e) => e.id === id);
              if (target) openEditEntry(target);
            }}
          />
        ) : activeTab === 'standup' ? (
          <StandupView
            entries={entries}
            selectedDate={selectedDate}
            todayIso={todayIso}
            blockers={blockers}
            dailyReviews={dailyReviews}
            prefs={prefs}
            aiAvailable={aiAvailable}
            onCopied={showToast}
          />
        ) : (
          <PreferencesView
            prefs={prefs}
            aiAvailable={aiAvailable}
            aiReason={aiReason}
            onChange={(next) => void handleSavePreferences(next)}
          />
        )}
      </main>

      <MobileNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        onOpenEndDay={() => setEndDayOpen(true)}
        followUpDueCount={followUpDueCount}
      />

      <EntryFormModal
        open={modalOpen}
        initialDate={modalDate}
        editingEntry={editingEntry}
        existingProjects={existingProjects}
        saving={saving}
        existingBlocker={activeBlockerForEditing}
        activities={activities}
        initialDraftOverride={draftOverride}
        onClose={() => {
          setModalOpen(false);
          setDraftOverride(null);
        }}
        onSubmit={handleSaveEntry}
      />

      <QuickCaptureModal
        open={quickCaptureOpen}
        todayIso={todayIso}
        existingProjects={existingProjects}
        existingEntries={entries}
        prefs={prefs}
        aiAvailable={aiAvailable}
        onClose={() => setQuickCaptureOpen(false)}
        onSaveTasks={handleSaveQuickCaptureTasks}
        onEditInFullForm={(ov) => openNewEntry(ov.date || todayIso, ov)}
      />

      <CarryForwardModal
        open={carryForwardOpen}
        todayIso={todayIso}
        candidates={carryForwardCandidates}
        onClose={() => setCarryForwardOpen(false)}
        onDismissForToday={() => {
          setCfDismissedDate(todayIso);
          saveCarryForwardPromptDate(todayIso);
          setCarryForwardOpen(false);
        }}
        onApplyDecisions={applyCarryForwardDecisions}
      />

      <EndDayWizardModal
        open={endDayOpen}
        todayIso={todayIso}
        entries={entries}
        blockers={blockers}
        activities={activities}
        prefs={prefs}
        existingReview={todayReview}
        aiAvailable={aiAvailable}
        onClose={() => setEndDayOpen(false)}
        onSaveDraft={handleSaveDailyReview}
        onCompleteReview={handleCompleteEndDay}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(message) => {
          setDismissedImport(false);
          showToast(message);
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-inverse px-4 py-2 text-xs font-medium whitespace-nowrap text-action-label shadow-lg md:bottom-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
