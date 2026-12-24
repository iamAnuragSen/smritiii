export type EntryStatus = 'planned' | 'in_progress' | 'blocked' | 'completed';
export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';

export type BlockerType =
  | 'customer_dependency'
  | 'internal_team'
  | 'approval_pending'
  | 'technical_issue'
  | 'access_required'
  | 'information_required'
  | 'vendor_dependency'
  | 'other';

export type FollowUpChannel =
  | 'email'
  | 'teams'
  | 'slack'
  | 'phone'
  | 'meeting'
  | 'whatsapp'
  | 'other';

export type FollowUpFrequency = 'daily' | 'every_2_days' | 'weekly' | 'custom';
export type FollowUpTone =
  | 'friendly'
  | 'professional'
  | 'urgent'
  | 'escalation'
  | 'teams'
  | 'email';

export type ReportFormatType =
  | 'standup_5pt'
  | 'detailed_eod'
  | 'short_manager'
  | 'teams'
  | 'email';

export type AiRefineMode = 'professional' | 'concise' | 'grammar' | 'management';

export type CarryForwardMode = 'manual' | 'ask' | 'auto';
export type BlockedCarryMode = 'recommend_followup' | 'carry_forward' | 'keep_separate';

export type ActiveTab =
  | 'my-day'
  | 'calendar'
  | 'log'
  | 'projects'
  | 'follow-ups'
  | 'standup'
  | 'preferences';

export type LandingTab = 'my-day' | 'calendar' | 'log' | 'projects' | 'follow-ups' | 'standup';
export type CalendarMode = 'month' | 'week';

export interface JobEntry {
  // Original v1.0 core fields (100% backward compatible)
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD (original logged date / calendar anchor)
  usecase: string; // Point 1: Usecase / objective
  project: string; // Point 2: Project name
  update: string; // Point 3: Concise latest update
  updateHtml?: string;
  eta: string; // Point 4: Target completion YYYY-MM-DD (preserved on carry-forward)
  progress: number; // Point 5: 0..100 integer
  status: EntryStatus;
  createdAt?: string | number;
  updatedAt?: string | number;

  // Optional v2.0 productivity fields (absent on legacy records)
  priority?: TaskPriority;
  plannedDate?: string; // YYYY-MM-DD current scheduled working day
  originalLoggedDate?: string; // Preserved original log date
  completedAt?: string | number | null;
  completedDate?: string; // Local YYYY-MM-DD when marked completed
  nextAction?: string;
  estimatedMinutes?: number;
  remainingMinutes?: number;
  businessImpact?: string;
  carryForwardCount?: number;
  lastCarriedForwardAt?: string | number | null;
  excludeFromCarryForward?: boolean;
  backlog?: boolean;
}

export interface JobEntryDraft {
  date: string;
  usecase: string;
  project: string;
  update: string;
  updateHtml?: string;
  eta: string;
  progress: number;
  status: EntryStatus;
  priority?: TaskPriority;
  plannedDate?: string;
  nextAction?: string;
  estimatedMinutes?: number;
  remainingMinutes?: number;
  businessImpact?: string;
  excludeFromCarryForward?: boolean;
  backlog?: boolean;
}

export type ActivityEventType =
  | 'created'
  | 'progress_changed'
  | 'status_changed'
  | 'update_added'
  | 'eta_changed'
  | 'priority_changed'
  | 'carried_forward'
  | 'rescheduled'
  | 'blocker_added'
  | 'followup_recorded'
  | 'blocker_resolved'
  | 'completed'
  | 'reopened';

export interface TaskActivity {
  id: string;
  taskId: string;
  ownerId: string;
  eventType: ActivityEventType;
  previousValue?: string;
  newValue?: string;
  note?: string;
  activityDate: string; // Local YYYY-MM-DD
  operationId: string; // Idempotency guard
  createdAt: number;
}

