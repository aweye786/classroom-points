import { reduce, type Action } from './reducer';
import type { AppData } from './types';

/*
 * Undo works by keeping earlier versions of the data in memory. The reducer
 * shares unchanged parts between versions, so this costs little. The list is
 * not saved to the device: it is lost when the page is closed or reloaded.
 */
export const UNDO_STEPS = 50;

export interface History {
  present: AppData;
  past: { data: AppData; description: string }[];
}

export function createHistory(data: AppData): History {
  return { present: data, past: [] };
}

/** A short, human description of an action, used in messages such as "Undone: …". */
export function describe(action: Action, before: AppData): string {
  const groupName = (id: string) => before.groups.find((g) => g.id === id)?.name ?? 'group';
  const pupilName = (groupId: string, pupilId: string) =>
    before.groups.find((g) => g.id === groupId)?.pupils.find((p) => p.id === pupilId)?.name ??
    'pupil';

  switch (action.type) {
    case 'award': {
      const label = before.behaviours.find((b) => b.id === action.behaviourId)?.label ?? 'Award';
      const [first] = action.awards;
      return action.awards.length === 1 && first
        ? `${label} for ${pupilName(action.groupId, first.pupilId)}`
        : `${label} for ${action.awards.length} pupils`;
    }
    case 'addGroup':
      return 'added a group';
    case 'renameGroup':
      return `renamed ${groupName(action.groupId)}`;
    case 'removeGroup':
      return `removed ${groupName(action.groupId)}`;
    case 'addPupils':
      return action.pupils.length === 1 ? 'added a pupil' : 'added pupils';
    case 'renamePupil':
      return `renamed ${pupilName(action.groupId, action.pupilId)}`;
    case 'removePupil':
      return `removed ${pupilName(action.groupId, action.pupilId)}`;
    case 'addBehaviour':
      return 'added a behaviour';
    case 'updateBehaviour':
      return 'changed a behaviour';
    case 'removeBehaviour':
      return 'removed a behaviour';
    case 'removeEntry':
      return 'removed a record';
    case 'startNewWeek':
      return `new week for ${groupName(action.groupId)}`;
    case 'replaceAll':
      return 'imported a file';
  }
}

/** Apply several actions as a single undo step. */
export function applyActions(history: History, actions: Action[], description?: string): History {
  const before = history.present;
  const after = actions.reduce(reduce, before);
  if (after === before) return history;
  const [first] = actions;
  const step = {
    data: before,
    description: description ?? (first ? describe(first, before) : ''),
  };
  return { present: after, past: [...history.past, step].slice(-UNDO_STEPS) };
}

export function apply(history: History, action: Action): History {
  return applyActions(history, [action]);
}

export function undo(history: History): { history: History; description: string } | null {
  const step = history.past.at(-1);
  if (!step) return null;
  return {
    history: { present: step.data, past: history.past.slice(0, -1) },
    description: step.description,
  };
}
