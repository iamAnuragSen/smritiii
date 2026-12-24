const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FULL_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function getTodayIso(): string {
  return formatIsoDate(new Date());
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return formatIsoDate(d);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso).getTime();
  const b = parseIsoDate(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function isWorkingDay(
  iso: string,
  workingDays: number[] = [1, 2, 3, 4, 5],
  excludedDates: string[] = []
): boolean {
  const dateKey = iso.slice(0, 10);
  if (excludedDates.includes(dateKey)) return false;
  const dow = parseIsoDate(dateKey).getDay();
  return workingDays.length > 0 ? workingDays.includes(dow) : true;
}

export function getNextWorkingDay(
  fromIso: string,
  workingDays: number[] = [1, 2, 3, 4, 5],
  excludedDates: string[] = []
): string {
  let cursor = addDaysIso(fromIso.slice(0, 10), 1);
  for (let i = 0; i < 31; i++) {
    if (isWorkingDay(cursor, workingDays, excludedDates)) return cursor;
    cursor = addDaysIso(cursor, 1);
  }
  return addDaysIso(fromIso.slice(0, 10), 1);
}

export function getPreviousWorkingDay(
  fromIso: string,
  workingDays: number[] = [1, 2, 3, 4, 5],
  excludedDates: string[] = []
): string {
  let cursor = addDaysIso(fromIso.slice(0, 10), -1);
  for (let i = 0; i < 31; i++) {
    if (isWorkingDay(cursor, workingDays, excludedDates)) return cursor;
    cursor = addDaysIso(cursor, -1);
  }
  return addDaysIso(fromIso.slice(0, 10), -1);
}

export function formatMinutes(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number } {
  const next = new Date(year, monthIndex + delta, 1, 12, 0, 0, 0);
  return { year: next.getFullYear(), monthIndex: next.getMonth() };
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const d = parseIsoDate(iso);
  return `${SHORT_MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

export function formatDateTimeLabel(val?: string): string {
  if (!val) return 'Not scheduled';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return formatShortDate(val);
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  const datePart = `${SHORT_MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart}, ${timePart}`;
}

export function formatFullDayHeading(iso: string): string {
  const d = parseIsoDate(iso);
  return `${FULL_WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}

export function formatReadableDate(iso: string, todayIso?: string): string {
  const d = parseIsoDate(iso);
  const weekday = FULL_WEEKDAYS[d.getDay()];
  const month = SHORT_MONTH_NAMES[d.getMonth()];
  const base = `${weekday}, ${month} ${d.getDate()}`;
  if (todayIso && iso === todayIso) return `Today · ${month} ${d.getDate()}`;
  if (todayIso && iso === addDaysIso(todayIso, -1)) return `Yesterday · ${month} ${d.getDate()}`;
  if (todayIso && iso === addDaysIso(todayIso, 1)) return `Tomorrow · ${month} ${d.getDate()}`;
  return base;
}

export function formatEtaLabel(etaIso: string, todayIso: string): string {
  if (!etaIso) return '—';
  if (etaIso === todayIso) return 'Today';
  if (etaIso === addDaysIso(todayIso, 1)) return 'Tomorrow';
  return formatShortDate(etaIso);
}

export function isOverdueEta(etaIso: string, status: string, todayIso: string): boolean {
  if (status === 'completed' || !etaIso) return false;
  return etaIso < todayIso;
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isWeekend: boolean;
}

export function getMonthGridDays(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, monthIndex, 1 - startOffset + i, 12, 0, 0, 0);
    const dayOfWeek = cellDate.getDay();
    cells.push({
      iso: formatIsoDate(cellDate),
      day: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
  }
  return cells;
}

export function getWeekDays(anchorIso: string): CalendarCell[] {
  const anchor = parseIsoDate(anchorIso);
  const offsetFromMonday = (anchor.getDay() + 6) % 7;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - offsetFromMonday);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 7; i++) {
    const cellDate = new Date(monday);
    cellDate.setDate(monday.getDate() + i);
    const dayOfWeek = cellDate.getDay();
    cells.push({
      iso: formatIsoDate(cellDate),
      day: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === anchor.getMonth(),
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
  }
  return cells;
}

export function getWeekdayLabels(): string[] {
  return SHORT_WEEKDAYS;
}

export function isDateInMonth(iso: string, year: number, monthIndex: number): boolean {
  return iso.startsWith(getMonthKey(year, monthIndex));
}
