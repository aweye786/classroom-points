import { describe, expect, it } from 'vitest';
import { addDays, isDayKey, toDayKey, weekDays, weekStart } from '../src/domain/dates';
import { entriesOnDay, weekSummary } from '../src/domain/totals';
import { award, run, sampleData } from './helpers';

describe('calendar days', () => {
  it('uses the local calendar day', () => {
    expect(toDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toDayKey(new Date(2026, 0, 6, 0, 0))).toBe('2026-01-06');
  });

  it('rejects dates that do not exist', () => {
    expect(isDayKey('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-29', '2026-13-01', '2026-1-1', '', '1969-12-31']) {
      expect(isDayKey(bad), bad).toBe(false);
    }
  });

  it('starts weeks on Monday, including across a year end', () => {
    expect(weekStart('2026-01-05')).toBe('2026-01-05'); // Monday
    expect(weekStart('2026-01-11')).toBe('2026-01-05'); // Sunday
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // Friday
  });

  it('adds days across the spring clock change without skipping one', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(weekDays('2026-03-23')).toHaveLength(7);
    expect(new Set(weekDays('2026-10-19')).size).toBe(7);
  });
});

describe('day and week summaries', () => {
  const data = run(sampleData(), [
    award(['p1', 'p2'], 'on-task', '2026-01-05'),
    award(['p1'], 'on-task', '2026-01-07'),
    award(['p1'], 'reminder', '2026-01-07'),
    { type: 'startNewWeek', groupId: 'g1', day: '2026-01-08' },
    award(['p2'], 'on-task', '2026-01-09'),
    award(['p1'], 'on-task', '2026-01-12'), // The following week.
  ]);

  it('lists the records for one day', () => {
    expect(entriesOnDay(data, 'g1', '2026-01-07')).toHaveLength(2);
    expect(entriesOnDay(data, 'other', '2026-01-07')).toEqual([]);
  });

  it('totals one calendar week by pupil and by day, regardless of resets', () => {
    const summary = weekSummary(data, data.groups[0]!, '2026-01-05');
    expect(summary.rows[0]!.byDay).toEqual([1, 0, 1, 0, 0, 0, 0]);
    expect(summary.rows[1]!.byDay).toEqual([1, 0, 0, 0, 1, 0, 0]);
    expect(summary.rows[0]!.totals).toEqual({ points: 2, positives: 2, supports: 1 });
    expect(summary.byDay).toEqual([2, 0, 1, 0, 1, 0, 0]);
    expect(summary.totals).toEqual({ points: 4, positives: 4, supports: 1 });
    expect(summary.hasWeekend).toBe(false);
  });

  it('notices weekend records', () => {
    const weekend = run(data, [award(['p1'], 'on-task', '2026-01-10')]);
    expect(weekSummary(weekend, weekend.groups[0]!, '2026-01-05').hasWeekend).toBe(true);
  });
});
