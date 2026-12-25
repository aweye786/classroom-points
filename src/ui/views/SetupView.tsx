import { useState } from 'preact/hooks';
import type { Controller, Snapshot } from '../../controller';
import { UNDO_STEPS } from '../../domain/history';
import { LIMITS } from '../../domain/limits';
import { parseTransfer, serialise } from '../../domain/transfer';
import type { Behaviour, BehaviourKind } from '../../domain/types';
import type { Theme } from '../../storage/store';
import type { Question } from '../ConfirmDialog';
import { downloadText } from '../download';
import { AddGroupForm, AddPupilsForm } from '../forms';

// Shown wherever a dialog promises undo, so that it promises no more than there is.
const UNDO_NOTE = `You can reverse this with Undo, which only holds the last ${UNDO_STEPS} changes and is emptied if you close or reload the page, or another tab saves a change.`;

interface Props {
  controller: Controller;
  snapshot: Snapshot;
  ask: (question: Question) => void;
}

/**
 * A text box that saves when you leave it or press Enter. The browser sends "change" for both, so
 * there is no key handling, and focus stays where it is after Enter.
 */
function EditableText(props: {
  label: string;
  value: string;
  maxLength: number;
  onSave: (value: string) => boolean;
}) {
  return (
    <label class="field grow">
      <span class="visually-hidden">{props.label}</span>
      <input
        value={props.value}
        maxLength={props.maxLength}
        autoComplete="off"
        onChange={(event) => {
          // If nothing was saved (for example the box was emptied), put the old text back.
          if (!props.onSave(event.currentTarget.value)) event.currentTarget.value = props.value;
        }}
      />
    </label>
  );
}

