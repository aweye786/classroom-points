import { useState } from 'preact/hooks';
import type { Controller, Snapshot } from '../../controller';
import { addDays, formatDay, formatTime, isDayKey } from '../../domain/dates';
import { entriesOnDay, sumEntries, totalsByPupil } from '../../domain/totals';
import { useToday } from '../hooks';

export function DayView({ controller, snapshot }: { controller: Controller; snapshot: Snapshot }) {
  const [picked, setPicked] = useState<string | null>(null);
  const today = useToday(controller);
  const { group, data } = snapshot;
  if (!group) return <p>Add a group first.</p>;

  const day = picked ?? today;
  const entries = entriesOnDay(data, group.id, day);
  const byPupil = totalsByPupil(entries);
  const totals = sumEntries(entries);
  const names = new Map(group.pupils.map((pupil) => [pupil.id, pupil.name]));
  const show = (next: string) => setPicked(next === today ? null : next);

  return (
    <>
      <div class="row">
        <button type="button" onClick={() => show(addDays(day, -1))}>
          Previous day
        </button>
        <label class="field inline">
          <span class="visually-hidden">Date</span>
          <input
            type="date"
            value={day}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (isDayKey(next)) show(next);
            }}
          />
        </label>
        <button
          type="button"
          aria-disabled={day >= today}
          onClick={() => day < today && show(addDays(day, 1))}
        >
          Next day
        </button>
      </div>

      <h2>
        {group.name}, {formatDay(day, { year: 'numeric' })}
      </h2>
      {entries.length === 0 ? (
        <p>Nothing recorded on this day.</p>
      ) : (
        <>
          <div class="table-scroll">
            <table>
              <caption class="visually-hidden">Totals for the day</caption>
              <thead>
                <tr>
                  <th scope="col">Pupil</th>
                  <th scope="col">Points</th>
                  <th scope="col">Positive awards</th>
                  <th scope="col">Support notes</th>
                </tr>
              </thead>
              <tbody>
                {group.pupils.map((pupil) => (
                  <tr key={pupil.id}>
                    <th scope="row">{pupil.name}</th>
                    <td>{byPupil.get(pupil.id)?.points ?? 0}</td>
                    <td>{byPupil.get(pupil.id)?.positives ?? 0}</td>
                    <td>{byPupil.get(pupil.id)?.supports ?? 0}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Whole group</th>
                  <td>{totals.points}</td>
                  <td>{totals.positives}</td>
                  <td>{totals.supports}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <h2>Records, newest first</h2>
          <ul class="records">
            {[...entries].reverse().map((entry) => (
              <li key={entry.id}>
                <time dateTime={entry.at}>{formatTime(entry.at)}</time>
                <span class="grow">
                  <strong>{names.get(entry.pupilId)}</strong> {entry.label}
                  {entry.points !== 0 && ` (${entry.points > 0 ? '+' : '−'}${Math.abs(entry.points)})`}
                </span>
                <button
                  type="button"
                  class="quiet"
                  aria-label={`Remove ${entry.label} for ${names.get(entry.pupilId)} at ${formatTime(entry.at)}`}
                  onClick={() =>
                    controller.dispatch(
                      { type: 'removeEntry', entryId: entry.id },
                      'Record removed. Use Undo to put it back.',
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
