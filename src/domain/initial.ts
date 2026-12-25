import type { AppData, Behaviour } from './types';

const DEFAULT_BEHAVIOURS: readonly Behaviour[] = [
  { id: 'on-task', label: 'On task', kind: 'positive', points: 1 },
  { id: 'kind-words', label: 'Kind words', kind: 'positive', points: 1 },
  { id: 'tried-hard', label: 'Tried something hard', kind: 'positive', points: 1 },
  { id: 'helped', label: 'Helped someone', kind: 'positive', points: 1 },
  { id: 'reminder', label: 'Needed a reminder', kind: 'support', points: 0 },
  { id: 'break', label: 'Needed a break', kind: 'support', points: 0 },
];

export function initialData(): AppData {
  return {
    groups: [],
    behaviours: DEFAULT_BEHAVIOURS.map((behaviour) => ({ ...behaviour })),
    entries: [],
  };
}
