/**
 * Limits shared by the reducer and the import validator. Both must use the same
 * values, otherwise the app could save data that it then refuses to load.
 */
export const LIMITS = {
  nameLength: 30,
  labelLength: 40,
  groups: 30,
  pupilsPerGroup: 60,
  behaviours: 24,
  entries: 100_000,
  positivePoints: { min: 1, max: 10 },
  supportPoints: { min: -5, max: 0 },
  importCharacters: 40_000_000,
} as const;
