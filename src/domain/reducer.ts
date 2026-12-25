import { isDayKey } from './dates';
import { LIMITS } from './limits';
import { cleanText } from './text';
import type { AppData, Behaviour, BehaviourKind, Entry, Group, Pupil } from './types';

/*
 * All changes to the data go through this function. It is pure: IDs and times
 * are passed in by the caller. An action that changes nothing returns the very
 * same object, which is how callers tell that nothing happened.
 */
export type Action =
  | { type: 'addGroup'; id: string; name: string; day: string }
  | { type: 'renameGroup'; groupId: string; name: string }
  | { type: 'removeGroup'; groupId: string }
  | { type: 'addPupils'; groupId: string; pupils: Pupil[] }
  | { type: 'renamePupil'; groupId: string; pupilId: string; name: string }
  | { type: 'removePupil'; groupId: string; pupilId: string }
  | { type: 'addBehaviour'; id: string; label: string; kind: BehaviourKind; points: number }
  | { type: 'updateBehaviour'; behaviourId: string; label: string; points: number }
  | { type: 'removeBehaviour'; behaviourId: string }
  | {
      type: 'award';
      groupId: string;
      behaviourId: string;
      /** One entry per pupil, each with its own ID. */
      awards: { pupilId: string; entryId: string }[];
      day: string;
      at: string;
    }
  | { type: 'removeEntry'; entryId: string }
  | { type: 'startNewWeek'; groupId: string; day: string }
  | { type: 'replaceAll'; data: AppData };

export function clampPoints(kind: BehaviourKind, points: number): number {
  const { min, max } = kind === 'positive' ? LIMITS.positivePoints : LIMITS.supportPoints;
  const whole = Number.isFinite(points) ? Math.round(points) : kind === 'positive' ? 1 : 0;
  // Adding 0 turns -0 into 0, so that saved data always reads back identically.
  return Math.min(max, Math.max(min, whole)) + 0;
}

function updateGroup(data: AppData, groupId: string, change: (group: Group) => Group): AppData {
  let changed = false;
  const groups = data.groups.map((group) => {
    if (group.id !== groupId) return group;
    const next = change(group);
    if (next !== group) changed = true;
    return next;
  });
  return changed ? { ...data, groups } : data;
}

export function reduce(data: AppData, action: Action): AppData {
  switch (action.type) {
    case 'addGroup': {
      const name = cleanText(action.name, LIMITS.nameLength);
      if (!name || data.groups.length >= LIMITS.groups || !isDayKey(action.day)) return data;
      if (data.groups.some((group) => group.id === action.id)) return data;
      const group: Group = {
        id: action.id,
        name,
        pupils: [],
        period: 1,
        periodStartDay: action.day,
      };
      return { ...data, groups: [...data.groups, group] };
    }

    case 'renameGroup': {
      const name = cleanText(action.name, LIMITS.nameLength);
      if (!name) return data;
      return updateGroup(data, action.groupId, (group) =>
        group.name === name ? group : { ...group, name },
      );
    }

    case 'removeGroup': {
      const groups = data.groups.filter((group) => group.id !== action.groupId);
      if (groups.length === data.groups.length) return data;
      const entries = data.entries.filter((entry) => entry.groupId !== action.groupId);
      return { ...data, groups, entries };
    }

    case 'addPupils':
      return updateGroup(data, action.groupId, (group) => {
        const taken = new Set(group.pupils.map((pupil) => pupil.id));
        const added: Pupil[] = [];
        for (const pupil of action.pupils) {
          const name = cleanText(pupil.name, LIMITS.nameLength);
          if (!name || taken.has(pupil.id)) continue;
          if (group.pupils.length + added.length >= LIMITS.pupilsPerGroup) break;
          taken.add(pupil.id);
          added.push({ id: pupil.id, name });
        }
        return added.length ? { ...group, pupils: [...group.pupils, ...added] } : group;
      });

    case 'renamePupil': {
      const name = cleanText(action.name, LIMITS.nameLength);
      if (!name) return data;
      return updateGroup(data, action.groupId, (group) => {
        const current = group.pupils.find((pupil) => pupil.id === action.pupilId);
        if (!current || current.name === name) return group;
        const pupils = group.pupils.map((pupil) =>
          pupil.id === action.pupilId ? { ...pupil, name } : pupil,
        );
        return { ...group, pupils };
      });
    }

    case 'removePupil': {
      const next = updateGroup(data, action.groupId, (group) => {
        const pupils = group.pupils.filter((pupil) => pupil.id !== action.pupilId);
        return pupils.length === group.pupils.length ? group : { ...group, pupils };
      });
      if (next === data) return data;
      // Removing a pupil also deletes what was recorded about them.
      const entries = next.entries.filter(
        (entry) => entry.groupId !== action.groupId || entry.pupilId !== action.pupilId,
      );
      return { ...next, entries };
    }

    case 'addBehaviour': {
      const label = cleanText(action.label, LIMITS.labelLength);
      if (!label || data.behaviours.length >= LIMITS.behaviours) return data;
      if (data.behaviours.some((behaviour) => behaviour.id === action.id)) return data;
      const behaviour: Behaviour = {
        id: action.id,
        label,
        kind: action.kind,
        points: clampPoints(action.kind, action.points),
      };
      return { ...data, behaviours: [...data.behaviours, behaviour] };
    }

    case 'updateBehaviour': {
      const label = cleanText(action.label, LIMITS.labelLength);
      const current = data.behaviours.find((behaviour) => behaviour.id === action.behaviourId);
      if (!label || !current) return data;
      const points = clampPoints(current.kind, action.points);
      if (current.label === label && current.points === points) return data;
      const behaviours = data.behaviours.map((behaviour) =>
        behaviour.id === current.id ? { ...behaviour, label, points } : behaviour,
      );
      return { ...data, behaviours };
    }

    case 'removeBehaviour': {
      const behaviours = data.behaviours.filter((b) => b.id !== action.behaviourId);
      return behaviours.length === data.behaviours.length ? data : { ...data, behaviours };
    }

    case 'award': {
      const group = data.groups.find((g) => g.id === action.groupId);
      const behaviour = data.behaviours.find((b) => b.id === action.behaviourId);
      if (!group || !behaviour || !isDayKey(action.day)) return data;
      const members = new Set(group.pupils.map((pupil) => pupil.id));
      const added: Entry[] = action.awards
        .filter((award) => members.has(award.pupilId))
        .map((award) => ({
          id: award.entryId,
          groupId: group.id,
          pupilId: award.pupilId,
          kind: behaviour.kind,
          label: behaviour.label,
          points: behaviour.points,
          period: group.period,
          day: action.day,
          at: action.at,
        }));
      if (!added.length || data.entries.length + added.length > LIMITS.entries) return data;
      return { ...data, entries: [...data.entries, ...added] };
    }

    case 'removeEntry': {
      const entries = data.entries.filter((entry) => entry.id !== action.entryId);
      return entries.length === data.entries.length ? data : { ...data, entries };
    }

    case 'startNewWeek':
      if (!isDayKey(action.day)) return data;
      return updateGroup(data, action.groupId, (group) => ({
        ...group,
        period: group.period + 1,
        periodStartDay: action.day,
      }));

    case 'replaceAll':
      return action.data;
  }
}
