import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apply, createHistory, undo } from '../src/domain/history';
import { initialData } from '../src/domain/initial';
import { LIMITS } from '../src/domain/limits';
import type { Action } from '../src/domain/reducer';
import { parseTransfer, serialise } from '../src/domain/transfer';
import { award, run, sampleData } from './helpers';

const NOW = new Date('2026-01-05T10:00:00.000Z');
const good = () => run(sampleData(), [award(['p1', 'p2']), award(['p1'], 'reminder')]);

/** Export good data, let the test damage it, and return the error message. */
function errorAfter(damage: (file: any) => void): string {
  const file = JSON.parse(serialise(good(), NOW));
  damage(file);
  const result = parseTransfer(JSON.stringify(file));
  return result.ok ? '' : result.error;
}

describe('import and export', () => {
  it('round-trips exactly', () => {
    const data = good();
    expect(parseTransfer(serialise(data, NOW))).toEqual({ ok: true, data });
    const empty = initialData();
    expect(parseTransfer(serialise(empty, NOW))).toEqual({ ok: true, data: empty });
  });

  it.each(['', 'not json', '[]', 'null', '42', '"text"', '{}'])('rejects %j', (source) => {
    expect(parseTransfer(source).ok).toBe(false);
  });

  const damage: [string, (file: any) => void][] = [
    ['another app', (f) => (f.app = 'something-else')],
    ['a newer version', (f) => (f.version = 2)],
    ['a bad export time', (f) => (f.exportedAt = 'yesterday')],
    ['an extra top-level field', (f) => (f.extra = 1)],
    ['a missing list', (f) => delete f.data.entries],
    ['an extra pupil field', (f) => (f.data.groups[0].pupils[0].surname = 'X')],
    ['a list that is not a list', (f) => (f.data.groups = {})],
    ['a number for a name', (f) => (f.data.groups[0].pupils[0].name = 7)],
    ['an empty name', (f) => (f.data.groups[0].name = '')],
    ['a name that is too long', (f) => (f.data.groups[0].name = 'x'.repeat(31))],
    ['untidy spaces', (f) => (f.data.groups[0].name = ' padded ')],
    ['a control character', (f) => (f.data.behaviours[0].label = 'a\u0000b')],
    ['a bad ID', (f) => (f.data.groups[0].id = 'no spaces allowed')],
    ['a repeated pupil ID', (f) => (f.data.groups[0].pupils[1].id = 'p1')],
    ['a repeated record ID', (f) => (f.data.entries[1].id = f.data.entries[0].id)],
    ['a record for an unknown pupil', (f) => (f.data.entries[0].pupilId = 'ghost')],
    ['a record for an unknown group', (f) => (f.data.entries[0].groupId = 'ghost')],
    ['a record from the future period', (f) => (f.data.entries[0].period = 2)],
    ['an unknown kind', (f) => (f.data.behaviours[0].kind = 'negative')],
    ['too many points', (f) => (f.data.entries[0].points = 11)],
    ['a fraction of a point', (f) => (f.data.entries[0].points = 1.5)],
    ['points as text', (f) => (f.data.entries[0].points = '1')],
    ['a support note that adds points', (f) => (f.data.behaviours[4].points = 1)],
    ['a positive that takes points', (f) => (f.data.behaviours[0].points = -1)],
    ['an impossible day', (f) => (f.data.entries[0].day = '2026-02-30')],
    ['a loose timestamp', (f) => (f.data.entries[0].at = '2026-01-05')],
    [
      'too many behaviours',
      (f) =>
        (f.data.behaviours = Array.from({ length: LIMITS.behaviours + 1 }, (_, i) => ({
          ...f.data.behaviours[0],
          id: `b${i}`,
        }))),
    ],
  ];

  it.each(damage)('rejects %s', (_name, change) => {
    expect(errorAfter(change)).not.toBe('');
  });

  it('says where the problem is', () => {
    expect(errorAfter((f) => (f.data.entries[2].points = 99))).toBe(
      'data.entries[2].points should be a whole number from -5 to 0.',
    );
  });

  it('rejects a __proto__ field without changing any prototype', () => {
    const source = serialise(good(), NOW).replace('"data":{', '"data":{"__proto__":{"x":1},');
    expect(parseTransfer(source).ok).toBe(false);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('rejects a file that is too big before reading it', () => {
    const result = parseTransfer(' '.repeat(LIMITS.importCharacters + 1));
    expect(result).toEqual({ ok: false, error: 'The file is too big.' });
  });

  it('accepts markup as plain text, unchanged', () => {
    const data = run(sampleData(), [
      { type: 'renamePupil', groupId: 'g1', pupilId: 'p1', name: '<img src=x onerror=1>' },
    ]);
    const result = parseTransfer(serialise(data, NOW));
    expect(result.ok && result.data.groups[0]!.pupils[0]!.name).toBe('<img src=x onerror=1>');
  });

  it('can be undone after an import', () => {
    const before = createHistory(good());
    const after = apply(before, { type: 'replaceAll', data: initialData() });
    expect(undo(after)!.history.present).toBe(before.present);
  });
});

describe('data saved by earlier versions', () => {
  // Earlier versions accepted names holding U+061C, or nothing but invisible characters.
  function oldFile(): string {
    const file = JSON.parse(serialise(good(), NOW));
    file.data.groups[0].name = '\u200D';
    file.data.groups[0].pupils[0].name = 'Pupil\u061CA';
    file.data.groups[0].pupils[1].name = '\u061C';
    file.data.behaviours[0].label = '\u3164';
    file.data.entries[0].label = '\u2800';
    return JSON.stringify(file);
  }

  it('still loads, with those names made visible', () => {
    const result = parseTransfer(oldFile());
    if (!result.ok) throw new Error(result.error);
    const [group] = result.data.groups;
    expect(group!.name).toBe('Unnamed group');
    expect(group!.pupils.map((p) => p.name)).toEqual(['Pupil A', 'Unnamed pupil']);
    expect(result.data.behaviours[0]!.label).toBe('Unnamed behaviour');
    expect(result.data.entries[0]!.label).toBe('Unnamed behaviour');
    expect(result.data.entries).toHaveLength(good().entries.length);
    expect(parseTransfer(serialise(result.data, NOW))).toEqual(result);
  });

  it('still refuses what no version could have saved', () => {
    expect(errorAfter((f) => (f.data.groups[0].name = 'a\u200Bb'))).not.toBe('');
    expect(errorAfter((f) => (f.data.groups[0].name = ' \u061C'))).not.toBe('');
  });
});

describe('everything the app can produce can be loaded again', () => {
  // A repeatable random sequence, so that a failure can be reproduced.
  function random(seed: number) {
    return (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
  }

  it.each([1, 2, 3, 4, 5])('random actions, seed %i', (seed) => {
    const next = random(seed * 7919);
    const words = ['', '\u200D', 'Pupil', '=x', '<b>', 'é', '😀'.repeat(50), 'a\nb\u061Cc', '-0'];
    const word = () => words[next(words.length)]!;
    const ids = ['a', 'b', 'c'];
    const id = () => ids[next(ids.length)]!;
    const days = ['2026-01-05', '2026-02-28', 'nonsense'];
    const actions: (() => Action)[] = [
      () => ({ type: 'addGroup', id: id(), name: word(), day: days[next(3)]! }),
      () => ({ type: 'renameGroup', groupId: id(), name: word() }),
      () => ({ type: 'removeGroup', groupId: id() }),
      () => ({ type: 'addPupils', groupId: id(), pupils: [{ id: id(), name: word() }] }),
      () => ({ type: 'renamePupil', groupId: id(), pupilId: id(), name: word() }),
      () => ({ type: 'removePupil', groupId: id(), pupilId: id() }),
      () => ({
        type: 'addBehaviour',
        id: id(),
        label: word(),
        kind: next(2) ? 'positive' : 'support',
        points: next(40) - 20,
      }),
      () => ({ type: 'updateBehaviour', behaviourId: id(), label: word(), points: -0 }),
      () => ({ type: 'removeBehaviour', behaviourId: id() }),
      () => ({
        type: 'award',
        groupId: id(),
        behaviourId: next(2) ? id() : 'reminder',
        awards: [{ pupilId: id(), entryId: `e${next(1_000_000_000)}` }],
        day: days[next(3)]!,
        at: NOW.toISOString(),
      }),
      () => ({ type: 'startNewWeek', groupId: id(), day: days[next(3)]! }),
    ];

    // Pick the actions that build things up (add a group, add pupils, award) more often than the
    // rest. With equal odds, groups and pupils are removed before anything is recorded.
    const builders = [actions[0]!, actions[3]!, actions[9]!, actions[9]!];
    const pool = [...actions, ...Array.from({ length: 6 }, () => builders).flat()];

    let history = createHistory(initialData());
    let recorded = 0;
    for (let step = 0; step < 600; step += 1) {
      const before = history.present.entries.length;
      history = apply(history, pool[next(pool.length)]!());
      recorded += Math.max(0, history.present.entries.length - before);
      const result = parseTransfer(serialise(history.present, NOW));
      expect(result).toEqual({ ok: true, data: history.present });
    }
    // Without plenty of records, the checks on them above would prove very little.
    expect(recorded).toBeGreaterThan(30);
  });
});

describe('the README', () => {
  it('shows an example backup that the app accepts', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const example = /```json\n([\s\S]*?)```/.exec(readme)![1]!;
    expect(parseTransfer(example)).toMatchObject({ ok: true });
  });
});
