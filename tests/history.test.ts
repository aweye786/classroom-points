import { describe, expect, it } from 'vitest';
import { apply, createHistory, undo, UNDO_STEPS } from '../src/domain/history';
import { award, sampleData } from './helpers';

describe('undo', () => {
  it('has nothing to undo at the start', () => {
    expect(undo(createHistory(sampleData()))).toBeNull();
  });

  it('reverses the last award and describes it', () => {
    const start = createHistory(sampleData());
    const after = apply(start, award(['p1']));
    const result = undo(after)!;
    expect(result.history.present).toEqual(start.present);
    expect(result.description).toBe('On task for Pupil A');
  });

  it('treats an award to several pupils as one step', () => {
    const start = createHistory(sampleData());
    const result = undo(apply(start, award(['p1', 'p2'])))!;
    expect(result.history.present.entries).toEqual([]);
    expect(result.history.past).toEqual([]);
    expect(result.description).toBe('On task for 2 pupils');
  });

  it('brings back a removed pupil with their records', () => {
    const before = apply(createHistory(sampleData()), award(['p1']));
    const removed = apply(before, { type: 'removePupil', groupId: 'g1', pupilId: 'p1' });
    expect(removed.present.entries).toEqual([]);
    expect(undo(removed)!.history.present).toEqual(before.present);
  });

  it('reverses a new week', () => {
    const before = apply(createHistory(sampleData()), award(['p1']));
    const reset = apply(before, { type: 'startNewWeek', groupId: 'g1', day: '2026-01-12' });
    expect(undo(reset)!.history.present).toEqual(before.present);
  });

  it('steps back through several changes in order', () => {
    let history = createHistory(sampleData());
    history = apply(history, award(['p1']));
    history = apply(history, award(['p2']));
    history = undo(history)!.history;
    expect(history.present.entries.map((e) => e.pupilId)).toEqual(['p1']);
    history = undo(history)!.history;
    expect(history.present.entries).toEqual([]);
  });

  it('does not record actions that change nothing', () => {
    const history = createHistory(sampleData());
    expect(apply(history, { type: 'removeEntry', entryId: 'none' })).toBe(history);
  });

  it(`keeps at most ${UNDO_STEPS} steps`, () => {
    let history = createHistory(sampleData());
    for (let i = 0; i < UNDO_STEPS + 10; i += 1) history = apply(history, award(['p1']));
    expect(history.past).toHaveLength(UNDO_STEPS);
  });
});
