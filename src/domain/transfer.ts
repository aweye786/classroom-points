/*
 * The file format used for export, import and on-device storage.
 *
 * Reading is deliberately strict: every field is checked, unknown fields are
 * rejected, and a new object is built from the checked values. Nothing from the
 * file is used until the whole file has passed.
 */
import { isDayKey } from './dates';
import { LIMITS } from './limits';
import { cleanText, couldHaveBeenSaved } from './text';
import type { AppData, Behaviour, BehaviourKind, Entry, Group, Pupil } from './types';

export const FORMAT_APP = 'classroom-points';
export const FORMAT_VERSION = 1;

export function serialise(data: AppData, now: Date): string {
  return JSON.stringify({
    app: FORMAT_APP,
    version: FORMAT_VERSION,
    exportedAt: now.toISOString(),
    data,
  });
}

export type ParseResult = { ok: true; data: AppData } | { ok: false; error: string };

class Invalid extends Error {}

function fail(path: string, problem: string): never {
  throw new Invalid(`${path} ${problem}`);
}

function record(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'should be an object');
  }
  const object = value as Record<string, unknown>;
  if (Object.keys(object).some((key) => !keys.includes(key))) fail(path, 'has an unknown field');
  const missing = keys.find((key) => !Object.hasOwn(object, key));
  if (missing) fail(path, `is missing "${missing}"`);
  return object;
}

function list<T>(
  value: unknown,
  path: string,
  maximum: number,
  read: (item: unknown, path: string) => T,
): T[] {
  if (!Array.isArray(value)) fail(path, 'should be a list');
  if (value.length > maximum) fail(path, `has more than ${maximum} items`);
  return value.map((item, index) => read(item, `${path}[${index}]`));
}

function id(value: unknown, path: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
    fail(path, 'is not a valid ID');
  }
  return value;
}

/** Text from an earlier release is tidied; a name that would show nothing gets a stand-in. */
function text(value: unknown, path: string, maximum: number, standIn: string): string {
  if (typeof value !== 'string' || !couldHaveBeenSaved(value, maximum)) {
    fail(path, `should be 1 to ${maximum} characters, with no control characters or extra spaces`);
  }
  return cleanText(value, maximum) || standIn;
}

function whole(value: unknown, path: string, minimum: number, maximum: number): number {
  if (!Number.isInteger(value) || (value as number) < minimum || (value as number) > maximum) {
    fail(path, `should be a whole number from ${minimum} to ${maximum}`);
  }
  return value as number;
}

function kind(value: unknown, path: string): BehaviourKind {
  if (value !== 'positive' && value !== 'support') fail(path, 'should be "positive" or "support"');
  return value;
}

function points(value: unknown, path: string, behaviourKind: BehaviourKind): number {
  const range = behaviourKind === 'positive' ? LIMITS.positivePoints : LIMITS.supportPoints;
  return whole(value, path, range.min, range.max);
}

function day(value: unknown, path: string): string {
  if (typeof value !== 'string' || !isDayKey(value)) fail(path, 'should be a date (YYYY-MM-DD)');
  return value;
}

function timestamp(value: unknown, path: string): string {
  const parsed = typeof value === 'string' ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value) {
    fail(path, 'should be an ISO 8601 UTC timestamp');
  }
  return value;
}

function unique(items: { id: string }[], path: string): void {
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    fail(path, 'contains the same ID twice');
  }
}

function readPupil(value: unknown, path: string): Pupil {
  const o = record(value, path, ['id', 'name']);
  return {
    id: id(o.id, `${path}.id`),
    name: text(o.name, `${path}.name`, LIMITS.nameLength, 'Unnamed pupil'),
  };
}

function readGroup(value: unknown, path: string): Group {
  const o = record(value, path, ['id', 'name', 'pupils', 'period', 'periodStartDay']);
  const pupils = list(o.pupils, `${path}.pupils`, LIMITS.pupilsPerGroup, readPupil);
  unique(pupils, `${path}.pupils`);
  return {
    id: id(o.id, `${path}.id`),
    name: text(o.name, `${path}.name`, LIMITS.nameLength, 'Unnamed group'),
    pupils,
    period: whole(o.period, `${path}.period`, 1, 1_000_000),
    periodStartDay: day(o.periodStartDay, `${path}.periodStartDay`),
  };
}

function readBehaviour(value: unknown, path: string): Behaviour {
  const o = record(value, path, ['id', 'label', 'kind', 'points']);
  const behaviourKind = kind(o.kind, `${path}.kind`);
  return {
    id: id(o.id, `${path}.id`),
    label: text(o.label, `${path}.label`, LIMITS.labelLength, 'Unnamed behaviour'),
    kind: behaviourKind,
    points: points(o.points, `${path}.points`, behaviourKind),
  };
}

const ENTRY_KEYS = [
  'id',
  'groupId',
  'pupilId',
  'kind',
  'label',
  'points',
  'period',
  'day',
  'at',
] as const;

function readEntry(value: unknown, path: string): Entry {
  const o = record(value, path, ENTRY_KEYS);
  const entryKind = kind(o.kind, `${path}.kind`);
  return {
    id: id(o.id, `${path}.id`),
    groupId: id(o.groupId, `${path}.groupId`),
    pupilId: id(o.pupilId, `${path}.pupilId`),
    kind: entryKind,
    label: text(o.label, `${path}.label`, LIMITS.labelLength, 'Unnamed behaviour'),
    points: points(o.points, `${path}.points`, entryKind),
    period: whole(o.period, `${path}.period`, 1, 1_000_000),
    day: day(o.day, `${path}.day`),
    at: timestamp(o.at, `${path}.at`),
  };
}

function readData(value: unknown): AppData {
  const o = record(value, 'data', ['groups', 'behaviours', 'entries']);
  const groups = list(o.groups, 'data.groups', LIMITS.groups, readGroup);
  const behaviours = list(o.behaviours, 'data.behaviours', LIMITS.behaviours, readBehaviour);
  const entries = list(o.entries, 'data.entries', LIMITS.entries, readEntry);
  unique(groups, 'data.groups');
  unique(behaviours, 'data.behaviours');
  unique(entries, 'data.entries');

  // Every record must belong to a pupil who exists, in a period that has happened.
  const members = new Map(
    groups.map((g) => [g.id, { period: g.period, pupils: new Set(g.pupils.map((p) => p.id)) }]),
  );
  entries.forEach((entry, index) => {
    const group = members.get(entry.groupId);
    if (!group?.pupils.has(entry.pupilId)) {
      fail(`data.entries[${index}]`, 'refers to a pupil or group that is not in the file');
    }
    if (entry.period > group.period) {
      fail(`data.entries[${index}].period`, 'is later than its group');
    }
  });

  return { groups, behaviours, entries };
}

export function parseTransfer(source: string): ParseResult {
  if (source.length > LIMITS.importCharacters) return { ok: false, error: 'The file is too big.' };
  let json: unknown;
  try {
    json = JSON.parse(source);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  try {
    const o = record(json, 'The file', ['app', 'version', 'exportedAt', 'data']);
    if (o.app !== FORMAT_APP) fail('The file', 'was not made by Classroom Points');
    if (o.version !== FORMAT_VERSION) fail('The file', 'uses a version this app cannot read');
    timestamp(o.exportedAt, 'exportedAt');
    return { ok: true, data: readData(o.data) };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: `${error.message}.` };
    throw error;
  }
}
