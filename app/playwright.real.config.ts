// The real-mode tests (e2e-real): the app in real mode on 8871 with its Thornmere on 8227, on the stub agent.
// No model is called and no model key is read.
//
//   npm run test:real                         the dev app (Vite), as `npm run dev:real` runs it
//   REAL_E2E_BUILT=1 npm run test:real        the built app (run `npm run build` first)
//
// Never run it at the same time as `npm run test:e2e`. When a run ends nothing listens on 8871 or 8227.
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const port = Number(process.env.REAL_E2E_PORT ?? 8871);
const companyPort = Number(process.env.REAL_E2E_COMPANY_PORT ?? 8227);
const baseURL = `http://localhost:${port}`;
const built = process.env.REAL_E2E_BUILT === '1';
const stub = `${path.resolve('real', 'worker', 'stub_agent.py')}:draft`;
// No password ships with the app, and without one a laptop copy asks for no sign-in (server/local.ts). These tests read
// the sign-in page and sign in through it, so they start the app with a password of their own, as e2e does.
process.env.SICAYA_PASSWORD ||= 'for-these-tests-only';

// Playwright takes no snapshot of the page when a test ends on an error or on its time limit: the Connect page can be
// showing the company key at that moment. (A failed expect on a locator still brings its own, so none runs while the
// key is shown.) The test workers get this setting too.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

export default defineConfig({
  testDir: 'e2e-real',
  outputDir: `test-results/real-${port}`,
  fullyParallel: false,
  workers: 1,
  // A real company takes its time to start (up to three minutes on a busy computer), and each case starts a Python worker.
  timeout: 300_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'msedge',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
    reducedMotion: 'reduce',
  },
  projects: [{ name: 'edge', use: { channel: 'msedge' } }],
  webServer: {
    command: built ? 'node dist-server/index.js' : `node tools/dev-real.mjs --port ${port}`,
    env: {
      PORT: String(port),
      SICAYA_PORT: String(port),
      SICAYA_REAL: 'thornmere',
      SICAYA_PASSWORD: process.env.SICAYA_PASSWORD,
      SICAYA_THORNMERE_PORT: String(companyPort),
      SICAYA_OWN_AGENT: stub,
      SICAYA_PERSIST: '0',
      SICAYA_SERVER_RELOAD: '0',
      // Never with the test holds (the app refuses the two together), and never with a model.
      SICAYA_TEST_HOLDS: '',
      MODEL_BASE_URL: '',
      MODEL_NAME: '',
      MODEL_API_KEY: '',
      SICAYA_MODEL_ENV_FILE: '',
      // Settings left in the shell never reach these tests: an empty value means "not set" (server/real/config.ts).
      SICAYA_RATE_WAIT_SECONDS: '',
      SICAYA_RATE_RETRIES: '',
      SICAYA_AGENT_LABEL: '',
      SICAYA_AGENT_BUILT_WITH: '',
      SICAYA_AGENT_PYTHON: '',
      SICAYA_CASES_DIR: '',
      SICAYA_THORNMERE_DIR: '',
      SICAYA_THORNMERE_PYTHON: '',
      // These two have no "empty means not set" (server/data.ts, server/runs/engine.ts), so they get their usual value.
      SICAYA_DATA_DIR: path.resolve('server', 'data'),
      SICAYA_RUN_STEP_MS: '700',
    },
    url: `${baseURL}/sign-in`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
