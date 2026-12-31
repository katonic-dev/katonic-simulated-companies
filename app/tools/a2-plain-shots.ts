// Builder A2: screenshots of the plain copies of screens 2, 3, 11, 14 at 1440 px, cut in slices, for comparing
// with the app (e2e/tabs-visual.spec.ts writes the app's). Output: test-results/a2-<port>/.
//   node tools/a2-plain-shots.ts [Screen ...]
import { chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const screens = process.argv.slice(2).length ? process.argv.slice(2) : ['Connect', 'ConnectNamed', 'Cases', 'LookInside'];
const out = path.resolve('test-results', `a2-${process.env.E2E_PORT ?? '8863'}`);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
for (const s of screens) {
  await page.goto(pathToFileURL(path.resolve('design/plain', `${s}.html`)).href);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, `plain-${s}.png`), fullPage: true });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(s, h);
}
await browser.close();
