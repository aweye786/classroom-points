import { describe, expect, it } from 'vitest';
import { initialData } from '../src/domain/initial';
import { LIMITS } from '../src/domain/limits';
import { reduce } from '../src/domain/reducer';
import { cleanText, looksLikeFullName, splitNames } from '../src/domain/text';
import { currentEntries, sumEntries, totalsByPupil } from '../src/domain/totals';
import { award, DAY, run, sampleData } from './helpers';

const points = (data: ReturnType<typeof sampleData>, pupilId: string) =>
  totalsByPupil(currentEntries(data, data.groups[0]!)).get(pupilId)?.points ?? 0;

describe('text tidying', () => {
  it('trims, collapses spaces and removes control and direction characters', () => {
    expect(cleanText('  Pupil\n\t A \u202E ', 30)).toBe('Pupil A');
  });

  it('removes the Arabic letter mark along with the other direction marks', () => {
    expect(cleanText('\u061CPupil\u061C', 30)).toBe('Pupil');
  });

  it.each([
    '\u200D',
    '\u200C\u2060',
    '\u00AD \u034F',
    '\u3164',
    '\u115F\u1160\uFFA0',
    '\u2800\u2800',
    '\uFE0F',
    '\u{E0041}',
    '\u061C',
  ])('treats %j, which shows nothing, as blank', (input) => {
    expect(cleanText(input, 30)).toBe('');
  });

  it('keeps invisible characters that shape visible text', () => {
    for (const name of ['می\u200Cخواهم', '👩\u200D🏫', '❤\uFE0F']) {
      expect(cleanText(name, 30)).toBe(name);
    }
  });

  it('limits length by characters without splitting an emoji', () => {
    expect(cleanText('ab😀cd', 3)).toBe('ab😀');
  });

  it('is stable when run twice', () => {
    const once = cleanText(`e\u0301 ${'x'.repeat(40)}`, 10);
    expect(cleanText(once, 10)).toBe(once);
  });

  it('splits a pasted list and spots likely full names', () => {
    expect(splitNames('Pupil A, Pupil B\n\nPupil C;', 30)).toEqual([
      'Pupil A',
      'Pupil B',
      'Pupil C',
    ]);
    expect(looksLikeFullName('Example Surname')).toBe(true);
    expect(looksLikeFullName('Pupil A')).toBe(false);
    expect(looksLikeFullName('Sam')).toBe(false);
  });
});

describe('groups and pupils', () => {
  it('starts with behaviours but no groups, pupils or records', () => {
    const data = initialData();
    expect(data.groups).toEqual([]);
    expect(data.entries).toEqual([]);
    expect(data.behaviours.filter((b) => b.kind === 'support').map((b) => b.points)).toEqual([0, 0]);
  });

  it('adds and renames, ignoring blank names', () => {
    let data = sampleData();
    data = run(data, [{ type: 'renamePupil', groupId: 'g1', pupilId: 'p1', name: ' Pupil Z ' }]);
    expect(data.groups[0]!.pupils[0]!.name).toBe('Pupil Z');
    expect(reduce(data, { type: 'renamePupil', groupId: 'g1', pupilId: 'p1', name: '  ' })).toBe(
      data,
    );
    expect(reduce(data, { type: 'renameGroup', groupId: 'g1', name: '' })).toBe(data);
  });

  it('deletes a removed pupil’s records', () => {
    let data = run(sampleData(), [award(['p1', 'p2'])]);
    data = reduce(data, { type: 'removePupil', groupId: 'g1', pupilId: 'p1' });
    expect(data.groups[0]!.pupils.map((p) => p.id)).toEqual(['p2']);
    expect(data.entries.map((e) => e.pupilId)).toEqual(['p2']);
  });

  it('deletes a removed group’s records', () => {
    let data = run(sampleData(), [award(['p1'])]);
    data = reduce(data, { type: 'removeGroup', groupId: 'g1' });
    expect(data.groups).toEqual([]);
    expect(data.entries).toEqual([]);
  });

  it('will not go over the pupil or group limits', () => {
    const many = Array.from({ length: LIMITS.pupilsPerGroup + 5 }, (_, i) => ({
      id: `x${i}`,
      name: `Pupil ${i}`,
    }));
    const data = reduce(sampleData(), { type: 'addPupils', groupId: 'g1', pupils: many });
    expect(data.groups[0]!.pupils).toHaveLength(LIMITS.pupilsPerGroup);

    let groups = initialData();
    for (let i = 0; i < LIMITS.groups + 3; i += 1) {
      groups = reduce(groups, { type: 'addGroup', id: `g${i}`, name: 'Group', day: DAY });
    }
    expect(groups.groups).toHaveLength(LIMITS.groups);
  });
});

