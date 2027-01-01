import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 8861);
const baseURL = `http://localhost:${port}`;
// No password ships with the app, and without one a laptop copy asks for no sign-in (server/local.ts). These tests
// cover the sign-in page and its form, so they start the app with a password of their own. e2e-laptop covers the rest.
process.env.SICAYA_PASSWORD ||= 'for-these-tests-only';

export default defineConfig({
  testDir: 'e2e',
  // One folder per port, so builders running tests at the same time never clear each other's results.
  outputDir: `test-results/${port}`,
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
    // The look has motion (src/styles/look.css). Tests ask for less motion, so nothing is measured mid-move.
    reducedMotion: 'reduce',
  },
  projects: [{ name: 'edge', use: { channel: 'msedge' } }],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    // A test server never rebuilds the back end during a run (see vite.config.ts), and accepts holdAt in POST /api/runs.
    // SICAYA_TEST_VISITORS opens POST /api/session/test-visitor, so e2e/visitors.spec.ts can hold two visitors.
    // SICAYA_REAL is empty on purpose: a variable left in the shell never puts these tests in real mode.
    env: { SICAYA_SERVER_RELOAD: '0', SICAYA_TEST_HOLDS: '1', SICAYA_TEST_VISITORS: '1', SICAYA_PERSIST: '0', SICAYA_REAL: '', SICAYA_PASSWORD: process.env.SICAYA_PASSWORD },
    url: `${baseURL}/sign-in`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
