// Playwright config for runs started from the test rig (Tests tab). Not part of the product.
//
// It takes the app's own config (../playwright.config.ts) as it is and changes one thing: how long Playwright
// waits for the test copy of the app to start. The app's config waits 60 seconds. On a busy computer the test
// copy needs about 30 seconds to give its first answer and can need more than 60, and then no test runs at all
// ("Timed out waiting 60000ms from config.webServer"). The rig waits RIG_TEST_START_WAIT seconds (default 180).
//
// The three paths below are the app's own, written out in full, because Playwright reads a relative path
// against the folder of the config file, and this file is in rig/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import base from '../playwright.config';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asked = Number(process.env.RIG_TEST_START_WAIT);
const waitSeconds = Number.isFinite(asked) && asked >= 10 ? asked : 180;
const web = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;

export default {
  ...base,
  testDir: path.resolve(ROOT, base.testDir ?? 'e2e'),
  outputDir: path.resolve(ROOT, base.outputDir ?? 'test-results'),
  webServer: { ...web, cwd: ROOT, timeout: waitSeconds * 1000 },
};
