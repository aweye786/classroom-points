// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controller } from '../src/controller';
import { LIMITS } from '../src/domain/limits';
import { createStore, DATA_KEY, PREFS_KEY } from '../src/storage/store';
import { App } from '../src/ui/App';

let root: HTMLElement;
let controller: Controller;

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  root = document.createElement('div');
  document.body.append(root);
  controller = new Controller(createStore(() => localStorage));
});

afterEach(async () => {
  await act(() => render(null, root));
  root.remove();
});

async function mount() {
  await act(() => render(<App controller={controller} />, root));
}

async function go(route: string) {
  await act(async () => {
    window.location.hash = `#/${route}`;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

async function click(element: Element) {
  await act(() => (element as HTMLElement).click());
}

async function press(element: Element, key: string, options: KeyboardEventInit = {}) {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }));
  });
}

function button(text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(text),
  );
  if (!found) throw new Error(`No button "${text}"`);
  return found;
}

const tile = (index: number) => root.querySelectorAll<HTMLElement>('.tile')[index]!;
const score = (index: number) => tile(index).querySelector('.number')!.textContent;
const status = () => root.querySelector('[role="status"]')!.textContent;

async function withExample() {
  await mount();
  await click(button('Try it with an example group'));
}

describe('awarding points', () => {
  it('awards to chosen pupils, announces it and can be undone', async () => {
    await withExample();
    const before = [score(0), score(1)];
    await click(tile(0));
    expect(tile(0).getAttribute('aria-pressed')).toBe('true');
    await click(tile(1));
    await click(button('Kind words'));
    expect([score(0), score(1)]).toEqual(before.map((n) => String(Number(n) + 1)));
    expect(status()).toBe('Kind words for 2 pupils.');
    expect(tile(0).getAttribute('aria-pressed')).toBe('false');

    await click(button('Undo'));
    expect([score(0), score(1)]).toEqual(before);
    expect(status()).toBe('Undone: Kind words for 2 pupils.');
  });

  it('shows behaviours only once a pupil is chosen', async () => {
    await withExample();
    expect(() => button('On task')).toThrow();
    await click(tile(0));
    expect(button('On task')).toBeDefined();
    await click(button('Clear'));
    expect(() => button('On task')).toThrow();
  });

  it('asks for a pupil if a number key is pressed with none chosen or focused', async () => {
    await withExample();
    await press(button('Choose all'), '1');
    expect(status()).toBe('Choose a pupil first, then a behaviour.');
  });

  it('supports number keys on a focused pupil, and Ctrl+Z', async () => {
    await withExample();
    const before = score(2);
    await press(tile(2), '1');
    expect(score(2)).toBe(String(Number(before) + 1));
    await press(tile(2), 'z', { ctrlKey: true });
    expect(score(2)).toBe(before);
  });

  it('ignores number keys when focus is elsewhere', async () => {
    await withExample();
    const saved = localStorage.getItem(DATA_KEY);
    await click(tile(0));
    await press(document.body, '1');
    expect(localStorage.getItem(DATA_KEY)).toBe(saved);
  });
});

