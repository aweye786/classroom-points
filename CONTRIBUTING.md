# Contributing

Bug reports, fixes and suggestions are welcome.

## Never include real pupil data

Do not put real names, records, screenshots or exported backup files in an issue,
a pull request or a test. Use invented values such as "Pupil A".

## Setting up

You need Node.js 24.15.0 or later (what the CI uses), or 22.22.2 or later on
Node 22.

```sh
npm install
npm run dev
```

Before you open a pull request:

```sh
npm run build
npm test
```

## Rules the project keeps to

- No network requests at runtime. No analytics, CDNs or web fonts.
- No new runtime dependencies without a clear reason.
- Changes to what is stored go through `src/domain/`, with tests. If the data
  format changes, raise the format version and keep older backups readable.
- Show text from users or files with normal rendering only. Never use
  `innerHTML` or `dangerouslySetInnerHTML`.
- No `alert`, `confirm` or `prompt`. Use the in-page confirmation dialog.
- Everything must work with a keyboard, in both themes, at 320 pixels wide.
- Display mode must never show notes or behaviour names.
- Documentation is in plain British English.
