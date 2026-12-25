import { describe, expect, it } from 'vitest';
import { Controller } from '../src/controller';
import { serialise } from '../src/domain/transfer';
import { createStore, DATA_KEY, PREFS_KEY } from '../src/storage/store';
import { sampleData } from './helpers';

const NOW = new Date(2026, 0, 5, 9, 0);

function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    failWrites: false,
    getItem: (key: string) => items.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.failWrites) throw new Error('QuotaExceededError');
      items.set(key, value);
    },
    removeItem: (key: string) => void items.delete(key),
  };
}

function setUp(storage = fakeStorage()) {
  let n = 0;
  const controller = new Controller(
    createStore(() => storage),
    { now: () => NOW, newId: () => `id${(n += 1)}` },
  );
  return { storage, controller };
}

describe('saving on the device', () => {
  it('saves changes and reads them back', () => {
    const { storage, controller } = setUp();
    controller.addGroup('Group One');
    const reopened = setUp(storage).controller.getSnapshot();
    expect(reopened.data).toEqual(controller.getSnapshot().data);
    expect(reopened.group?.name).toBe('Group One');
  });

  it('keeps working in memory when the browser blocks storage', () => {
    const store = createStore(() => {
      throw new Error('SecurityError');
    });
    const controller = new Controller(store);
    expect(controller.getSnapshot().persistent).toBe(false);
    expect(controller.addGroup('Group One')).toBe(true);
    expect(controller.getSnapshot().group?.name).toBe('Group One');
  });

  it('reports a failed save and recovers when saving works again', () => {
    const { storage, controller } = setUp();
    storage.failWrites = true;
    controller.addGroup('Group One');
    expect(controller.getSnapshot().unsaved).toBe('failed');
    expect(controller.getSnapshot().group?.name).toBe('Group One');
    storage.failWrites = false;
    controller.addGroup('Group Two');
    expect(controller.getSnapshot().unsaved).toBeNull();
  });

  it('never overwrites saved data it cannot read', () => {
    const storage = fakeStorage({ [DATA_KEY]: '{"version":99}' });
    const { controller } = setUp(storage);
    expect(controller.getSnapshot().unreadable).toBe('{"version":99}');
    expect(controller.addGroup('Group One')).toBe(false);
    controller.undo();
    expect(storage.items.get(DATA_KEY)).toBe('{"version":99}');

    controller.deleteAll();
    expect(storage.items.has(DATA_KEY)).toBe(false);
    expect(controller.addGroup('Group One')).toBe(true);
  });

  it('deletes all data and the undo list, but nothing belonging to other sites', () => {
    const { storage, controller } = setUp(fakeStorage({ 'another-app': 'keep' }));
    controller.addExampleGroup();
    controller.setPrefs({ theme: 'dark' });
    controller.deleteAll();
    expect([...storage.items.keys()]).toEqual(['another-app']);
    expect(controller.getSnapshot().data.groups).toEqual([]);
    expect(controller.getSnapshot().undoable).toBeNull();
  });

  it('ignores damaged preferences', () => {
    const store = createStore(() => fakeStorage({ [PREFS_KEY]: '{nonsense' }));
    expect(store.loadPrefs()).toEqual({
      theme: 'system',
      activeGroupId: null,
      displayTotalOnly: false,
    });
  });

  it('takes changes made in another tab and drops its own undo list', () => {
    const { storage, controller } = setUp();
    controller.addGroup('Group One');
    storage.items.set(DATA_KEY, serialise(sampleData(), NOW));
    controller.storageChanged();
    expect(controller.getSnapshot().data).toEqual(sampleData());
    expect(controller.getSnapshot().undoable).toBeNull();
  });

  it('adds the example group as a single step with invented names', () => {
    const { controller } = setUp();
    controller.addExampleGroup();
    const { group } = controller.getSnapshot();
    expect(group!.pupils.map((p) => p.name)).toEqual(
      ['A', 'B', 'C', 'D', 'E', 'F'].map((l) => `Pupil ${l}`),
    );
    controller.undo();
    expect(controller.getSnapshot().data.groups).toEqual([]);
  });
});

