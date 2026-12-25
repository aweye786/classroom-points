import { useRef } from 'preact/hooks';
import type { Controller, Snapshot } from '../../controller';
import { formatDay } from '../../domain/dates';
import { currentEntries, sumEntries, totalsByPupil } from '../../domain/totals';
import type { Behaviour } from '../../domain/types';
import type { Question } from '../ConfirmDialog';
import { AddGroupForm, AddPupilsForm } from '../forms';
import { Tally } from '../Tally';

function PupilTile(props: {
  id: string;
  name: string;
  points: number;
  selected: boolean;
  onToggle: () => void;
}) {
  const previous = useRef(props.points);
  const changes = useRef(0);
  if (previous.current !== props.points) {
    previous.current = props.points;
    changes.current += 1;
  }
  return (
    <button
      type="button"
      class="tile"
      aria-pressed={props.selected}
      data-pupil-id={props.id}
      onClick={props.onToggle}
    >
      <span class="tile-name">{props.name}</span>{' '}
      <span class="tile-score">
        {/* A new key restarts the small "score changed" animation. */}
        <span key={changes.current} class={changes.current ? 'number bump' : 'number'}>
          {props.points}
        </span>
        <span class="visually-hidden"> points</span>
      </span>
      <Tally count={props.points} />
    </button>
  );
}

export function PointsView(props: {
  controller: Controller;
  snapshot: Snapshot;
  selected: ReadonlySet<string>;
  onToggle: (pupilId: string) => void;
  ask: (question: Question) => void;
}) {
  const { controller, snapshot } = props;
  const { group, data } = snapshot;

  if (!group) {
    return (
      <section class="narrow">
        <p class="lead">
          Make a group, add pupils, then tap a pupil and a behaviour to give a point. No account is
          needed, and what you record is saved only in this browser.
        </p>
        <AddGroupForm controller={controller} />
        <p>
          <button type="button" onClick={() => controller.addExampleGroup()}>
            Try it with an example group
          </button>
        </p>
      </section>
    );
  }

  const entries = currentEntries(data, group);
  const byPupil = totalsByPupil(entries);
  const total = sumEntries(entries).points;

  return (
    <>
      <div class="summary">
        <p>
          <strong class="big">{total}</strong> {total === 1 ? 'point' : 'points'} for {group.name}{' '}
          since {formatDay(group.periodStartDay)}
        </p>
        <button
          type="button"
          onClick={() =>
            props.ask({
              title: 'Start a new week?',
              body: `Scores for ${group.name} go back to zero. Past records stay in Day and Week.`,
              confirmLabel: 'Start new week',
              onConfirm: () =>
                controller.dispatch(
                  { type: 'startNewWeek', groupId: group.id, day: controller.today() },
                  'New week started. Scores are back to zero.',
                ),
            })
          }
        >
          Start a new week
        </button>
      </div>

      {group.pupils.length === 0 ? (
        <section class="narrow">
          <p>This group has no pupils yet.</p>
          <AddPupilsForm controller={controller} groupId={group.id} />
        </section>
      ) : (
        <div class="grid" role="group" aria-label="Pupils" data-shortcuts>
          {group.pupils.map((pupil) => (
            <PupilTile
              key={pupil.id}
              id={pupil.id}
              name={pupil.name}
              points={byPupil.get(pupil.id)?.points ?? 0}
              selected={props.selected.has(pupil.id)}
              onToggle={() => props.onToggle(pupil.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** Behaviours in the order they are shown, which is also the order of keys 1 to 9. */
export function shownBehaviours(behaviours: readonly Behaviour[]): Behaviour[] {
  return [
    ...behaviours.filter((b) => b.kind === 'positive'),
    ...behaviours.filter((b) => b.kind === 'support'),
  ];
}

export function pointsLabel(behaviour: Behaviour): string {
  if (behaviour.points > 0) return `+${behaviour.points}`;
  if (behaviour.points < 0) return `−${-behaviour.points}`;
  return 'note';
}

export function AwardBar(props: {
  behaviours: readonly Behaviour[];
  chosen: number;
  onAward: (behaviourId: string) => void;
  onChooseAll: () => void;
  onClear: () => void;
}) {
  const ordered = shownBehaviours(props.behaviours);
  const button = (behaviour: Behaviour) => {
    const key = ordered.indexOf(behaviour) + 1;
    return (
      <button
        key={behaviour.id}
        type="button"
        class={behaviour.kind}
        aria-keyshortcuts={key <= 9 ? String(key) : undefined}
        onClick={() => props.onAward(behaviour.id)}
      >
        {key <= 9 && <kbd aria-hidden="true">{key}</kbd>}
        {behaviour.label} <span class="value">{pointsLabel(behaviour)}</span>
      </button>
    );
  };
  const positive = ordered.filter((b) => b.kind === 'positive');
  const support = ordered.filter((b) => b.kind === 'support');

  return (
    <div class="award" data-shortcuts>
      <div class="row between">
        <p class="chosen">
          {props.chosen ? `${props.chosen} chosen` : 'Choose a pupil to give points.'}
        </p>
        <div class="row">
          <button type="button" class="quiet" onClick={props.onChooseAll}>
            Choose all
          </button>
          {props.chosen > 0 && (
            <button type="button" class="quiet" onClick={props.onClear}>
              Clear
            </button>
          )}
        </div>
      </div>
      {/* Shown only once someone is chosen, so the bar stays small on a phone. */}
      {props.chosen > 0 && (
        <div class="behaviours">
          {positive.length > 0 && (
            <div class="row" role="group" aria-label="Positive behaviours">
              {positive.map(button)}
            </div>
          )}
          {support.length > 0 && (
            <div class="row" role="group" aria-label="Needs support">
              {support.map(button)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
