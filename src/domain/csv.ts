import { formatDay } from './dates';
import { weekSummary } from './totals';
import type { AppData, Group } from './types';

// Spreadsheet programs may run a text cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/;

/*
 * A spreadsheet that expects semicolons, tabs or bars between values does not
 * honour our quoting part way through a line, so it can start a cell in the
 * middle of a name. This finds each such place that would begin like a formula,
 * allowing for spaces and quote marks that an import might strip. Commas are not
 * listed: a program splitting on commas reads our quoting correctly.
 */
const FORMULA_AFTER_SEPARATOR = /[;\t|\r\n](?=[\s"]*[=+\-@＝＋－＠])/g;

export function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  // The apostrophe goes straight after the separator, so the new cell starts with it.
  let safe = value.replace(FORMULA_AFTER_SEPARATOR, "$&'");
  if (FORMULA_START.test(value)) safe = `'${safe}`;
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
