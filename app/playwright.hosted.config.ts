// The tests of the hosted copy (e2e-hosted): the app with SICAYA_HOSTED=1 on 8872, and beside it a stand-in for
// Microsoft, Google and GitHub on 8873 (e2e-hosted/stand-in.ts). Nobody signs in at any of the three: no real account, no
// real sign-in service and no network beyond this computer is used. The secrets are made for one run (settings.ts).
//
//   npm run test:hosted                          the dev app (Vite)
//   HOSTED_E2E_BUILT=1 npm run test:hosted       the built app (run `npm run build` first)
//   HOSTED_E2E_GITHUB_OPEN=1 npm run test:hosted the copy where GitHub is open to anyone (with or without the line above)
//
// Never run it at the same time as itself. When a run ends nothing listens on 8872 or 8873.
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { baseURL, blockedFile, clients, githubOpen, INVITED, invitedFile, issuers, LIMITS, OWNERS, port, sessionSecret, standInBase, standInPort } from './e2e-hosted/settings';

const built = process.env.HOSTED_E2E_BUILT === '1';

// The invitation list has to be there before the app starts. Only the main process writes it: a test worker that
// loads this file again must not put the list back in the middle of a test.
if (process.env.TEST_WORKER_INDEX === undefined) {
  fs.mkdirSync(path.dirname(invitedFile), { recursive: true });
  fs.writeFileSync(invitedFile, `# The invitation list of the hosted tests. Nobody on it exists.\n${INVITED.join('\n')}\n`);
  fs.writeFileSync(blockedFile, '# The block list of the hosted tests. Empty unless a test fills it.\n');
}

export default defineConfig({
  testDir: 'e2e-hosted',
  // The first page of the dev app, opened once before the tests (e2e-hosted/warm-up.ts).
  globalSetup: './e2e-hosted/warm-up.ts',
  outputDir: `test-results/hosted-${port}`,
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'msedge',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
    reducedMotion: 'reduce',
  },
  projects: [{ name: 'edge', use: { channel: 'msedge' } }],
  webServer: [
    {
      command: 'node e2e-hosted/stand-in.ts',
      env: { SICAYA_STAND_IN: JSON.stringify({ port: standInPort, clients }) },
      url: `${standInBase}/control/seen`,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: built ? 'node dist-server/index.js' : `npm run dev -- --port ${port} --strictPort`,
      env: {
        PORT: String(port),
        SICAYA_PORT: String(port),
        SICAYA_HOSTED: '1',
        SICAYA_PUBLIC_URL: baseURL,
        SICAYA_SESSION_SECRET: sessionSecret,
        SICAYA_SESSION_DAYS: '',
        SICAYA_INVITED_FILE: invitedFile,
        SICAYA_MICROSOFT_CLIENT_ID: clients.microsoft.id,
        SICAYA_MICROSOFT_CLIENT_SECRET: clients.microsoft.secret,
        SICAYA_MICROSOFT_AUTHORITY: issuers.microsoft,
        SICAYA_GOOGLE_CLIENT_ID: clients.google.id,
        SICAYA_GOOGLE_CLIENT_SECRET: clients.google.secret,
        SICAYA_GOOGLE_ISSUER: issuers.google,
        SICAYA_GITHUB_CLIENT_ID: clients.github.id,
        SICAYA_GITHUB_CLIENT_SECRET: clients.github.secret,
        SICAYA_GITHUB_URL: issuers.github,
        // HOSTED_E2E_GITHUB_OPEN=1: the copy where anyone with a GitHub account signs in (e2e-hosted/open.spec.ts).
        SICAYA_GITHUB_OPEN: githubOpen ? '1' : '',
        // The block list and the limits for one person (e2e-hosted/limits.spec.ts).
        SICAYA_BLOCKED_FILE: blockedFile,
        // The owners, who keep the people on the People screen (e2e-hosted/people.spec.ts).
        SICAYA_OWNERS: OWNERS.join(','),
        SICAYA_REMOVED_KEEP_DAYS: '',
        SICAYA_RECORD_KEEP_MONTHS: '',
        SICAYA_LIMIT_COMPANIES: String(LIMITS.companies),
        SICAYA_LIMIT_RUNS: String(LIMITS.runs),
        SICAYA_LIMIT_CASES_A_RUN: String(LIMITS.casesARun),
        SICAYA_LIMIT_CASES_A_MINUTE: String(LIMITS.casesAMinute),
        // No limit on the app's time here: the same few people make every request of the tests, as fast as they go.
        // The limit itself is tried in guards.spec.ts and, on the running app, by tools/check-hosted.mjs.
        SICAYA_LIMIT_BUSY_SECONDS: '60',
        SICAYA_LIMIT_DATA_MB: '',
        SICAYA_LIMIT_OPEN_PEOPLE: '',
        // A hosted copy does not start with the switches of the other tests, nor in real mode (server/hosted.ts).
        SICAYA_TEST_HOLDS: '',
        SICAYA_TEST_VISITORS: '',
        SICAYA_REAL: '',
        SICAYA_PERSIST: '0',
        SICAYA_SERVER_RELOAD: '0',
        SICAYA_DATA_DIR: path.resolve('server', 'data'),
      },
      url: `${baseURL}/sign-in`,
      reuseExistingServer: false,
      // Three minutes to start: on a busy computer the dev app has not been up inside one.
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
