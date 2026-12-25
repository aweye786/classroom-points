import { parseTransfer, serialise } from '../domain/transfer';
import type { AppData } from '../domain/types';

export const DATA_KEY = 'classroom-points:data';
export const PREFS_KEY = 'classroom-points:prefs';

export type Theme = 'system' | 'light' | 'dark';

export interface Prefs {
  theme: Theme;
  activeGroupId: string | null;
  displayTotalOnly: boolean;
}

export const defaultPrefs = (): Prefs => ({
  theme: 'system',
  activeGroupId: null,
  displayTotalOnly: false,
});

export type LoadResult =
  | { status: 'ok'; data: AppData }
  | { status: 'empty' }
  /** Something is saved but cannot be read. It must not be overwritten without asking. */
  | { status: 'unreadable'; raw: string };

type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function memoryStorage(): KeyValue {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

export interface Store {
  /** False when the browser blocks storage and data only lasts until the page closes. */
  readonly persistent: boolean;
  load(): LoadResult;
  /** True if the saved data is no longer what this store last loaded or saved. */
  changedElsewhere(): boolean;
  save(data: AppData, now: Date): boolean;
  loadPrefs(): Prefs;
  savePrefs(prefs: Prefs): void;
  clear(): boolean;
}

/**
 * Wraps localStorage. The argument is a function because merely reading
 * `window.localStorage` can throw when a browser blocks storage.
 */
export function createStore(getStorage: () => KeyValue): Store {
  let storage: KeyValue;
  let persistent = true;
  try {
    storage = getStorage();
    storage.getItem(DATA_KEY);
  } catch {
    storage = memoryStorage();
    persistent = false;
  }

  // The saved text this tab's data is based on. Other tabs share the storage.
  let seen: string | null = null;

  return {
    persistent,

    load() {
      let raw: string | null;
      try {
        raw = storage.getItem(DATA_KEY);
      } catch {
        return { status: 'empty' };
      }
      seen = raw;
      if (raw === null) return { status: 'empty' };
      const result = parseTransfer(raw);
      return result.ok ? { status: 'ok', data: result.data } : { status: 'unreadable', raw };
    },

    changedElsewhere() {
      try {
        return storage.getItem(DATA_KEY) !== seen;
      } catch {
        return false;
      }
    },

    save(data, now) {
      try {
        const raw = serialise(data, now);
        storage.setItem(DATA_KEY, raw);
        seen = raw;
        return true;
      } catch {
        return false; // Usually the storage quota is full.
      }
    },

    loadPrefs() {
      const prefs = defaultPrefs();
      try {
        const saved = JSON.parse(storage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs> | null;
        if (saved?.theme === 'light' || saved?.theme === 'dark') prefs.theme = saved.theme;
        if (typeof saved?.activeGroupId === 'string') prefs.activeGroupId = saved.activeGroupId;
        prefs.displayTotalOnly = saved?.displayTotalOnly === true;
      } catch {
        // Preferences are not worth an error message: use the defaults.
      }
      return prefs;
    },

    savePrefs(prefs) {
      try {
        storage.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // As above.
      }
    },

    clear() {
      try {
        storage.removeItem(DATA_KEY);
        seen = null;
        storage.removeItem(PREFS_KEY);
        return true;
      } catch {
        return false;
      }
    },
  };
}
