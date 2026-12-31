// Builder B1: the run page /runs/:id (screen 10), the runs list /runs and the company Runs tab (ruling 12).
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 180_000 });

const spec = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design', 'spec', 'Run.json'), 'utf8'));
const CASES = spec.data.tables[0].rows.map((r: string[]) => (r[1] === 'No id' ? `broker-query-${r[0]}` : r[1].toLowerCase()));
const shots = path.join(process.cwd(), 'test-results', process.env.E2E_PORT ?? '8861', 'runs-shots');

async function startHeld(request: APIRequestContext, holdAt = 8, caseIds: string[] = CASES) {
  const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent: { kind: 'template', templateId: 'broker-query' }, holdAt } });
  expect(r.status()).toBe(201);
  return (await r.json()).id as string;
}

/** The visible text of the page, one string per text node, in order (the top bar and main). */
async function visibleTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walk.nextNode())) {
      const el = n.parentElement!;
      const t = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!t || el.closest('.sr') || el.closest('caption')) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      out.push(t);
    }
    return out;
  });
}

/** Join neighbouring text nodes that one string of the spec spans ("8 of 11 done" is drawn in parts by React). */
function inOrder(spec: string[], texts: string[]) {
  const joined = texts.join('\u0001');
  let at = 0;
  const missing: string[] = [];
  for (const s of spec) {
    // a spec string may be split over adjacent nodes: search with the separator allowed between words
    const re = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\u0001]+'));
    const m = re.exec(joined.slice(at));
    if (!m) missing.push(s);
    else at += m.index + m[0].length;
  }
  return missing;
}

