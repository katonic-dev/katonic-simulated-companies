# Sicaya test rig

A local test rig for the Sicaya demo app: the built front end and its dummy back end behind one address, with a
console beside it for walking the journey A to I by hand, comparing with the reference screenshots, marking each
checkpoint, switching faults on, and running the automated tests. It is a tool for testers, not part of the product.
Plain JavaScript and Node built-ins only; no build step and no dependency of its own.

## Start and stop

- Double-click `rig\Start-Sicaya-Rig.cmd`. It starts the rig and opens the console in the default browser.
- Or, from the project folder: `npm run rig` (or `node rig/server.mjs`). Add `-- --open` to open the browser.
- `--no-build` uses the build as it is. Without it the rig runs `npm run build` first when `dist/` or `dist-server/`
  is missing or older than anything under `src/`, `server/`, `shared/` or `index.html` (about a minute).
- Stop: Ctrl+C in the rig's window, or close the window. The app stops with it, and so does a test run that is going.
  The app also stops if the rig is killed (it watches the rig through its stdin).

## Addresses and ports

| What | Address | Change it with |
|---|---|---|
| The console | http://localhost:8850/rig | `RIG_PORT` (default 8850) |
| The app, through the rig | http://localhost:8850/ | the same port |
| The app's own port (inner, 127.0.0.1 only) | 127.0.0.1:8859 | `RIG_APP_PORT` (default 8859) |
| Playwright runs from the Tests tab | its own copy on 8880 | `RIG_TEST_PORT` (default 8880) |
| Where marks, reports and test results are kept | `rig\results\` | `RIG_RESULTS` |

The rig starts the app with a password of its own (`SICAYA_PASSWORD`, `for-the-rig-only` unless you set one), so
the sign-in page and its form are there to walk. On its own, with no password, the app asks for no sign-in on the
computer it runs on.

Everything is bound to 127.0.0.1 only. The app is used at http://localhost:8850/ exactly as on its own: every
request outside `/rig` passes through unchanged (method, body, status, headers, cookies).

## The console

Most of the width is the app in a frame. Above it: the frame's address (it follows clicks in the app), Back, Forward,
Reload, a field to type an address, Open the app in a new tab, and the size: Fit (fills the space at true size),
1440 x 900 (the size the screens were designed and tested at), 1280, 1024, 768, 390. A size larger than the space is
scaled down to fit and the scale is shown. "Fold the panel" gives the frame the whole width.

- **Journey**: the 38 checkpoints of `rig\journey.json`, grouped by step A to I, one per reference screenshot in
  `docs\journey\`. Each says what to do and what must be seen. "Go" opens its address where it has a fixed one;
  "Reference" shows its screenshot over the frame (Escape or "Close the reference" to go back); Pass, Fail, Skip and
  a note. Marks are kept by the rig server in `rig\results\session-current.json`, so a reload loses nothing.
  "Start a new test session" files the current one as `rig\results\session-<yyyy-mm-dd>-<n>.json`.
- **State**: who is signed in, which companies are started, how many runs exist. Sign in as the demo account, Log
  out, Reset the data (POST /api/reset: data back to the seed, sessions stay), Restart the back end (sessions are gone;
  the data is kept in `.sicaya-state\8859.json` and comes back, as it would after a restart in a live demo). "Put the app in this state": twelve buttons, each from reset data, through the app's
  own API, then the frame moves to the page that shows the state.
- **Calls**: the last 500 API calls that passed through, newest first: time, call, status, milliseconds. "200 (404
  quiet)" is the app's quiet read (the real status is in `X-Sicaya-Status`). Calls made by the console are tagged
  "console"; a faulted call is tagged with its fault. Click a row for the request and the answer (JSON under 64 KB).
- **Faults**: delay every API call; fail the next call (500, "Fault switched on in the test rig."); fail every call
  whose path contains a text, with a status; end the session at the next call (401 and the cookie cleared, as when a
  session runs out). While any is on, a red bar across the top says which.
- **Tests**: "Run the journey test" (about a minute) and "Run all the tests" (about twenty minutes, 184 tests). Playwright starts
  its own copy of the app on the test port, so the rig's data is untouched. The rig runs Playwright with its own
  config, `rig\playwright.rig.config.ts`: the app's config with a longer wait for that copy to start (180 s, or
  RIG_TEST_START_WAIT seconds; the app's own config waits 60 s, which ran out on a busy computer and no test ran). If
  the copy still does not start, the result says "NOT STARTED ... nothing was tested" instead of FAILED. One run at a time. The output streams in;
  the last result is kept in `rig\results\tests-last.json` and `tests-last.log`.
- **Report**: the totals, the failed checkpoints with their notes, the tester's name, and "Save the report", which
  writes `rig\results\SICAYA-RIG-TEST-REPORT-<yyyy-mm-dd>-<n>.md` and downloads it.

## The rig's own endpoints

Under `/rig/api/` with no session: `state`, `journey`, `calls` (GET, DELETE), `faults`, `restart`, `reset`,
`presets/<id>`, `marks`, `marks/new-session`, `report`, `report/<file>`, `tests`. The reference screenshots are served
read only at `/rig/reference/<file>`.

## Check the rig itself

`node rig/selfcheck.mjs` starts the rig on 8855 (app 8852, tests 8881), drives the console with Playwright on the
installed Edge (headless) and prints PASS or FAIL per check; screenshots go to `rig\results\selfcheck\`. Add
`--skip-tests` to leave out the journey test run (saves a minute).

## Limits

- The rig hosts the **built** app (`npm start`), not the dev server; the e2e tests run the dev server.
- The app runs with `SICAYA_TEST_HOLDS=1`, so `holdAt` is accepted (the held-run state needs it). Nothing else in
  the app changes.
- Faults touch `/api` calls only, and never the console's own calls (marked `X-Rig: 1`), so the tester's next click
  in the app is the one that meets the fault.
- "End the session now" ends the session at the back end and clears the cookie in the browser; the app sees a 401.
- Clipboard buttons in the app (Copy, Share proof) need the page to be allowed to write the clipboard; in a normal
  browser on localhost they work, but nothing in the console shows what was copied.
- The Agent select on Cases is preselected only when "See the cases" of a template page sent you there; "Go" on a
  typed address cannot do that, so checkpoint 23 has no Go.
- The record of calls and the faults live in the rig's memory and go when the rig stops; marks and reports stay in
  `rig\results\`.
