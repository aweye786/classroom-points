# Classroom Points

[![CI](https://github.com/aweye786/classroom-points/actions/workflows/ci.yml/badge.svg)](https://github.com/aweye786/classroom-points/actions/workflows/ci.yml)

A classroom reward and behaviour tracker that runs entirely in your web browser.
There are no accounts, there is no server to sign in to, and nothing you record
is sent anywhere.

**Try it:** https://aweye786.github.io/classroom-points/

It is for teachers, teaching assistants and support staff, including those who
work with small groups in alternative provision and need something quick to use
while standing in a room.

![The points screen on a phone, with one pupil chosen and behaviour buttons at the bottom](docs/points-phone.png)

![Display mode on a classroom screen, showing each pupil's points as a number and as tally marks](docs/display.png)

The names in these pictures are invented example data.

## Features

- One or more groups, each with its own pupils.
- Choose one pupil, several or all of them, then tap a behaviour to give points.
- Your own list of positive behaviours, worth 1 to 10 points each.
- "Needs support" notes, such as "Needed a break". They take no points away
  unless you set them to.
- Undo for recent changes.
- Totals for each pupil and for the whole group.
- A day view with every record, and a Monday to Sunday summary.
- "Start a new week" sets scores to zero and keeps the history.
- Backup and restore as a JSON file, and a weekly summary as CSV.
- Display mode for a classroom screen: scores only, in list order (no ranking),
  with an option to show only the group total.
- Works offline once loaded, and can be installed like an app.
- Layouts from a phone to an interactive whiteboard, in light and dark themes.

## Privacy

- **Data stays on your device.** It is saved in your browser's `localStorage`.
- **The app sends nothing.** It has no analytics, adverts, cookies, web fonts or
  third-party scripts. The built page has a Content Security Policy with
  `connect-src 'none'`, so the browser blocks the page from making data
  requests.
- **Loading the app is a normal web request.** Your browser downloads the app's
  files from whoever hosts it (for example GitHub Pages), and that host can see
  ordinary details such as your IP address. Your records are not part of that.
- **Record as little as possible.** Use first names, initials or nicknames.
  There is deliberately no free-text note about a pupil, and no field for dates
  of birth, needs or photographs.
- **Removing a pupil deletes their records.** "Delete all data" removes
  everything the app has saved in that browser.

### What it does not protect against

- Data is not encrypted or password protected. Anyone who can use the browser
  profile can read it. Use a device with a passcode, and do not use a shared
  account.
- Browser storage is kept per web address, not per folder. If you host the app
  at `username.github.io/classroom-points`, other pages published under
  `username.github.io` can read the same storage. Use your own address if that
  matters to you.
- Exported backups and CSV files contain names. Store and delete them as your
  school requires.

**Schools should check their own data protection policy before recording any
pupil information.** You, or your school, are responsible for the data you put
in.

## Keeping your data safe

Browser storage is not a backup. It can be lost if you clear your browsing data,
use a private window or change device, and some browsers remove data for sites
you have not visited for a while. Export a backup regularly.

## Quick start

You need [Node.js](https://nodejs.org) 24 LTS (24.15.0 or later), or 22.22.2 or
later on Node 22.

```sh
git clone https://github.com/aweye786/classroom-points.git
cd classroom-points
npm install
npm run dev
```

Open the address that Vite prints. To try it without typing names, choose "Try
it with an example group".

| Command           | What it does                              |
| ----------------- | ----------------------------------------- |
| `npm run dev`     | Run a development server                  |
| `npm run build`   | Type-check and build into `dist/`         |
| `npm run preview` | Serve the built site, including offline use |
| `npm test`        | Run the tests                             |
| `npm run icons`   | Redraw the placeholder icons              |

## Using it

1. Add a group, then add pupils in **Set up**.
2. On **Points**, choose pupils and then a behaviour.
3. Open **Display** on the classroom screen. A second tab in the same browser
   updates as you give points.

Keyboard: with focus on a pupil or behaviour button, keys `1` to `9` give the
matching behaviour. `Ctrl+Z` or `Cmd+Z` undoes. `Esc` clears your choice or
leaves display mode.

## Deploy to GitHub Pages

1. Push the repository to GitHub.
2. In the repository, open **Settings**, then **Pages**, and set **Source** to
   **GitHub Actions**.
3. Push to `main`, or run the "Deploy to GitHub Pages" workflow by hand.

The site is then at `https://<username>.github.io/classroom-points/`.

The path is set by `BASE` in `vite.config.ts`. If you rename the repository or
use your own domain, change it to match (`/` for a domain of its own). After an
update, people get the new version once they have closed every tab of the old
one.

## Data format

The backup file and the saved data use the same format.

```json
{
  "app": "classroom-points",
  "version": 1,
  "exportedAt": "2026-01-05T15:30:00.000Z",
  "data": {
    "groups": [
      {
        "id": "g1",
        "name": "Example group",
        "pupils": [{ "id": "p1", "name": "Pupil A" }],
        "period": 1,
        "periodStartDay": "2026-01-05"
      }
    ],
    "behaviours": [{ "id": "b1", "label": "On task", "kind": "positive", "points": 1 }],
    "entries": [
      {
        "id": "e1",
        "groupId": "g1",
        "pupilId": "p1",
        "kind": "positive",
        "label": "On task",
        "points": 1,
        "period": 1,
        "day": "2026-01-05",
        "at": "2026-01-05T09:15:00.000Z"
      }
    ]
  }
}
```

- `kind` is `positive` (1 to 10 points) or `support` (-5 to 0).
- `period` goes up each time a new week is started. Current scores count records
  in the group's current period.
- `day` is the local date on the device that made the record. `at` is UTC.
- Records copy the behaviour's wording and points, so editing a behaviour later
  does not change history.

Names and labels have control characters, direction marks and extra spaces
removed, and one made only of invisible characters counts as blank. Version 1
files saved before this was tightened still load: such characters are removed,
and a blank name becomes "Unnamed pupil", "Unnamed group" or "Unnamed
behaviour".

Import replaces everything, after you confirm. The whole file is checked first:
unknown fields, wrong types, out-of-range values, repeated IDs and records that
point to missing pupils are all refused, and nothing is changed.

CSV exports have one row per pupil and one for the whole group, separated by
commas. Text that a spreadsheet could run as a formula is prefixed with an
apostrophe.

Some spreadsheets expect `;` between values (common where the comma is the
decimal mark), and will then split a line inside a name. An apostrophe is
therefore also added after a `;`, tab, `|` or line break wherever what follows
could be read as a formula: `Bo;=1+1` is written as `Bo;'=1+1`. Ordinary names
are not changed, but the apostrophe is visible in the unusual ones that are.

The limits: such a spreadsheet still shows the columns wrongly, so choose comma
as the separator when you import. A program told to split on something else, such
as spaces or a letter, is not covered, and nor is one that runs formulas from
text that does not start with `=`, `+`, `-`, `@` or their full-width forms.

## Architecture

```
src/
  domain/       Pure logic: types, reducer, undo, totals, dates, import and CSV
  storage/      localStorage wrapper with an in-memory fallback
  controller.ts Joins the domain logic to storage; no page code
  ui/           Preact components
  sw/           Service worker template
tests/          Vitest tests
```

Every change to the data is an action passed to one pure function, `reduce`.
Undo keeps earlier versions in memory; unchanged parts are shared between them.
If saved data cannot be read, the app offers you a copy and will not write over
it.

### Several tabs

Tabs in the same browser share one saved copy of the data, and each save writes
the whole of it. Each tab remembers the text it last loaded or saved, and checks
it before writing.

- A tab with nothing unsaved takes on another tab's changes as they arrive. Its
  undo list is dropped, because its steps lead back to data that no longer
  matches.
- A tab holding changes it could not save keeps them. If another tab saves in
  the meantime, it shows a warning and writes nothing until you choose: export
  this tab's data, keep it (replacing what the other tab saved), or use the
  saved data (dropping this tab's changes).
- The same applies if a tab finds, as it saves, that the data changed without
  it being told.

The theme and "Group total only" follow the latest change in any tab. Which
group a tab shows stays its own choice.

The two versions are deliberately not merged. Matching records by ID is not
enough: one tab may have removed a pupil the other gave points to, or started a
new week, or renamed the same thing differently. Any automatic rule would
sometimes drop or move a record without saying so. The costs of asking are that
one side's changes are lost unless you export them and add them again by hand,
and that display mode, which shows no messages, does not show the warning.

`localStorage` has no locking, so two tabs saving at the very same instant could
still overwrite each other. One person working in one tab at a time cannot do
that.

**Why Preact.** The screens are forms and lists that change often. Preact
updates only what changed, so keyboard focus stays where it is, and it shows all
text as text. It is the only runtime dependency. Vite, TypeScript, Vitest and
jsdom are used to build and test.

The service worker is about 50 lines, and a small plugin in `vite.config.ts`
gives it the list of built files, so no PWA library is needed.

## Accessibility

What the app does:

- Every action works with a keyboard, with a visible focus outline and a skip
  link.
- Awards and other changes are announced through a polite live region.
- Choosing a pupil is shown by a border, background and tick, not colour alone.
- Confirmation dialogs keep focus inside and return it afterwards.
- Reduced-motion settings turn off animation.
- Tally marks are decorative; screen readers get the number.

What has been checked: automated axe checks and scripted keyboard tests in
Chrome, in light and dark themes, with layout checks at 320 and 390 pixels wide.

What has not been checked: testing with screen readers, on real phones and
whiteboards, or in Firefox or Safari. This is not a claim of conformance with
any accessibility standard. Reports of problems are welcome.

## Known limitations

- One device at a time. There is no syncing; move data with a backup file.
- Browser storage is limited. In Chrome it held roughly 20,000 records in
  testing. The app warns you if a change cannot be saved.
- Undo covers the last 50 changes and is lost when the page is closed or
  reloaded, or when the tab takes on changes saved by another tab. Individual
  records can still be removed in the day view.
- Removing a pupil also removes their points from past group totals.

## Roadmap

- Move storage to IndexedDB to hold a longer history.
- Delete records older than a chosen date.
- A printable weekly summary.
- Screen reader testing and fixes.
- Other languages.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE).