/** Full-page screenshots in slices of 720 px, at full size, to compare the page with the plain copy. */
async function saveSlices(page: Page, name: string) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0, i = 0; y < h; y += 720, i++) {
    await page.screenshot({ path: path.join(shots, `${name}-${i}.png`), fullPage: true, clip: { x: 0, y, width: 1440, height: Math.min(720, h - y) } });
  }
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('screen 10 drawn state: a template run held at 8 of 11 shows every string of the spec in order', async ({ page, request }) => {
  const id = await startHeld(request);
  await page.goto(`/runs/${id}`);
  await expect(page.getByText('8 of 11 done', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Running 11 cases');
  await expect(page.locator('main tbody tr').nth(8)).toContainText('Running');
  // The run started today: its crumb names today's date (the drawn run is of 22 Dec 2026).
  const crumb = await page.locator('nav[aria-label="Breadcrumb"] > span').last().innerText();
  expect(crumb).toMatch(/^Run of \d{1,2} [A-Z][a-z]{2} \d{4}$/);
  const expected = spec.text.map((t: string) => (t === 'Run of 22 Dec 2026' ? crumb : t));
  const texts = await visibleTexts(page);
  expect(inOrder(expected, texts)).toEqual([]);
  // The account menu (lead) is the only text beyond the spec.
  const bar = await page.getByRole('progressbar').getAttribute('aria-valuenow');
  expect(bar).toBe('8');
  expect(await page.locator('.runs-bar-fill').evaluate((el) => (el as HTMLElement).style.width)).toBe('72.7%');
  await expect(page.getByRole('link', { name: 'Runs' })).toHaveAttribute('aria-current', 'page');
  // Links of the drawn state
  await expect(page.getByRole('link', { name: 'Thornmere Mutual Insurance' })).toHaveAttribute('href', '/companies/thornmere');
  await expect(page.getByRole('link', { name: 'Broker Query cases' })).toHaveAttribute('href', '/companies/thornmere/cases?template=broker-query');
  await expect(page.getByRole('link', { name: 'Compare' })).toHaveAttribute('href', `/compare?a=${id}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  const proofs = page.getByRole('link', { name: /^Proof of case / });
  await expect(proofs).toHaveCount(8);
  expect(await proofs.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(
    ['1', 'BQ-7601', 'BQ-7602', 'BQ-7603', 'BQ-7608', 'BQ-7604', 'BQ-7605', 'BQ-7606'].map((x) => `Proof of case ${x}`),
  );
  fs.mkdirSync(shots, { recursive: true });
  await saveSlices(page, 'run-app');
  await request.post(`/api/runs/${id}/stop`);
});

test('screen 10 plain copy, for the slice by slice comparison', async ({ page }) => {
  await page.goto('file://' + path.join(process.cwd(), 'design', 'plain', 'Run.html').replace(/\\/g, '/'));
  fs.mkdirSync(shots, { recursive: true });
  await saveSlices(page, 'run-plain');
});

test('Stop the run: the back end stops it, the page shows Stopped and no Stop button', async ({ page, request }) => {
  const id = await startHeld(request);
  await page.goto(`/runs/${id}`);
  await expect(page.getByText('8 of 11 done', { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Stop the run' }).click();
  await expect(page.getByRole('button', { name: 'Stop the run' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ran 8 cases');
  await expect(page.locator('.runs-state')).toContainText('Stopped');
  await expect(page.getByText('3 stopped', { exact: true })).toBeVisible();
  const { run } = await (await request.get(`/api/runs/${id}`)).json();
  expect(run.status).toBe('stopped');
  expect(run.cases.slice(8).map((c: { status: string }) => c.status)).toEqual(['stopped', 'stopped', 'stopped']);
  expect(run.counts.done).toBe(8);
});

test('a run plays to the end: Ran, Done, every proof link, and the links work', async ({ page, request }) => {
  const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606', 'bq-7601'], agent: { kind: 'own' } } });
  const { id } = await r.json();
  await page.goto(`/runs/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ran 2 cases', { timeout: 30_000 });
  await expect(page.locator('.runs-state')).toContainText('Done');
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, 'run-done.png') });
  await expect(page.getByText('2 of 2 done', { exact: true })).toBeVisible();
  await expect(page.getByText('2 failed', { exact: true })).toBeVisible();
  await expect(page.locator('main section[aria-label="Run details"]')).toContainText('naive_agent.py');
  await expect(page.locator('main section[aria-label="Run details"]')).toContainText('Built with');
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(new RegExp(`/runs/${id}/cases/bq-7606$`));
  await page.goBack();
  await page.getByRole('link', { name: 'Compare' }).click();
  await expect(page).toHaveURL(new RegExp(`/compare\\?a=${id}&b=${SEEDED_RUNS.ported}&case=bq-7606$`));
  await page.goto(`/runs/${id}`);
  await page.getByRole('link', { name: 'Broker Query cases' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases\?template=broker-query$/);
  await page.goto(`/runs/${id}`);
  await page.getByRole('link', { name: 'Thornmere Mutual Insurance' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere$/);
  await page.goto(`/runs/${id}`);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Runs' }).click();
  await expect(page).toHaveURL(/\/runs$/);
});

test('a run that does not exist shows the not found page', async ({ page }) => {
  await page.goto('/runs/run-1999-01-01-1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('There is no page here');
});

test('/runs lists every run newest first; a row opens its run; a new run comes first', async ({ page, request }) => {
  await page.goto('/runs');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Runs');
  const rows = page.locator('main tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('ported_agent.py');
  await expect(rows.nth(1)).toContainText('naive_agent.py');
  await expect(rows.nth(2)).toContainText('Broker Query, a template');
  await expect(rows.nth(2)).toContainText('Thornmere Mutual Insurance');
  await expect(rows.nth(2)).toContainText('11 of 11 done');
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, 'runs-list.png') });
  // One format for every row: the day and the time it started (a seeded run: the time of its createdAt).
  await expect(rows.locator('td:first-child a')).toHaveText(['Run of 22 Dec 2026, 17:30', 'Run of 22 Dec 2026, 17:00', 'Run of 22 Dec 2026, 09:00']);
  await rows.nth(2).getByRole('link', { name: 'Run of 22 Dec 2026, 09:00', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/runs/${SEEDED_RUNS.template}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ran 11 cases');
  const id = await startHeld(request, 1, ['bq-7606', 'bq-7601']);
  await page.goto('/runs');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Running');
  await rows.nth(0).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/runs/${id}$`));
  await request.post(`/api/runs/${id}/stop`);
});

test('the company Runs tab lists its runs; a company with none links to its cases', async ({ page }) => {
  await page.goto('/companies/thornmere/runs');
  await expect(page.locator('main tbody tr')).toHaveCount(3);
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, 'company-runs.png') });
  await page.locator('main tbody tr').first().getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/runs/${SEEDED_RUNS.ported}$`));
  await page.goto('/companies/meridian/runs');
  await expect(page.getByText('No runs yet.')).toBeVisible();
  await page.getByRole('link', { name: 'Choose cases' }).click();
  await expect(page).toHaveURL(/\/companies\/meridian\/cases$/);
});

test('after Stop the run from the keyboard, focus is on the heading; /runs has its page label', async ({ page, request }) => {
  const id = await startHeld(request);
  await page.goto(`/runs/${id}`);
  await expect(page.getByText('8 of 11 done', { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Stop the run' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ran 8 cases');
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page).toHaveTitle('Ran 8 cases · Sicaya');
  await page.goto('/runs');
  await expect(page.locator('main .page-label')).toHaveText(/^Runs$/i);
  await expect(page.locator('main tbody tr').first().getByRole('link')).toHaveText(/^Run of \d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/);
});

test('compare and proof pages: a sentence that cannot change has no Try again and a way on', async ({ page, request }) => {
  // A bare /compare asks the API nothing and logs no error.
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => r.url().includes('/api/compare') && asked.push(r.url()));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/compare');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a run to compare.');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(asked).toEqual([]);
  expect(errors).toEqual([]);
  await page.goto(`/compare?a=${SEEDED_RUNS.template}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a case to compare.');
  expect(asked).toEqual([]);
  await page.getByRole('main').getByRole('link', { name: 'Runs' }).click();
  await expect(page).toHaveURL(/\/runs$/);
  const id = await startHeld(request, 1, ['bq-7606', 'bq-7601', 'bq-7602']);
  await request.post(`/api/runs/${id}/stop`);
  await page.goto(`/runs/${id}/cases/bq-7602`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This case was stopped before it finished.');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test('a run with no case ended offers no Compare; a reset of its company stops it and says so', async ({ page, request }) => {
  const id = await startHeld(request, 0, ['bq-7606', 'bq-7601']);
  await page.goto(`/runs/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Running 2 cases');
  await expect(page.getByRole('heading', { name: 'When the run ends' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Compare' })).toHaveCount(0);
  expect((await request.post('/api/companies/thornmere/reset')).status()).toBe(200);
  await expect(page.locator('.runs-state')).toContainText('Stopped', { timeout: 30_000 });
  await expect(page.locator('.runs-state')).toContainText('Stopped when the company was reset to starting data.');
  await expect(page.getByRole('main').getByRole('link', { name: 'Compare' })).toHaveCount(0);
});