describe('awards and behaviours', () => {
  it('gives points to one or several pupils', () => {
    const data = run(sampleData(), [award(['p1']), award(['p1', 'p2'])]);
    expect(points(data, 'p1')).toBe(2);
    expect(points(data, 'p2')).toBe(1);
    expect(sumEntries(data.entries).points).toBe(3);
  });

  it('records a support note without taking points by default', () => {
    const data = run(sampleData(), [award(['p1']), award(['p1'], 'reminder')]);
    expect(points(data, 'p1')).toBe(1);
    expect(sumEntries(data.entries)).toEqual({ points: 1, positives: 1, supports: 1 });
  });

  it('takes points for a support note only when configured', () => {
    const data = run(sampleData(), [
      { type: 'updateBehaviour', behaviourId: 'reminder', label: 'Needed a reminder', points: -2 },
      award(['p1'], 'reminder'),
    ]);
    expect(points(data, 'p1')).toBe(-2);
  });

  it('keeps points within range for each kind', () => {
    const data = run(initialData(), [
      { type: 'addBehaviour', id: 'big', label: 'Big', kind: 'positive', points: 999 },
      { type: 'addBehaviour', id: 'odd', label: 'Odd', kind: 'support', points: 4 },
      { type: 'addBehaviour', id: 'nan', label: 'Nan', kind: 'positive', points: NaN },
    ]);
    const get = (id: string) => data.behaviours.find((b) => b.id === id)!.points;
    expect([get('big'), get('odd'), get('nan')]).toEqual([10, 0, 1]);
  });

  it('does not rewrite history when a behaviour is changed or removed', () => {
    const data = run(sampleData(), [
      award(['p1']),
      { type: 'updateBehaviour', behaviourId: 'on-task', label: 'Focused', points: 5 },
      { type: 'removeBehaviour', behaviourId: 'on-task' },
    ]);
    expect(data.entries[0]).toMatchObject({ label: 'On task', points: 1 });
  });

  it('ignores awards for unknown pupils, groups or behaviours', () => {
    const data = sampleData();
    expect(reduce(data, award(['nobody']))).toBe(data);
    expect(reduce(data, award(['p1'], 'missing'))).toBe(data);
    expect(reduce(data, { ...award(['p1']), groupId: 'missing' } as never)).toBe(data);
  });

  it('removes a single record', () => {
    const data = run(sampleData(), [award(['p1', 'p2'])]);
    const next = reduce(data, { type: 'removeEntry', entryId: data.entries[0]!.id });
    expect(next.entries.map((e) => e.pupilId)).toEqual(['p2']);
  });
});

describe('new week', () => {
  it('sets current scores to zero and keeps the history', () => {
    let data = run(sampleData(), [award(['p1']), award(['p1'])]);
    data = reduce(data, { type: 'startNewWeek', groupId: 'g1', day: '2026-01-12' });
    expect(points(data, 'p1')).toBe(0);
    expect(data.entries).toHaveLength(2);
    expect(data.groups[0]).toMatchObject({ period: 2, periodStartDay: '2026-01-12' });

    data = run(data, [award(['p1'], 'on-task', '2026-01-12')]);
    expect(points(data, 'p1')).toBe(1);
  });
});
