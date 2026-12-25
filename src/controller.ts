/*
 * Holds the running state of the app and connects the pure domain code to
 * storage. It knows nothing about the page, so it can be tested on its own.
 */
import { toDayKey } from './domain/dates';
import { exampleGroupActions } from './domain/demo';
import { apply, applyActions, createHistory, undo, type History } from './domain/history';
import { newId as randomId } from './domain/ids';
import { initialData } from './domain/initial';
import { LIMITS } from './domain/limits';
import type { Action } from './domain/reducer';
import { currentEntries, sumEntries } from './domain/totals';
import type { AppData, Group } from './domain/types';
import { defaultPrefs, type Prefs, type Store } from './storage/store';

export interface Snapshot {
  data: AppData;
  group: Group | null;
  prefs: Prefs;
  /** Description of the step that Undo would reverse, or null. */
  undoable: string | null;
  /** The latest message for the user. `seq` changes even when the text repeats. */
  message: { text: string; seq: number };
  persistent: boolean;
  saveFailed: boolean;
  /** Raw saved text that could not be read, or null. */
  unreadable: string | null;
}

export interface Environment {
  now: () => Date;
  newId: () => string;
}

const realEnvironment: Environment = { now: () => new Date(), newId: randomId };

export const GROUP_LIMIT_MESSAGE = `You can have up to ${LIMITS.groups} groups.`;

export class Controller {
  private history: History = createHistory(initialData());
  private prefs: Prefs;
  private message = { text: '', seq: 0 };
  private saveFailed = false;
  private unreadable: string | null = null;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;

  constructor(
    private readonly store: Store,
    private readonly env: Environment = realEnvironment,
  ) {
    this.prefs = store.loadPrefs();
    this.readData();
    this.snapshot = this.takeSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  today(): string {
    return toDayKey(this.env.now());
  }

  now(): Date {
    return this.env.now();
  }

  newId(): string {
    return this.env.newId();
  }

  announce(text: string): void {
    this.message = { text, seq: this.message.seq + 1 };
    this.emit();
  }

  clearMessage(): void {
    this.announce('');
  }

  /** Apply one change. Returns false if it made no difference. */
  dispatch(action: Action, message = ''): boolean {
    return this.commit(apply(this.history, action), message);
  }

  award(pupilIds: string[], behaviourId: string): boolean {
    const { group, data } = this.snapshot;
    const behaviour = data.behaviours.find((b) => b.id === behaviourId);
    if (!group || !behaviour || pupilIds.length === 0) return false;
    const action: Action = {
      type: 'award',
      groupId: group.id,
      behaviourId,
      awards: pupilIds.map((pupilId) => ({ pupilId, entryId: this.env.newId() })),
      day: this.today(),
      at: this.env.now().toISOString(),
    };
    const next = apply(this.history, action);
    if (next === this.history) {
      this.announce('That could not be recorded. Export your data, then remove old groups.');
      return false;
    }
    let message = `${behaviour.label} for ${pupilIds.length} pupils.`;
    const pupil = group.pupils.find((p) => p.id === pupilIds[0]);
    if (pupilIds.length === 1 && pupil) {
      const mine = currentEntries(next.present, group).filter((e) => e.pupilId === pupil.id);
      const total = sumEntries(mine).points;
      message = `${behaviour.label} for ${pupil.name}. Now ${total} ${total === 1 ? 'point' : 'points'}.`;
    }
    return this.commit(next, message);
  }

  undo(): void {
    const result = undo(this.history);
    if (!result) {
      this.announce('Nothing to undo.');
      return;
    }
    this.commit(result.history, `Undone: ${result.description}.`);
  }

  addGroup(name: string): boolean {
    const id = this.env.newId();
    const added = this.dispatch(
      { type: 'addGroup', id, name, day: this.today() },
      'Group added.',
    );
    if (added) this.setPrefs({ activeGroupId: id });
    return added;
  }

  addExampleGroup(): void {
    if (this.history.present.groups.length >= LIMITS.groups) {
      this.announce(GROUP_LIMIT_MESSAGE);
      return;
    }
    const { groupId, actions } = exampleGroupActions(
      this.history.present,
      this.env.newId,
      this.env.now(),
      this.today(),
    );
    const next = applyActions(this.history, actions, 'added the example group');
    if (this.commit(next, 'Example group added.')) this.setPrefs({ activeGroupId: groupId });
  }

  setPrefs(change: Partial<Prefs>): void {
    this.prefs = { ...this.prefs, ...change };
    this.store.savePrefs(this.prefs);
    this.emit();
  }

  deleteAll(): void {
    const cleared = this.store.clear();
    if (!cleared) {
      this.announce('The browser would not delete the data. Clear this site’s data in settings.');
      return;
    }
    this.history = createHistory(initialData());
    this.prefs = defaultPrefs();
    this.unreadable = null;
    this.saveFailed = false;
    this.announce('All data deleted from this device.');
  }

  /** Another tab changed the saved data. Take its version and drop our undo list. */
  reload(): void {
    this.prefs = { ...this.store.loadPrefs(), activeGroupId: this.prefs.activeGroupId };
    this.unreadable = null;
    this.readData();
    this.message = { text: '', seq: this.message.seq + 1 };
    this.emit();
  }

  private readData(): void {
    const loaded = this.store.load();
    if (loaded.status === 'unreadable') this.unreadable = loaded.raw;
    this.history = createHistory(loaded.status === 'ok' ? loaded.data : initialData());
  }

  private commit(next: History, message: string): boolean {
    // Never write over saved data that we could not read.
    if (next === this.history || this.unreadable !== null) return false;
    this.history = next;
    this.saveFailed = !this.store.save(next.present, this.env.now());
    this.announce(message);
    return true;
  }

  private takeSnapshot(): Snapshot {
    const data = this.history.present;
    return {
      data,
      group: data.groups.find((g) => g.id === this.prefs.activeGroupId) ?? data.groups[0] ?? null,
      prefs: this.prefs,
      undoable: this.history.past.at(-1)?.description ?? null,
      message: this.message,
      persistent: this.store.persistent,
      saveFailed: this.saveFailed,
      unreadable: this.unreadable,
    };
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }
}
