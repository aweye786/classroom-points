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

/**
 * Why what this tab shows may not be what is saved. 'failed' means the last save
 * did not work. 'conflict' means that, on top of that or because a change was
 * missed, another tab has saved something else; nothing is written until the
 * person chooses which to keep.
 */
export type Unsaved = 'failed' | 'conflict' | null;

export interface Snapshot {
  data: AppData;
  group: Group | null;
  prefs: Prefs;
  /** Description of the step that Undo would reverse, or null. */
  undoable: string | null;
  /** The latest message for the user. `seq` changes even when the text repeats. */
  message: { text: string; seq: number };
  persistent: boolean;
  unsaved: Unsaved;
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
  private unsaved: Unsaved = null;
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
    // Build on what is saved now, so that a setting changed in another tab is not undone.
    this.store.savePrefs({ ...this.store.loadPrefs(), ...change });
    this.prefs = { ...this.prefs, ...change };
    this.emit();
  }

  /** Another tab may have changed the preferences. Which group is shown stays this tab's choice. */
  prefsChanged(): void {
    this.prefs = { ...this.store.loadPrefs(), activeGroupId: this.prefs.activeGroupId };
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
    this.unsaved = null;
    this.announce('All data deleted from this device.');
  }

  /**
   * Another tab may have changed the saved data. Take its version if this tab has
   * nothing of its own to lose. Otherwise keep ours and let the person choose.
   */
  storageChanged(): void {
    if (!this.store.changedElsewhere()) return;
    if (this.unsaved === null) {
      this.adoptSaved();
      return;
    }
    const saved = this.store.load();
    const same =
      saved.status === 'ok' &&
      JSON.stringify(saved.data) === JSON.stringify(this.history.present);
    this.unsaved = same ? null : 'conflict';
    this.emit();
  }

  /** Settle a conflict by dropping this tab's changes. */
  useSavedData(): void {
    if (this.unsaved === 'conflict') this.adoptSaved();
  }

  /** Settle a conflict by writing this tab's data over what the other tab saved. */
  keepThisTabsData(): void {
    if (this.unsaved !== 'conflict') return;
    if (this.store.load().status === 'unreadable') {
      this.announce('The saved data cannot be read, so it has not been replaced.');
    } else if (!this.store.save(this.history.present, this.env.now())) {
      this.announce('That still could not be saved. Export this tab’s data.');
    } else {
      this.unsaved = null;
      this.announce('This tab’s data is now saved.');
    }
  }

  /** Drop what this tab holds, including its undo list, and show what is saved. */
  private adoptSaved(): void {
    this.unreadable = null;
    this.unsaved = null;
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
    this.save();
    this.announce(message);
    return true;
  }

  private save(): void {
    // A change we were not told about must not be written over either.
    if (this.unsaved === 'conflict' || this.store.changedElsewhere()) {
      this.unsaved = 'conflict';
    } else {
      this.unsaved = this.store.save(this.history.present, this.env.now()) ? null : 'failed';
    }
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
      unsaved: this.unsaved,
      unreadable: this.unreadable,
    };
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }
}