export interface BlockerRecord {
  id: string;
  taskId: string;
  ownerId: string;
  title: string;
  blockerType: BlockerType;
  description: string;
  descriptionHtml?: string;
  waitingOn: string;
  organization?: string;
  blockedSince: string; // YYYY-MM-DD
  expectedResolutionDate?: string;
  nextFollowUpAt?: string; // YYYY-MM-DD or ISO datetime-local
  lastFollowUpAt?: string;
  followUpFrequency?: FollowUpFrequency;
  businessImpact?: string;
  nextAction?: string;
  escalationDate?: string;
  notes?: string;
  draftMessage?: string;
  status: 'open' | 'waiting_response' | 'resolved';
  resolvedAt?: number | null;
  resolutionNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FollowUpRecord {
  id: string;
  blockerId: string;
  taskId: string;
  ownerId: string;
  contact: string;
  channel: FollowUpChannel;
  scheduledAt?: string;
  recordedAt: string; // ISO string or datetime-local
  notes: string;
  response?: string;
  status: 'recorded' | 'waiting_response' | 'resolved';
  nextFollowUpAt?: string;
  createdAt: number;
}

export interface DailyPlan {
  id: string; // YYYY-MM-DD
  ownerId: string;
  localDate: string; // YYYY-MM-DD
  orderedPriorityTaskIds: string[];
  availableWorkingMinutes: number;
  plannedTaskIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface DailyReviewTaskSnapshot {
  taskId: string;
  usecase: string;
  project: string;
  status: EntryStatus;
  progress: number;
  morningProgress?: number;
  eta: string;
  update: string;
}

export interface DailyReview {
  id: string; // YYYY-MM-DD
  ownerId: string;
  reviewDate: string; // YYYY-MM-DD
  timezone: string;
  taskSnapshots: DailyReviewTaskSnapshot[];
  completedTaskIds: string[];
  unfinishedTaskIds: string[];
  blockerSummary: string[];
  carryForwardSelections: Record<string, string>; // taskId -> action
  nextWorkingDate: string;
  nextDayPriorities: string[];
  reportContent: string;
  reportFormat: ReportFormatType;
  reportVersion: number;
  reviewStatus: 'draft' | 'completed';
  createdAt: number;
  completedAt?: number | null;
  updatedAt: number;
}

export interface UserPreferences {
  defaultLandingPage: LandingTab;
  timezone: string;
  workingDays: number[]; // 0=Sun..6=Sat (default [1,2,3,4,5])
  availableWorkingHours: number; // default 8
  excludedDates: string[]; // YYYY-MM-DD holidays
  carryForwardMode: CarryForwardMode; // default 'ask'
  blockedCarryMode: BlockedCarryMode; // default 'recommend_followup'
  morningReviewTime: string; // HH:mm
  eveningReviewTime: string; // HH:mm
  browserNotificationsEnabled: boolean;
  aiEnabled: boolean;
  displayNameOverride?: string;
}

export interface InAppNotification {
  id: string;
  kind: 'followup_due' | 'followup_overdue' | 'blocker_aging' | 'escalation' | 'eta_soon' | 'evening_review';
  title: string;
  detail: string;
  taskId?: string;
  dateKey: string;
  severity: 'info' | 'warning' | 'urgent';
}

export interface ExtractedTaskPreview {
  tempId: string;
  selected: boolean;
  title: string;
  projectName: string;
  matchedProjectCandidates: string[];
  isNewProject: boolean;
  update: string;
  plannedDate: string;
  eta: string;
  priority: TaskPriority;
  status: EntryStatus;
  progress: number;
  estimatedMinutes?: number;
  nextAction?: string;
  waitingOn?: string;
  followUpAt?: string;
  needsClarification: boolean;
  clarificationQuestions: string[];
  duplicateWarning?: string;
}

export interface AiPlanSuggestion {
  orderedTaskIds: string[];
  rationale: string;
  perTaskNotes: Record<string, string>;
}

/**
 * Validation constants mirrored verbatim from firebase-blueprint.json & firestore.rules.
 */
export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  isoDatePattern: /^\d{4}-\d{2}-\d{2}$/,
  displayNameMaxLength: 80,
  usecaseMinLength: 1,
  usecaseMaxLength: 140,
  projectMinLength: 1,
  projectMaxLength: 64,
  updateMinLength: 1,
  updateMaxLength: 240,
  nextActionMaxLength: 180,
  businessImpactMaxLength: 180,
  noteMaxLength: 600,
  progressMin: 0,
  progressMax: 100,
} as const;

export const STATUS_META: Record<
  EntryStatus,
  { label: string; shortLabel: string; textClass: string; barClass: string; tintClass: string }
> = {
  planned: {
    label: 'Planned',
    shortLabel: 'Plan',
    textClass: 'text-label',
    barClass: 'status-planned',
    tintClass: 'bg-tint',
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'Active',
    textClass: 'text-emphasis',
    barClass: 'status-active',
    tintClass: 'bg-tint',
  },
  blocked: {
    label: 'Blocked',
    shortLabel: 'Blocked',
    textClass: 'text-label notice',
    barClass: 'status-blocked',
    tintClass: 'bg-tint',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Done',
    textClass: 'text-emphasis',
    barClass: 'status-done',
    tintClass: 'bg-tint',
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; rank: number; textClass: string }
> = {
  critical: { label: 'Critical', rank: 4, textClass: 'text-label notice' },
  high: { label: 'High', rank: 3, textClass: 'text-label notice' },
  medium: { label: 'Medium', rank: 2, textClass: 'text-label' },
  low: { label: 'Low', rank: 1, textClass: 'text-secondary' },
};

export const BLOCKER_TYPE_LABELS: Record<BlockerType, string> = {
  customer_dependency: 'Customer dependency',
  internal_team: 'Internal team dependency',
  approval_pending: 'Approval pending',
  technical_issue: 'Technical issue',
  access_required: 'Access required',
  information_required: 'Information required',
  vendor_dependency: 'Vendor dependency',
  other: 'Other',
};

export const CHANNEL_LABELS: Record<FollowUpChannel, string> = {
  email: 'Email',
  teams: 'Microsoft Teams',
  slack: 'Slack',
  phone: 'Phone',
  meeting: 'Meeting',
  whatsapp: 'WhatsApp',
  other: 'Other',
};

export const FOLLOWUP_TONE_LABELS: Record<FollowUpTone, string> = {
  friendly: 'Friendly reminder',
  professional: 'Professional follow-up',
  urgent: 'Urgent reminder',
  escalation: 'Escalation request',
  teams: 'Short Teams message',
  email: 'Formal email',
};

export const STATUS_ORDER: EntryStatus[] = ['in_progress', 'blocked', 'planned', 'completed'];
export const PRIORITY_ORDER: TaskPriority[] = ['critical', 'high', 'medium', 'low'];

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultLandingPage: 'my-day',
  timezone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC',
  workingDays: [1, 2, 3, 4, 5],
  availableWorkingHours: 8,
  excludedDates: [],
  carryForwardMode: 'ask',
  blockedCarryMode: 'recommend_followup',
  morningReviewTime: '09:00',
  eveningReviewTime: '17:30',
  browserNotificationsEnabled: false,
  aiEnabled: true,
};
