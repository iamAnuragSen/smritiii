import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMonthGridDays,
  getWeekDays,
  addDaysIso,
  isOverdueEta,
  shiftMonth,
} from './calendar';
import {
  alignStatusAndProgress,
  validateEntryDraft,
  isValidFirestorePayload,
  filterEntries,
  calculateDashboardStats,
  buildProjectSummaries,
  formatConciseBrief,
  entriesToCsv,
  createSampleEntries,
} from './entries';
import type { JobEntry } from '../types/jobEntry';

test('getMonthGridDays builds Monday-first rectangular grid covering entire month', () => {
  const cells = getMonthGridDays(2026, 11); // December 2026
  assert.ok(cells.length === 35 || cells.length === 42);
  // 2026-12-01 is a Tuesday, so Monday Nov 30 should be index 0
  assert.equal(cells[0].iso, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].iso, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);
  assert.ok(cells.some((c) => c.iso === '2026-12-31' && c.inCurrentMonth));
});

test('getWeekDays returns 7 consecutive days starting Monday', () => {
  const week = getWeekDays('2026-12-23'); // Wednesday
  assert.equal(week.length, 7);
  assert.equal(week[0].iso, '2026-12-21');
  assert.equal(week[6].iso, '2026-12-27');
});

test('shiftMonth rolls across year boundaries cleanly', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, monthIndex: 11 });
});

test('alignStatusAndProgress keeps completed and 100% strictly synchronized', () => {
  assert.deepEqual(alignStatusAndProgress('in_progress', 100), { status: 'completed', progress: 100 });
  assert.deepEqual(alignStatusAndProgress('completed', 40), { status: 'completed', progress: 100 });
  assert.deepEqual(alignStatusAndProgress('blocked', 140), { status: 'completed', progress: 100 });
  assert.deepEqual(alignStatusAndProgress('planned', -10), { status: 'planned', progress: 0 });
});

test('validateEntryDraft enforces blueprint bounds and required 5 points', () => {
  const emptyErrors = validateEntryDraft({
    date: 'bad',
    usecase: '   ',
    project: '',
    update: '',
    eta: '',
    progress: 120,
    status: 'in_progress',
  });
  assert.ok(emptyErrors.date);
  assert.ok(emptyErrors.usecase);
  assert.ok(emptyErrors.project);
  assert.ok(emptyErrors.update);
  assert.ok(emptyErrors.eta);
  assert.ok(emptyErrors.progress);

  const validErrors = validateEntryDraft({
    date: '2026-12-23',
    usecase: 'Optimize checkout latency',
    project: 'Payments Core',
    update: 'Enabled cache in staging',
    eta: '2026-12-25',
    progress: 75,
    status: 'in_progress',
  });
  assert.equal(Object.keys(validErrors).length, 0);
});

test('isValidFirestorePayload rejects Dirty Dozen invariant violations', () => {
  const base: JobEntry = {
    id: 'job_abc_123',
    ownerId: 'user_xyz',
    date: '2026-12-23',
    usecase: 'Fix webhook retry bug',
    project: 'Payments Core',
    update: 'Patched exponential backoff',
    eta: '2026-12-24',
    progress: 80,
    status: 'in_progress',
  };
  assert.equal(isValidFirestorePayload(base), true);
  assert.equal(isValidFirestorePayload({ ...base, id: 'bad$id!' }), false);
  assert.equal(isValidFirestorePayload({ ...base, usecase: 'x'.repeat(141) }), false);
  assert.equal(isValidFirestorePayload({ ...base, status: 'completed', progress: 40 }), false);
  assert.equal(isValidFirestorePayload({ ...base, status: 'in_progress', progress: 100 }), false);
});

test('filterEntries, stats, overdue check, and project rollup calculate accurately', () => {
  const today = '2026-12-23';
  const samples = createSampleEntries(today, 'local');
  const payments = filterEntries(samples, { project: 'Payments Core' });
  assert.equal(payments.length, 2);

  const blocked = filterEntries(samples, { status: 'blocked' });
  assert.equal(blocked.length, 1);

  const searchHits = filterEntries(samples, { search: 'redis' });
  assert.equal(searchHits.length, 1);

  const stats = calculateDashboardStats(samples, today);
  assert.equal(stats.total, 7);
  assert.equal(stats.completed, 3);
  assert.equal(stats.blocked, 1);
  assert.equal(stats.overdueCount, 0);

  assert.equal(isOverdueEta(addDaysIso(today, -1), 'in_progress', today), true);
  assert.equal(isOverdueEta(addDaysIso(today, -1), 'completed', today), false);

  const rollups = buildProjectSummaries(samples);
  assert.equal(rollups[0].project, 'Identity Platform'); // has blocked item so surfaces first
});

test('formatConciseBrief and entriesToCsv emit structured 5-point outputs', () => {
  const today = '2026-12-23';
  const entries = createSampleEntries(today, 'local').slice(0, 1);
  const plain = formatConciseBrief(entries, 'Daily Standup — Dec 23', 'plain');
  assert.match(plain, /Project: Payments Core/);
  assert.match(plain, /Update: Added Redis/);
  assert.match(plain, /ETA:/);
  assert.match(plain, /Progress: 75%/);

  const md = formatConciseBrief(entries, 'Daily Standup', 'markdown');
  assert.match(md, /\| Date \| Usecase \| Project \| Update \| ETA \| Progress \|/);

  const csv = entriesToCsv(entries);
  assert.match(csv, /"Payments Core"/);
  assert.match(csv, /"75"/);
});
