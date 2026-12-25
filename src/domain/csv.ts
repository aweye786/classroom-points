import { formatDay } from './dates';
import { weekSummary } from './totals';
import type { AppData, Group } from './types';

// Spreadsheet programs may run a text cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/;

export function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function weekCsv(data: AppData, group: Group, start: string): string {
  const summary = weekSummary(data, group, start);
  const header = [
    'Group',
    'Week starting',
    'Pupil',
    ...summary.days.map((day) => `${formatDay(day, { day: undefined, month: undefined })} ${day}`),
    'Points',
    'Positive awards',
    'Support notes',
  ];
  const rows = summary.rows.map((row) => [
    group.name,
    start,
    row.pupil.name,
    ...row.byDay,
    row.totals.points,
    row.totals.positives,
    row.totals.supports,
  ]);
  const total = [
    group.name,
    start,
    'Whole group',
    ...summary.byDay,
    summary.totals.points,
    summary.totals.positives,
    summary.totals.supports,
  ];
  return toCsv([header, ...rows, total]);
}