async function typeInto(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submit(form: HTMLFormElement) {
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

const addPupils = (count: number) =>
  controller.dispatch({
    type: 'addPupils',
    groupId: controller.getSnapshot().group!.id,
    pupils: Array.from({ length: count }, (_, i) => ({ id: `n${i}`, name: `Pupil ${i}` })),
  });

describe('adding pupils near the limit', () => {
  it('adds none, and keeps the typed names, when they would not all fit', async () => {
    await withExample();
    await act(() => void addPupils(LIMITS.pupilsPerGroup - 8)); // Room for two more.
    await go('setup');
    const box = root.querySelector('textarea')!;
    await typeInto(box, 'Ash, Bo, Cal');
    await submit(box.form!);

    expect(controller.getSnapshot().group!.pupils).toHaveLength(LIMITS.pupilsPerGroup - 2);
    expect(box.value).toBe('Ash, Bo, Cal');
    expect(status()).toBe(
      'A group can hold 60 pupils. This one has room for 2 more. None were added.',
    );

    await typeInto(box, 'Ash, Bo');
    await submit(box.form!);
    expect(controller.getSnapshot().group!.pupils).toHaveLength(LIMITS.pupilsPerGroup);
    expect(status()).toBe('Added 2 names to the group.');
  });
});

describe('at the group limit', () => {
  const fill = () =>
    act(() => {
      for (let i = 0; i < LIMITS.groups; i += 1) controller.addGroup(`Group ${i}`);
    });
  const explanation = 'You can have up to 30 groups.';

  it('says why a new group cannot be added', async () => {
    await mount();
    await fill();
    await go('setup');
    const box = root.querySelector('input')!.closest('section')!.querySelector('form input');
    await typeInto(box as HTMLInputElement, 'One more');
    await submit((box as HTMLInputElement).form!);
    expect(status()).toBe(explanation);
  });

  it('says why the example group cannot be added', async () => {
    await mount();
    await fill();
    await go('setup');
    await click(button('Add an example group'));
    expect(status()).toBe(explanation);
  });
});

describe('form labels', () => {
  it('say which behaviour each points box belongs to', async () => {
    await withExample();
    await go('setup');
    const names = [...root.querySelectorAll('input[type="number"]')].map((input) =>
      input.closest('label')!.textContent!.trim(),
    );
    expect(names).toContain('Points for On task');
    expect(names).toContain('Points taken for Needed a break');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('keyboard focus', () => {
  it('returns to the pupil after awarding from the bar', async () => {
    await withExample();
    await click(tile(1));
    button('On task').focus();
    await click(button('On task'));
    expect(document.activeElement).toBe(tile(1));
  });

  it('moves to the heading when the focused control is removed', async () => {
    await withExample();
    await go('day');
    const remove = button('Remove On task');
    remove.focus();
    await click(remove);
    expect(document.activeElement).toBe(root.querySelector('h1'));
  });

  it('has no hidden Undo button to tab to when there is nothing to show', async () => {
    await mount();
    // The idle bar is hidden from sight, so nothing inside it may take focus.
    expect(root.querySelector('.status.idle')).not.toBeNull();
    expect(root.querySelector('.status.idle button')).toBeNull();

    await click(button('Try it with an example group'));
    expect(button('Undo')).toBeDefined();
  });

  it('stays in a name box when Enter is pressed', async () => {
    await withExample();
    await go('setup');
    const box = [...root.querySelectorAll('input')].find((input) => input.value === 'Pupil A')!;
    box.focus();
    await press(box, 'Enter');
    expect(document.activeElement).toBe(box);
  });

  it('stays on Undo after the last step is undone', async () => {
    await withExample();
    button('Undo').focus();
    await click(button('Undo'));
    expect(button('Undo').getAttribute('aria-disabled')).toBe('true');
    expect(button('Undo').disabled).toBe(false);
  });
});

describe('when another tab saves while this one has unsaved changes', () => {
  async function conflict() {
    await withExample();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    await click(tile(0));
    await click(button('Kind words'));
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('could not be saved');
    setItem.mockRestore();

    const other = new Controller(createStore(() => localStorage));
    other.addGroup('From another tab');
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: DATA_KEY }));
    });
  }
  const banner = () => root.querySelector('[role="alert"]');
  const confirm = () => click(root.querySelector('dialog button.danger')!);

  it('says so, keeps the changes and asks before either side is discarded', async () => {
    await conflict();
    expect(score(0)).toBe('8');
    expect(banner()!.textContent).toContain('Another tab');

    await click(button('Use the saved data'));
    expect(root.querySelector('dialog')).not.toBeNull();
    await click(button('Cancel'));
    expect(score(0)).toBe('8');

    await click(button('Use the saved data'));
    await confirm();
    expect(banner()).toBeNull();
    expect(root.textContent).toContain('From another tab');
  });

  it('can keep this tab’s data instead', async () => {
    await conflict();
    await click(button('Keep this tab’s data'));
    await confirm();
    expect(banner()).toBeNull();
    expect(localStorage.getItem(DATA_KEY)).not.toContain('From another tab');
  });
});

describe('preferences changed in another tab', () => {
  it('apply here too', async () => {
    await withExample();
    await go('display');
    new Controller(createStore(() => localStorage)).setPrefs({
      theme: 'dark',
      displayTotalOnly: true,
    });
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: PREFS_KEY }));
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(root.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
    expect(root.textContent).not.toContain('Pupil A');
    delete document.documentElement.dataset.theme;
  });
});

describe('dialogs that mention undo', () => {
  const body = () => root.querySelector('dialog p')!.textContent!;
  function expectLimits() {
    expect(body()).not.toContain('until you close the page');
    expect(body()).toContain('last 50 changes');
    expect(body()).toContain('close or reload the page');
    expect(body()).toContain('another tab saves');
  }

  it('say how far it goes when removing a group or a pupil', async () => {
    await withExample();
    await go('setup');
    for (const name of ['Delete group Example group', 'Remove Pupil A']) {
      await click(button(name));
      expectLimits();
      await click(button('Cancel'));
    }
  });

  it('say how far it goes when importing', async () => {
    await withExample();
    await go('setup');
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([localStorage.getItem(DATA_KEY)!], 'x.json');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await vi.waitFor(() => expect(root.querySelector('dialog')).not.toBeNull());
    expectLimits();
  });
});

