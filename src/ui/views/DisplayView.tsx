import type { Controller, Snapshot } from '../../controller';
import { currentEntries, sumEntries, totalsByPupil } from '../../domain/totals';
import { Tally } from '../Tally';

/*
 * The classroom screen. It reads scores only: no behaviour names, no support
 * notes and no messages, and pupils stay in list order rather than ranked.
 */
export function DisplayView({
  controller,
  snapshot,
}: {
  controller: Controller;
  snapshot: Snapshot;
}) {
  const { group, data, prefs } = snapshot;
  const entries = group ? currentEntries(data, group) : [];
  const byPupil = totalsByPupil(entries);
  const total = sumEntries(entries).points;

  return (
    <main class="display">
      <h1 tabIndex={-1}>{group ? group.name : 'No group yet'}</h1>
      {group && (
        <p class={prefs.displayTotalOnly ? 'display-total alone' : 'display-total'}>
          <strong>{total}</strong> {total === 1 ? 'point' : 'points'} as a group
        </p>
      )}
      {group && !prefs.displayTotalOnly && (
        <ul class="grid">
          {group.pupils.map((pupil) => (
            <li key={pupil.id} class="tile">
              <span class="tile-name">{pupil.name}</span>{' '}
              <span class="tile-score">
                <span class="number">{byPupil.get(pupil.id)?.points ?? 0}</span>
                <span class="visually-hidden"> points</span>
              </span>
              <Tally count={byPupil.get(pupil.id)?.points ?? 0} />
            </li>
          ))}
        </ul>
      )}

      <div class="row display-tools">
        {data.groups.length > 1 && (
          <label class="field inline">
            <span>Group</span>
            <select
              value={group?.id}
              onChange={(event) => controller.setPrefs({ activeGroupId: event.currentTarget.value })}
            >
              {data.groups.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label class="choice">
          <input
            type="checkbox"
            checked={prefs.displayTotalOnly}
            onChange={(event) =>
              controller.setPrefs({ displayTotalOnly: event.currentTarget.checked })
            }
          />
          Group total only
        </label>
        {document.fullscreenEnabled && (
          <button
            type="button"
            onClick={() => {
              const change = document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen();
              change.catch(() => {});
            }}
          >
            Full screen
          </button>
        )}
        <a class="button" href="#/points">
          Leave display mode
        </a>
      </div>
    </main>
  );
}
