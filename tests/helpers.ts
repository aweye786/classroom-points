import { applyActions, createHistory } from '../src/domain/history';
import { initialData } from '../src/domain/initial';
import type { Action } from '../src/domain/reducer';
import type { AppData } from '../src/domain/types';

export const DAY = '2026-01-05'; // A Monday.
export const AT = '2026-01-05T09:00:00.000Z';

/** One group, "g1", with Pupil A (p1) and Pupil B (p2). */
export function sampleData(): AppData {
  return run(initialData(), [
    { type: 'addGroup', id: 'g1', name: 'Group One', day: DAY },
    {
      type: 'addPupils',
      groupId: 'g1',
      pupils: [
        { id: 'p1', name: 'Pupil A' },
        { id: 'p2', name: 'Pupil B' },
      ],
    },
  ]);
}

export function run(data: AppData, actions: Action[]): AppData {
  return applyActions(createHistory(data), actions).present;
}

let entryNumber = 0;

export function award(pupilIds: string[], behaviourId = 'on-task', day = DAY): Action {
  return {
    type: 'award',
    groupId: 'g1',
    behaviourId,
    awards: pupilIds.map((pupilId) => ({ pupilId, entryId: `e${(entryNumber += 1)}` })),
    day,
    at: AT,
  };
}