describe('views left open over midnight', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 11, 23, 59, 50)); // A Sunday.
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const pass = (milliseconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(milliseconds);
    });
  const date = () => root.querySelector<HTMLInputElement>('input[type="date"]')!.value;
  const heading = () => root.querySelector('h2')!.textContent;

  it('moves the day view on to the new day', async () => {
    await withExample();
    await go('day');
    expect(date()).toBe('2026-01-11');
    await pass(30_000);
    expect(date()).toBe('2026-01-12');
    expect(root.textContent).toContain('Nothing recorded on this day.');
    expect(button('Next day').getAttribute('aria-disabled')).toBe('true');
  });

  it('leaves a day that was picked on screen', async () => {
    await withExample();
    await go('day');
    await click(button('Previous day'));
    await pass(30_000);
    expect(date()).toBe('2026-01-10');
    expect(button('Next day').getAttribute('aria-disabled')).toBe('false');
  });

  it('moves the week view on at the end of the week', async () => {
    await withExample();
    await go('week');
    expect(heading()).toContain('5 Jan');
    await pass(30_000);
    expect(heading()).toContain('12 Jan');
    expect(button('Next week').getAttribute('aria-disabled')).toBe('true');
  });

  it('catches up as soon as a hidden page is shown again', async () => {
    await withExample();
    await go('day');
    vi.setSystemTime(new Date(2026, 0, 13, 8, 0)); // As after sleep: no timer has run.
    await act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(date()).toBe('2026-01-13');
  });
});

describe('safety and privacy', () => {
  it('shows names that look like HTML as text', async () => {
    await mount();
    await act(() => {
      controller.addGroup('<script>alert(1)</script>');
      controller.dispatch({
        type: 'addPupils',
        groupId: controller.getSnapshot().group!.id,
        pupils: [{ id: 'x', name: '<img src=x onerror=boom>' }],
      });
    });
    for (const route of ['points', 'day', 'week', 'setup', 'display']) {
      await go(route);
      expect(root.querySelector('img, script'), route).toBeNull();
    }
    expect(root.textContent).toContain('<img src=x onerror=boom>');
  });

  it('shows totals but no notes or behaviour names in display mode', async () => {
    await withExample();
    await click(tile(0));
    await click(button('Needed a reminder'));
    expect(status()).toContain('Needed a reminder');

    await go('display');
    expect(root.textContent).toContain('Pupil A');
    expect(root.textContent).toContain('points as a group');
    for (const behaviour of controller.getSnapshot().data.behaviours) {
      expect(root.textContent).not.toContain(behaviour.label);
    }
    expect(root.querySelector('[role="status"]')).toBeNull();

    await go('points');
    expect(status()).toBe(''); // The old message does not come back either.
  });

  it('can show only the group total', async () => {
    await withExample();
    await go('display');
    await click(root.querySelector('input[type="checkbox"]')!);
    expect(root.textContent).not.toContain('Pupil A');
    expect(root.textContent).toContain('37');
  });

  it('deletes all data only after a confirmation inside the page', async () => {
    const native = vi.fn();
    window.alert = window.confirm = window.prompt = native;
    await withExample();
    await go('setup');

    await click(button('Delete all data'));
    expect(root.querySelector('dialog')).not.toBeNull();
    expect(localStorage.getItem(DATA_KEY)).not.toBeNull();
    await click(button('Cancel'));
    expect(root.querySelector('dialog')).toBeNull();
    expect(localStorage.getItem(DATA_KEY)).not.toBeNull();

    await click(button('Delete all data'));
    await click(root.querySelector('dialog button.danger')!);
    expect(localStorage.getItem(DATA_KEY)).toBeNull();
    expect(controller.getSnapshot().data.groups).toEqual([]);
    expect(native).not.toHaveBeenCalled();
  });

  it('offers a copy, and does not overwrite, when saved data is unreadable', async () => {
    localStorage.setItem(DATA_KEY, 'damaged');
    controller = new Controller(createStore(() => localStorage));
    await mount();
    expect(root.querySelector('h1')!.textContent).toBe('Saved data could not be read');
    expect(button('Download a copy')).toBeDefined();
    expect(localStorage.getItem(DATA_KEY)).toBe('damaged');
  });

  it('explains why a bad import was refused and changes nothing', async () => {
    await withExample();
    await go('setup');
    const saved = localStorage.getItem(DATA_KEY);
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['{"app":"other"}'], 'x.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')!.textContent).toContain('Nothing was imported.'),
    );
    expect(localStorage.getItem(DATA_KEY)).toBe(saved);
  });
});