describe('two tabs sharing the saved data', () => {
  /** A view of shared storage whose writes can be made to fail on their own. */
  function tab(shared = fakeStorage()) {
    const view = {
      ...shared,
      full: false,
      setItem(key: string, value: string) {
        if (this.full) throw new Error('QuotaExceededError');
        shared.setItem(key, value);
      },
    };
    let n = 0;
    const prefix = Math.random().toString(36).slice(2, 8);
    const controller = new Controller(
      createStore(() => view),
      { now: () => NOW, newId: () => `${prefix}-${(n += 1)}` },
    );
    return { shared, view, controller };
  }

  const names = (controller: Controller) => controller.getSnapshot().data.groups.map((g) => g.name);

  /** Tab A holds a group it could not save; tab B then saves a different one. */
  function diverged() {
    const a = tab();
    const b = tab(a.shared);
    a.view.full = true;
    a.controller.addGroup('From A');
    b.controller.addGroup('From B');
    a.controller.storageChanged();
    return { a, b, saved: a.shared.items.get(DATA_KEY)! };
  }

  it('keeps unsaved changes when another tab saves, and reports the conflict', () => {
    const { a, saved } = diverged();
    expect(names(a.controller)).toEqual(['From A']);
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
    expect(a.controller.getSnapshot().undoable).not.toBeNull();
    expect(a.shared.items.get(DATA_KEY)).toBe(saved);
  });

  it('does not write over the other tab while the conflict is open', () => {
    const { a, saved } = diverged();
    a.view.full = false;
    a.controller.addGroup('From A again');
    a.controller.undo();
    expect(a.shared.items.get(DATA_KEY)).toBe(saved);
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
  });

  it('can give up its own changes for the saved data', () => {
    const { a } = diverged();
    a.controller.useSavedData();
    expect(names(a.controller)).toEqual(['From B']);
    expect(a.controller.getSnapshot().unsaved).toBeNull();
    expect(a.controller.getSnapshot().undoable).toBeNull();
  });

  it('can replace the saved data with its own, once saving works', () => {
    const { a, b, saved } = diverged();
    a.controller.keepThisTabsData();
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
    expect(a.shared.items.get(DATA_KEY)).toBe(saved);

    a.view.full = false;
    a.controller.keepThisTabsData();
    expect(a.controller.getSnapshot().unsaved).toBeNull();
    b.controller.storageChanged();
    expect(names(b.controller)).toEqual(['From A']);
  });

  it('notices the change when saving, even if it was never told', () => {
    const a = tab();
    const b = tab(a.shared);
    b.controller.addGroup('From B');
    const saved = a.shared.items.get(DATA_KEY);
    a.controller.addGroup('From A'); // No storageChanged() call first.
    expect(a.shared.items.get(DATA_KEY)).toBe(saved);
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
    expect(names(a.controller)).toEqual(['From A']);
  });

  it('keeps unsaved changes when another tab deletes everything', () => {
    const a = tab();
    const b = tab(a.shared);
    a.controller.addGroup('Shared');
    b.controller.storageChanged();
    a.view.full = true;
    a.controller.addGroup('Unsaved');
    b.controller.deleteAll();
    a.controller.storageChanged();
    expect(names(a.controller)).toEqual(['Shared', 'Unsaved']);
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
  });

  it('clears the warning once the saved data matches what this tab holds', () => {
    const { a } = diverged();
    a.shared.items.set(DATA_KEY, serialise(a.controller.getSnapshot().data, NOW));
    a.controller.storageChanged();
    expect(a.controller.getSnapshot().unsaved).toBeNull();
    expect(names(a.controller)).toEqual(['From A']);
  });

  it('never replaces saved data it cannot read', () => {
    const { a } = diverged();
    a.view.full = false;
    a.shared.items.set(DATA_KEY, '{"version":99}');
    a.controller.storageChanged();
    a.controller.keepThisTabsData();
    expect(a.shared.items.get(DATA_KEY)).toBe('{"version":99}');
    expect(names(a.controller)).toEqual(['From A']);
    expect(a.controller.getSnapshot().unsaved).toBe('conflict');
  });

  it('does not write back a preference another tab has since changed', () => {
    const a = tab();
    const b = tab(a.shared);
    b.controller.setPrefs({ theme: 'dark' });
    a.controller.setPrefs({ displayTotalOnly: true }); // A has not heard about the theme.
    expect(JSON.parse(a.shared.items.get(PREFS_KEY)!)).toMatchObject({
      theme: 'dark',
      displayTotalOnly: true,
    });
  });

  it('takes another tab’s preferences but stays on its own group', () => {
    const a = tab();
    a.controller.addGroup('One');
    a.controller.addGroup('Two');
    const b = tab(a.shared);
    b.controller.setPrefs({ activeGroupId: b.controller.getSnapshot().data.groups[0]!.id });
    b.controller.setPrefs({ theme: 'light', displayTotalOnly: true });
    a.controller.prefsChanged();
    expect(a.controller.getSnapshot().prefs).toMatchObject({
      theme: 'light',
      displayTotalOnly: true,
    });
    expect(a.controller.getSnapshot().group?.name).toBe('Two');
  });

  it('ignores a resolving choice when there is no conflict', () => {
    const a = tab();
    const b = tab(a.shared);
    b.controller.addGroup('From B');
    const saved = a.shared.items.get(DATA_KEY);
    a.controller.keepThisTabsData();
    expect(a.shared.items.get(DATA_KEY)).toBe(saved);
  });
});
