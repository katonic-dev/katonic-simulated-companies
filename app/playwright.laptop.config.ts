import { defineConfig } from '@playwright/test';

const port = Number(process.env.LAPTOP_E2E_PORT ?? 8863);
const baseURL = `http://localhost:${port}`;
// The app as a person starts it on their own computer: no password chosen, so no sign-in is asked (server/local.ts).

export default defineConfig({
  testDir: 'e2e-laptop',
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
    env: { SICAYA_SERVER_RELOAD: '0', SICAYA_TEST_HOLDS: '1', SICAYA_TEST_VISITORS: '1', SICAYA_PERSIST: '0', SICAYA_REAL: '', SICAYA_PASSWORD: '' },
    url: `${baseURL}/sign-in`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
