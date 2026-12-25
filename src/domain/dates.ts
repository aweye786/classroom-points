/*
 * Calendar days are handled as "YYYY-MM-DD" strings. Arithmetic is done in UTC
 * so that daylight saving changes can never skip or repeat a day.
 */

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number): string => String(n).padStart(2, '0');

/** The calendar day of a moment, as seen on this device's clock. */
export function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toUtc(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, date!));
}

function fromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isDayKey(value: string): boolean {
  const match = DAY_PATTERN.exec(value);
  if (!match || Number(match[1]) < 1970) return false;
  return fromUtc(toUtc(value)) === value;
}

export function addDays(day: string, amount: number): string {
  const date = toUtc(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return fromUtc(date);
}

/** The Monday of the week containing the given day. */
export function weekStart(day: string): string {
  const weekday = toUtc(day).getUTCDay(); // 0 is Sunday
  return addDays(day, -((weekday + 6) % 7));
}

export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...options,
    timeZone: 'UTC',
  }).format(toUtc(day));
}

export function formatTime(isoTimestamp: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(isoTimestamp),
  );
}