function Groups({ controller, snapshot, ask }: Props) {
  const { data, group } = snapshot;
  return (
    <section aria-labelledby="groups-heading">
      <h2 id="groups-heading">Groups</h2>
      <ul class="edit-list">
        {data.groups.map((item) => (
          <li key={item.id}>
            <EditableText
              label={`Name of group ${item.name}`}
              value={item.name}
              maxLength={LIMITS.nameLength}
              onSave={(name) =>
                controller.dispatch(
                  { type: 'renameGroup', groupId: item.id, name },
                  'Group renamed.',
                )
              }
            />
            {item.id !== group?.id && (
              <button
                type="button"
                aria-label={`Use ${item.name}`}
                onClick={() => controller.setPrefs({ activeGroupId: item.id })}
              >
                Use
              </button>
            )}
            <button
              type="button"
              aria-label={`Delete group ${item.name}`}
              onClick={() =>
                ask({
                  title: `Delete ${item.name}?`,
                  body: `The group, its pupils and all its records are deleted. ${UNDO_NOTE}`,
                  confirmLabel: 'Delete group',
                  danger: true,
                  onConfirm: () =>
                    controller.dispatch(
                      { type: 'removeGroup', groupId: item.id },
                      `${item.name} deleted.`,
                    ),
                })
              }
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <AddGroupForm controller={controller} />
    </section>
  );
}

function Pupils({ controller, snapshot, ask }: Props) {
  const { group } = snapshot;
  if (!group) return null;
  return (
    <section aria-labelledby="pupils-heading">
      <h2 id="pupils-heading">Pupils in {group.name}</h2>
      <ul class="edit-list">
        {group.pupils.map((pupil) => (
          <li key={pupil.id}>
            <EditableText
              label={`Name of ${pupil.name}`}
              value={pupil.name}
              maxLength={LIMITS.nameLength}
              onSave={(name) =>
                controller.dispatch(
                  { type: 'renamePupil', groupId: group.id, pupilId: pupil.id, name },
                  'Name changed.',
                )
              }
            />
            <button
              type="button"
              aria-label={`Remove ${pupil.name}`}
              onClick={() =>
                ask({
                  title: `Remove ${pupil.name}?`,
                  body: `Their points and notes are deleted too. ${UNDO_NOTE}`,
                  confirmLabel: 'Remove pupil',
                  danger: true,
                  onConfirm: () =>
                    controller.dispatch(
                      { type: 'removePupil', groupId: group.id, pupilId: pupil.id },
                      `${pupil.name} removed.`,
                    ),
                })
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <AddPupilsForm controller={controller} groupId={group.id} />
    </section>
  );
}

function BehaviourRow({ controller, item }: { controller: Controller; item: Behaviour }) {
  const positive = item.kind === 'positive';
  const range = positive ? LIMITS.positivePoints : LIMITS.supportPoints;
  const save = (label: string, points: number) =>
    controller.dispatch(
      { type: 'updateBehaviour', behaviourId: item.id, label, points },
      'Behaviour saved.',
    );
  return (
    <li>
      <EditableText
        label={`Wording of ${item.label}`}
        value={item.label}
        maxLength={LIMITS.labelLength}
        onSave={(label) => save(label, item.points)}
      />
      <label class="field inline">
        <span>
          {positive ? 'Points' : 'Points taken'}
          {/* Heard but not seen: every row would otherwise have the same label. */}
          <span class="visually-hidden"> for {item.label}</span>
        </span>
        <input
          type="number"
          inputMode="numeric"
          class="small"
          min={positive ? range.min : 0}
          max={positive ? range.max : -range.min}
          value={Math.abs(item.points)}
          onChange={(event) => {
            const entered = Math.abs(event.currentTarget.valueAsNumber);
            if (Number.isNaN(entered) || !save(item.label, positive ? entered : -entered)) {
              event.currentTarget.value = String(Math.abs(item.points));
            }
          }}
        />
      </label>
      <button
        type="button"
        aria-label={`Remove behaviour ${item.label}`}
        onClick={() =>
          controller.dispatch(
            { type: 'removeBehaviour', behaviourId: item.id },
            `${item.label} removed. Past records keep it.`,
          )
        }
      >
        Remove
      </button>
    </li>
  );
}

function Behaviours({ controller, snapshot }: Props) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<BehaviourKind>('positive');
  const { behaviours } = snapshot.data;
  const list = (which: BehaviourKind) => (
    <ul class="edit-list">
      {behaviours
        .filter((item) => item.kind === which)
        .map((item) => (
          <BehaviourRow key={item.id} controller={controller} item={item} />
        ))}
    </ul>
  );
  return (
    <section aria-labelledby="behaviours-heading">
      <h2 id="behaviours-heading">Behaviours</h2>
      <h3>Positive</h3>
      {list('positive')}
      <h3>Needs support</h3>
      <p class="hint">These are recorded as notes. They take no points away unless you set some.</p>
      {list('support')}
      <form
        class="row"
        onSubmit={(event) => {
          event.preventDefault();
          const added = controller.dispatch(
            {
              type: 'addBehaviour',
              id: controller.newId(),
              label,
              kind,
              points: kind === 'positive' ? 1 : 0,
            },
            'Behaviour added.',
          );
          if (added) setLabel('');
          else controller.announce(`Type a behaviour. You can have up to ${LIMITS.behaviours}.`);
        }}
      >
        <label class="field grow">
          <span>New behaviour</span>
          <input
            value={label}
            maxLength={LIMITS.labelLength}
            autoComplete="off"
            onInput={(event) => setLabel(event.currentTarget.value)}
          />
        </label>
        <label class="field">
          <span>Type</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.currentTarget.value as BehaviourKind)}
          >
            <option value="positive">Positive</option>
            <option value="support">Needs support</option>
          </select>
        </label>
        <button type="submit" class="primary">
          Add behaviour
        </button>
      </form>
    </section>
  );
}

function YourData({ controller, snapshot, ask }: Props) {
  const [error, setError] = useState('');

  const importFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setError('');
    let source = '';
    try {
      // Check the size before reading, so a huge file is never loaded.
      if (file.size <= LIMITS.importCharacters) source = await file.text();
    } catch {
      setError('The file could not be read.');
      return;
    } finally {
      input.value = ''; // Lets the same file be chosen again.
    }
    const result = source
      ? parseTransfer(source)
      : { ok: false as const, error: 'The file is empty or too big.' };
    if (!result.ok) {
      setError(`Nothing was imported. ${result.error}`);
      controller.announce('Nothing was imported.');
      return;
    }
    const pupils = result.data.groups.reduce((sum, g) => sum + g.pupils.length, 0);
    ask({
      title: 'Replace everything with this file?',
      body: `The file has ${result.data.groups.length} group(s), ${pupils} pupil(s) and ${result.data.entries.length} record(s). What is in the app now is replaced. ${UNDO_NOTE}`,
      confirmLabel: 'Replace with file',
      danger: true,
      onConfirm: () =>
        controller.dispatch({ type: 'replaceAll', data: result.data }, 'File imported.'),
    });
  };

  return (
    <section aria-labelledby="data-heading">
      <h2 id="data-heading">Your data</h2>
      <p>
        Data stays on this device. It is saved in this browser only, and the app sends nothing
        anywhere. Anyone who can use this browser can see it, so use a device with a passcode. Check
        your school’s data protection policy before you record pupil information.
      </p>
      <div class="row">
        <button
          type="button"
          onClick={() => {
            const now = controller.now();
            downloadText(
              `classroom-points-${controller.today()}.json`,
              serialise(snapshot.data, now),
              'application/json',
            );
            controller.announce('Backup saved. It contains pupil names, so store it safely.');
          }}
        >
          Export a backup (JSON)
        </button>
        <button type="button" onClick={() => controller.addExampleGroup()}>
          Add an example group
        </button>
      </div>
      <label class="field">
        <span>Import a backup file</span>
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => void importFile(event.currentTarget)}
        />
      </label>
      {error && (
        <p class="notice error" role="alert">
          {error}
        </p>
      )}
      <p>
        <button
          type="button"
          class="danger"
          onClick={() =>
            ask({
              title: 'Delete all data?',
              body: 'Every group, pupil and record on this device is deleted. This cannot be undone. Export a backup first if you want to keep anything.',
              confirmLabel: 'Delete all data',
              danger: true,
              onConfirm: () => controller.deleteAll(),
            })
          }
        >
          Delete all data
        </button>
      </p>
    </section>
  );
}

export function SetupView(props: Props) {
  const themes: [Theme, string][] = [
    ['system', 'Match device'],
    ['light', 'Light (whiteboard)'],
    ['dark', 'Dark (chalkboard)'],
  ];
  return (
    <div class="setup">
      <Groups {...props} />
      <Pupils {...props} />
      <Behaviours {...props} />
      <section aria-labelledby="look-heading">
        <h2 id="look-heading">Appearance</h2>
        <fieldset class="row">
          <legend>Theme</legend>
          {themes.map(([value, label]) => (
            <label key={value} class="choice">
              <input
                type="radio"
                name="theme"
                checked={props.snapshot.prefs.theme === value}
                onChange={() => props.controller.setPrefs({ theme: value })}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </section>
      <YourData {...props} />
    </div>
  );
}
