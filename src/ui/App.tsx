import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Controller } from '../controller';
import { serialise } from '../domain/transfer';
import { DATA_KEY, PREFS_KEY } from '../storage/store';
import { ConfirmDialog, type Question } from './ConfirmDialog';
import { downloadText } from './download';
import { useFocusRescue, useRoute, useSnapshot, type Route } from './hooks';
import { DayView } from './views/DayView';
import { DisplayView } from './views/DisplayView';
import { AwardBar, PointsView, shownBehaviours } from './views/PointsView';
import { SetupView } from './views/SetupView';
import { WeekView } from './views/WeekView';

const TITLES: Record<Route, string> = {
  points: 'Points',
  day: 'Day',
  week: 'Week',
  setup: 'Set up',
  display: 'Display mode',
};
const NAV: Route[] = ['points', 'day', 'week', 'setup', 'display'];

export function App({ controller }: { controller: Controller }) {
  const snapshot = useSnapshot(controller);
  const route = useRoute();
  useFocusRescue();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [question, setQuestion] = useState<Question | null>(null);
  const firstRoute = useRef(true);
  const { group, data, prefs, message } = snapshot;

  // Only count pupils who are still in the group being shown.
  const chosen = group ? group.pupils.filter((p) => selected.has(p.id)).map((p) => p.id) : [];

  useEffect(() => {
    document.title = `${TITLES[route]} · Classroom Points`;
    setSelected(new Set());
    setQuestion(null);
    if (firstRoute.current) firstRoute.current = false;
    else {
      // Old messages do not follow to a new page. This matters most for display mode,
      // because messages can name pupils and behaviours.
      controller.clearMessage();
      document.querySelector<HTMLElement>('h1')?.focus();
    }
  }, [route, controller]);

  useEffect(() => {
    if (prefs.theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PREFS_KEY) controller.prefsChanged();
      if (event.key === null || event.key === DATA_KEY) controller.storageChanged();
    };
    // A page brought back by the Back button missed any events while it was away.
    const onShow = () => {
      controller.prefsChanged();
      controller.storageChanged();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onShow);
    };
  }, [controller]);

  // The bar's buttons disappear once nobody is chosen, so hand focus back to a pupil first.
  const leaveAwardBar = (pupilId: string | undefined) => {
    if (!document.activeElement?.closest('.award') || !pupilId) return;
    document
      .querySelector<HTMLElement>(`[data-pupil-id="${pupilId}"]`)
      ?.focus({ preventScroll: true });
  };

  const award = (behaviourId: string, focusedPupil?: string) => {
    const pupils = chosen.length ? chosen : focusedPupil ? [focusedPupil] : [];
    if (!pupils.length) controller.announce('Choose a pupil first, then a behaviour.');
    else if (controller.award(pupils, behaviourId)) {
      leaveAwardBar(pupils[0]);
      setSelected(new Set());
    }
  };

  // Keyboard shortcuts. The listener is replaced on each render so it sees current state.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (question || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : document.body;
      const typing = target.closest('input, textarea, select');

      if (event.key === 'Escape') {
        if (route === 'display') window.location.hash = '#/points';
        else if (chosen.length) setSelected(new Set());
        return;
      }
      if (route === 'display' || typing) return;

      if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
        event.preventDefault();
        controller.undo();
        return;
      }
      // Number keys work only while focus is on a pupil or behaviour button.
      if (route !== 'points' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
        return;
      }
      if (!target.closest('[data-shortcuts]') || !/^[1-9]$/.test(event.key)) return;
      const behaviour = shownBehaviours(data.behaviours)[Number(event.key) - 1];
      if (!behaviour) return;
      event.preventDefault();
      award(behaviour.id, target.closest<HTMLElement>('[data-pupil-id]')?.dataset.pupilId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (snapshot.unreadable !== null) {
    return (
      <main class="narrow">
        <h1>Saved data could not be read</h1>
        <p>
          Something is saved in this browser, but this version of the app cannot open it. It has not
          been changed. Download a copy before you delete it.
        </p>
        <div class="row">
          <button
            type="button"
            class="primary"
            onClick={() =>
              downloadText(
                'classroom-points-unreadable.json',
                snapshot.unreadable ?? '',
                'application/json',
              )
            }
          >
            Download a copy
          </button>
          <button
            type="button"
            class="danger"
            onClick={() =>
              setQuestion({
                title: 'Delete the saved data?',
                body: 'This cannot be undone.',
                confirmLabel: 'Delete and start again',
                danger: true,
                onConfirm: () => controller.deleteAll(),
              })
            }
          >
            Delete and start again
          </button>
        </div>
        {question && <ConfirmDialog question={question} onClose={() => setQuestion(null)} />}
      </main>
    );
  }

  if (route === 'display') return <DisplayView controller={controller} snapshot={snapshot} />;

  const viewProps = { controller, snapshot, ask: setQuestion };
  const idle = !message.text && !snapshot.undoable;

  return (
    <>
      <a
        class="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault(); // The address hash is used for pages, so only move focus.
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header>
        <span class="brand">Classroom Points</span>
        {data.groups.length > 0 && (
          <label class="field inline group-picker">
            <span class="picker-label">Group</span>
            <select
              value={group?.id}
              onChange={(event) => {
                setSelected(new Set());
                controller.setPrefs({ activeGroupId: event.currentTarget.value });
              }}
            >
              {data.groups.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <nav aria-label="Pages">
          {NAV.map((item) => (
            <a key={item} href={`#/${item}`} aria-current={item === route ? 'page' : undefined}>
              {item === 'display' ? 'Display' : TITLES[item]}
            </a>
          ))}
        </nav>
      </header>

      {!snapshot.persistent && (
        <p class="banner">
          This browser is not letting the app save. What you record will be lost when you close the
          page. Export a backup before you leave.
        </p>
      )}
      {snapshot.unsaved === 'failed' && (
        <p class="banner" role="alert">
          The last change could not be saved, probably because storage is full. Export a backup now.
        </p>
      )}
      {snapshot.unsaved === 'conflict' && (
        <div class="banner">
          <p role="alert">
            Another tab changed or deleted the saved data, and this tab has changes that are not
            saved. Nothing in this tab will be saved until you choose which to keep.
          </p>
          <div class="row">
            <button
              type="button"
              onClick={() => {
                downloadText(
                  `classroom-points-this-tab-${controller.today()}.json`,
                  serialise(data, controller.now()),
                  'application/json',
                );
                controller.announce('Backup saved. It contains pupil names, so store it safely.');
              }}
            >
              Export this tab’s data
            </button>
            <button
              type="button"
              onClick={() =>
                setQuestion({
                  title: 'Keep this tab’s data?',
                  body: 'It replaces what is saved now. Changes made in the other tab are lost.',
                  confirmLabel: 'Replace saved data',
                  danger: true,
                  onConfirm: () => controller.keepThisTabsData(),
                })
              }
            >
              Keep this tab’s data
            </button>
            <button
              type="button"
              onClick={() =>
                setQuestion({
                  title: 'Use the saved data?',
                  body: 'The unsaved changes in this tab are lost. Export this tab’s data first if you want to keep them.',
                  confirmLabel: 'Discard this tab’s changes',
                  danger: true,
                  onConfirm: () => controller.useSavedData(),
                })
              }
            >
              Use the saved data
            </button>
          </div>
        </div>
      )}

      <main id="main" tabIndex={-1}>
        <h1 tabIndex={-1} class={route === 'points' ? 'page-points' : undefined}>
          {TITLES[route]}
        </h1>
        {route === 'points' && (
          <PointsView
            {...viewProps}
            selected={new Set(chosen)}
            onToggle={(id) => {
              const next = new Set(chosen);
              if (!next.delete(id)) next.add(id);
              setSelected(next);
            }}
          />
        )}
        {route === 'day' && <DayView controller={controller} snapshot={snapshot} />}
        {route === 'week' && <WeekView controller={controller} snapshot={snapshot} />}
        {route === 'setup' && <SetupView {...viewProps} />}
      </main>

      <footer>
        <p>
          Data stays on this device. <a href="#/setup">Export or delete it in Set up.</a>
        </p>
      </footer>

      <section class="dock" aria-label="Awards and undo">
        {route === 'points' && group && group.pupils.length > 0 && (
          <AwardBar
            behaviours={data.behaviours}
            chosen={chosen.length}
            onAward={(id) => award(id)}
            onChooseAll={() => setSelected(new Set(group.pupils.map((p) => p.id)))}
            onClear={() => {
              leaveAwardBar(chosen[0]);
              setSelected(new Set());
            }}
          />
        )}
        <div class={idle ? 'status idle' : 'status'}>
          <p role="status" aria-live="polite" class="grow">
            {/* A new key makes screen readers announce the same words again. */}
            <span key={message.seq}>{message.text}</span>
          </p>
          {/* Left out while the bar is out of sight, so that focus never lands on nothing. */}
          {!idle && (
            <button
              type="button"
              // Not "disabled", which would throw keyboard focus away after the last undo.
              aria-disabled={!snapshot.undoable}
              aria-keyshortcuts="Control+Z Meta+Z"
              title={snapshot.undoable ? `Undo: ${snapshot.undoable}` : undefined}
              onClick={() => controller.undo()}
            >
              Undo
            </button>
          )}
        </div>
      </section>

      {question && <ConfirmDialog question={question} onClose={() => setQuestion(null)} />}
    </>
  );
}
