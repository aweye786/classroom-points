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
    expect(controller.getSnapshot().saveFailed).toBe(true);
    expect(controller.getSnapshot().group?.name).toBe('Group One');
    storage.failWrites = false;
    controller.addGroup('Group Two');
    expect(controller.getSnapshot().saveFailed).toBe(false);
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
    controller.reload();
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
