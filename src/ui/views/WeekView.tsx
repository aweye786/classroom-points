import { useState } from 'preact/hooks';
import type { Controller, Snapshot } from '../../controller';
import { weekCsv } from '../../domain/csv';
import { addDays, formatDay, weekStart } from '../../domain/dates';
import { weekSummary } from '../../domain/totals';
import { downloadText } from '../download';
import { useToday } from '../hooks';

export function WeekView({ controller, snapshot }: { controller: Controller; snapshot: Snapshot }) {
  const [picked, setPicked] = useState<string | null>(null);
  const thisWeek = weekStart(useToday(controller));
  const { group, data } = snapshot;
  if (!group) return <p>Add a group first.</p>;

  const start = picked ?? thisWeek;
  const summary = weekSummary(data, group, start);
  const shown = summary.hasWeekend ? 7 : 5;
  const show = (next: string) => setPicked(next === thisWeek ? null : next);

  return (
    <>
      <div class="row">
        <button type="button" onClick={() => show(addDays(start, -7))}>
          Previous week
        </button>
        <button
          type="button"
          aria-disabled={start >= thisWeek}
          onClick={() => start < thisWeek && show(addDays(start, 7))}
        >
          Next week
        </button>
        <button
          type="button"
          class="primary"
          onClick={() => {
            // The byte order mark tells spreadsheet programs the file is UTF-8.
            downloadText(
              `classroom-points-week-${start}.csv`,
              `\uFEFF${weekCsv(data, group, start)}`,
              'text/csv;charset=utf-8',
            );
            controller.announce('CSV file saved. It contains pupil names, so store it safely.');
          }}
        >
          Download CSV
        </button>
      </div>

      <h2>
        {group.name}, {formatDay(start)} to {formatDay(addDays(start, 6), { year: 'numeric' })}
      </h2>
      <div class="table-scroll" role="region" aria-label="Weekly summary" tabIndex={0}>
        <table>
          <caption class="visually-hidden">Points by day for the week</caption>
          <thead>
            <tr>
              <th scope="col">Pupil</th>
              {summary.days.slice(0, shown).map((day) => (
                <th key={day} scope="col">
                  {formatDay(day, { day: undefined, month: undefined })}
                </th>
              ))}
              <th scope="col">Points</th>
              <th scope="col">Support notes</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.pupil.id}>
                <th scope="row">{row.pupil.name}</th>
                {row.byDay.slice(0, shown).map((points, index) => (
                  <td key={summary.days[index]}>{points}</td>
                ))}
                <td>
                  <strong>{row.totals.points}</strong>
                </td>
                <td>{row.totals.supports}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Whole group</th>
              {summary.byDay.slice(0, shown).map((points, index) => (
                <td key={summary.days[index]}>{points}</td>
              ))}
              <td>
                <strong>{summary.totals.points}</strong>
              </td>
              <td>{summary.totals.supports}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
