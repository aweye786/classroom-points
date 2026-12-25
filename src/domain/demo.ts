import type { Action } from './reducer';
import type { AppData } from './types';

/**
 * Actions that add an obviously invented group, so that people can try the app
 * without typing real names.
 */
export function exampleGroupActions(data: AppData, newId: () => string, now: Date, day: string) {
  const groupId = newId();
  const pupils = ['A', 'B', 'C', 'D', 'E', 'F'].map((letter) => ({
    id: newId(),
    name: `Pupil ${letter}`,
  }));
  const actions: Action[] = [
    { type: 'addGroup', id: groupId, name: 'Example group', day },
    { type: 'addPupils', groupId, pupils },
  ];
  const positives = data.behaviours.filter((behaviour) => behaviour.kind === 'positive');
  const counts = [7, 4, 11, 2, 5, 8];
  pupils.forEach((pupil, pupilIndex) => {
    for (let n = 0; positives.length > 0 && n < counts[pupilIndex]!; n += 1) {
      actions.push({
        type: 'award',
        groupId,
        behaviourId: positives[(n + pupilIndex) % positives.length]!.id,
        awards: [{ pupilId: pupil.id, entryId: newId() }],
        day,
        at: now.toISOString(),
      });
    }
  });
  return { groupId, actions };
}
