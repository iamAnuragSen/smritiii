import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PREFERENCES,
  type BlockerRecord,
  type JobEntry,
} from '../types/jobEntry.ts';
import { getNextWorkingDay, isWorkingDay } from './calendar.ts';
import {
  buildInAppNotifications,
  calculateMyDayMetrics,
  calculateWorkload,
  generateFollowUpTemplate,
  generateFormattedReport,
  getCarryForwardCandidates,
  getEffectivePlannedDate,
  getOriginalLoggedDate,
  getTopThreePriorities,
  groupFollowUps,
  matchProjectName,
  parseQuickCaptureLocal,
} from './v2Logic.ts';

const baseEntry = (overrides: Partial<JobEntry>): JobEntry => ({
  id: 't1',
  ownerId: 'local',
  date: '2026-12-23',
  usecase: 'Prepare migration brief',
  project: 'Core Platform',
  update: 'Drafting section two',
  eta: '2026-12-23',
  progress: 50,
  status: 'in_progress',
  ...overrides,
});

const baseBlocker = (overrides: Partial<BlockerRecord>): BlockerRecord => ({
  id: 'b1',
  taskId: 't1',
  ownerId: 'local',
  title: 'Waiting on approval',
  blockerType: 'approval_pending',
  description: 'Need security sign-off',
  waitingOn: 'Security Team',
  blockedSince: '2026-12-19',
  status: 'open',
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

test('working day helpers skip weekends and excluded dates', () => {
  const friday = '2026-12-18';
  assert.equal(isWorkingDay('2026-12-19', [1, 2, 3, 4, 5], []), false);
  assert.equal(getNextWorkingDay(friday, [1, 2, 3, 4, 5], []), '2026-12-21');
  // Exclude Monday holiday -> jumps to Tuesday
  assert.equal(getNextWorkingDay(friday, [1, 2, 3, 4, 5], ['2026-12-21']), '2026-12-22');
});

test('Top 3 scoring ranks pinned first, excludes completed and unpinned blocked without due follow-up', () => {
  const entries: JobEntry[] = [
    baseEntry({ id: 'done', status: 'completed', progress: 100, priority: 'critical', eta: '2026-12-20' }),
    baseEntry({ id: 'blocked_no_fu', status: 'blocked', priority: 'critical', eta: '2026-12-20' }),
    baseEntry({ id: 'overdue_high', priority: 'high', eta: '2026-12-21' }),
    baseEntry({ id: 'pinned_low', priority: 'low', eta: '2026-12-30' }),
    baseEntry({ id: 'due_today_crit', priority: 'critical', eta: '2026-12-23' }),
    baseEntry({ id: 'future_med', priority: 'medium', eta: '2026-12-28' }),
  ];
  const top3 = getTopThreePriorities(entries, '2026-12-23', DEFAULT_PREFERENCES, {}, ['pinned_low']);
  assert.deepEqual(
    top3.map((r) => r.entry.id),
    ['pinned_low', 'due_today_crit', 'overdue_high']
  );
  assert.equal(top3[0].isPinned, true);
  assert.ok(top3[1].reasons.includes('due today'));
});

test('workload calculation does not treat missing estimates as zero and detects overload', () => {
  const entries: JobEntry[] = [
    baseEntry({ id: 'a', estimatedMinutes: 240 }),
    baseEntry({ id: 'b', estimatedMinutes: 300 }),
    baseEntry({ id: 'c' }), // missing estimate
    baseEntry({ id: 'd', status: 'completed', progress: 100, estimatedMinutes: 180 }),
  ];
  const wl = calculateWorkload(entries, 8);
  assert.equal(wl.plannedMinutes, 540);
  assert.equal(wl.availableMinutes, 480);
  assert.equal(wl.missingEstimateCount, 1);
  assert.equal(wl.estimatedTaskCount, 2);
  assert.equal(wl.status, 'overloaded');
});

test('carry-forward candidates exclude completed, future, backlog, and excluded tasks and preserve dates', () => {
  const entries: JobEntry[] = [
    baseEntry({ id: 'yesterday', date: '2026-12-22', eta: '2026-12-24', status: 'in_progress' }),
    baseEntry({ id: 'done', date: '2026-12-20', status: 'completed', progress: 100 }),
    baseEntry({ id: 'future', date: '2026-12-25', status: 'planned' }),
    baseEntry({ id: 'backlog', date: '2026-12-20', backlog: true }),
    baseEntry({ id: 'excluded', date: '2026-12-20', excludeFromCarryForward: true }),
  ];
  const candidates = getCarryForwardCandidates(entries, '2026-12-23');
  assert.deepEqual(candidates.map((c) => c.id), ['yesterday']);
  assert.equal(getEffectivePlannedDate(candidates[0]), '2026-12-22');
  assert.equal(getOriginalLoggedDate(candidates[0]), '2026-12-22');
  assert.equal(candidates[0].eta, '2026-12-24');
});

test('follow-up grouping and notifications omit resolved blockers', () => {
  const blockers: BlockerRecord[] = [
    baseBlocker({ id: 'overdue', nextFollowUpAt: '2026-12-21' }),
    baseBlocker({ id: 'due_today', nextFollowUpAt: '2026-12-23' }),
    baseBlocker({ id: 'resolved', status: 'resolved', nextFollowUpAt: '2026-12-20', resolvedAt: 100 }),
  ];
  const groups = groupFollowUps(blockers, '2026-12-23');
  assert.equal(groups.overdue.length, 1);
  assert.equal(groups.dueToday.length, 1);
  assert.equal(groups.resolved.length, 1);

  const notifs = buildInAppNotifications([], blockers, '2026-12-23', new Set());
  assert.equal(notifs.some((n) => n.id.includes('resolved')), false);
  assert.ok(notifs.some((n) => n.kind === 'followup_overdue'));
  assert.ok(notifs.some((n) => n.kind === 'followup_due'));
});

test('project matching avoids silent duplicates and flags ambiguous matches', () => {
  const projects = ['Core Platform', 'Identity Platform', 'Customer Portal'];
  assert.deepEqual(matchProjectName('core platform', projects), {
    matched: 'Core Platform',
    candidates: ['Core Platform'],
    isNew: false,
  });
  const ambig = matchProjectName('Platform', projects);
  assert.equal(ambig.isNew, false);
  assert.ok(ambig.candidates.length >= 2);
  const fresh = matchProjectName('Billing Engine', projects);
  assert.equal(fresh.isNew, true);
});

test('local quick capture parser extracts multiple lines, percentages, priority, effort, and dates', () => {
  const parsed = parseQuickCaptureLocal(
    'Prepare urgent deck under Core Platform ETA tomorrow 50% 2h\nWaiting on vendor access for SSO blocked',
    '2026-12-23',
    ['Core Platform'],
    []
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].projectName, 'Core Platform');
  assert.equal(parsed[0].priority, 'critical');
  assert.equal(parsed[0].progress, 50);
  assert.equal(parsed[0].estimatedMinutes, 120);
  assert.equal(parsed[0].eta, '2026-12-24');
  assert.equal(parsed[1].status, 'blocked');
  assert.ok(parsed[1].waitingOn);
});

test('follow-up template and multi-format reports produce clean grounded output', () => {
  const msg = generateFollowUpTemplate({
    tone: 'teams',
    taskTitle: 'SSO cutover',
    project: 'Identity Platform',
    blockerReason: 'cert rotation',
    waitingOn: 'Alex',
    eta: '2026-12-24',
  });
  assert.ok(msg.includes('Alex'));
  assert.ok(msg.includes('SSO cutover'));

  const metrics = calculateMyDayMetrics([baseEntry({ id: 'x', status: 'in_progress' })], [], '2026-12-23');
  assert.equal(metrics.todaysTasks, 1);

  const report = generateFormattedReport({
    format: 'standup_5pt',
    reviewDate: '2026-12-23',
    nextWorkingDate: '2026-12-24',
    completed: [baseEntry({ id: 'c1', status: 'completed', progress: 100 })],
    inProgress: [],
    blocked: [],
    followUps: [],
    tomorrowPlan: [],
    markdown: true,
  });
  assert.ok(report.includes('| Usecase | Project | Update | ETA | Progress |'));
  assert.ok(report.includes('100% (Completed)'));
});
