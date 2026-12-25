import { weekDays } from './dates';
import type { AppData, Entry, Group, Pupil } from './types';

export interface Totals {
  points: number;
  /** Number of positive awards. */
  positives: number;
  /** Number of support notes. */
  supports: number;
}

export function sumEntries(entries: readonly Entry[]): Totals {
  const totals: Totals = { points: 0, positives: 0, supports: 0 };
  for (const entry of entries) addTo(totals, entry);
  return totals;
}

function addTo(totals: Totals, entry: Entry): void {
  totals.points += entry.points;
  if (entry.kind === 'positive') totals.positives += 1;
  else totals.supports += 1;
}

/** Totals for each pupil who has at least one of the given entries. */
export function totalsByPupil(entries: readonly Entry[]): Map<string, Totals> {
  const byPupil = new Map<string, Totals>();
  for (const entry of entries) {
    let totals = byPupil.get(entry.pupilId);
    if (!totals) {
      totals = { points: 0, positives: 0, supports: 0 };
      byPupil.set(entry.pupilId, totals);
    }
    addTo(totals, entry);
  }
  return byPupil;
}

/** Entries that count towards a group's current scores (since the last new week). */
export function currentEntries(data: AppData, group: Group): Entry[] {
  return data.entries.filter((e) => e.groupId === group.id && e.period === group.period);
}

export function entriesOnDay(data: AppData, groupId: string, day: string): Entry[] {
  return data.entries.filter((e) => e.groupId === groupId && e.day === day);
}

export interface WeekRow {
  pupil: Pupil;
  /** Points for Monday to Sunday. */
  byDay: number[];
  totals: Totals;
}

export interface WeekSummary {
  days: string[];
  rows: WeekRow[];
  byDay: number[];
  totals: Totals;
  /** True if anything was recorded on the Saturday or Sunday. */
  hasWeekend: boolean;
}

/** A calendar week of history. Starting a new week does not affect it. */
export function weekSummary(data: AppData, group: Group, start: string): WeekSummary {
  const days = weekDays(start);
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const entries = data.entries.filter((e) => e.groupId === group.id && dayIndex.has(e.day));
  const byPupil = totalsByPupil(entries);

  const rows: WeekRow[] = group.pupils.map((pupil) => ({
    pupil,
    byDay: days.map(() => 0),
    totals: byPupil.get(pupil.id) ?? { points: 0, positives: 0, supports: 0 },
  }));
  const rowByPupil = new Map(rows.map((row) => [row.pupil.id, row]));
  const byDay = days.map(() => 0);

  for (const entry of entries) {
    const index = dayIndex.get(entry.day)!;
    const row = rowByPupil.get(entry.pupilId);
    if (row) row.byDay[index] = (row.byDay[index] ?? 0) + entry.points;
    byDay[index] = (byDay[index] ?? 0) + entry.points;
  }

  return {
    days,
    rows,
    byDay,
    totals: sumEntries(entries),
    hasWeekend: entries.some((e) => dayIndex.get(e.day)! >= 5),
  };
}
