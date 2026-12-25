export type BehaviourKind = 'positive' | 'support';

export interface Behaviour {
  id: string;
  label: string;
  kind: BehaviourKind;
  /** Positive behaviours: 1 to 10. Support notes: -5 to 0 (0 means no points are taken). */
  points: number;
}

export interface Pupil {
  id: string;
  name: string;
}

export interface Group {
  id: string;
  name: string;
  pupils: Pupil[];
  /** Goes up by one each time a new week is started. Current scores count this period only. */
  period: number;
  /** Local calendar day (YYYY-MM-DD) on which the current period began. */
  periodStartDay: string;
}

export interface Entry {
  id: string;
  groupId: string;
  pupilId: string;
  kind: BehaviourKind;
  /** Copied from the behaviour when recorded, so later edits do not rewrite history. */
  label: string;
  points: number;
  period: number;
  /** Local calendar day (YYYY-MM-DD) on the device that recorded it. */
  day: string;
  /** ISO 8601 timestamp in UTC. */
  at: string;
}

export interface AppData {
  groups: Group[];
  behaviours: Behaviour[];
  entries: Entry[];
}
