// The runs lists in a narrow window: /runs and the company Runs tab, where each run is a block and not a table row.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.describe.configure({ timeout: 180_000 });

const LISTS = [
  { url: '/runs', heads: ['Run', 'Company', 'Agent', 'Cases', 'Status'] },
  { url: '/companies/thornmere/runs', heads: ['Run', 'Agent', 'Cases', 'Status'] },
];
const PHONES = [
  { width: 390, height: 844 },
  { width: 320, height: 700 },
];
/** The runs of the shipped data, and the two that makeRuns adds. */
const RUNS = 5;

async function makeRun(request: APIRequestContext, holdAt: number) {
  const r = await request.post('/api/runs', {
    data: { companyId: 'thornmere', caseIds: ['bq-7601', 'bq-7602', 'bq-7603'], agent: { kind: 'template', templateId: 'broker-query' }, holdAt },
  });
  expect(r.status()).toBe(201);
  const id = (await r.json()).id as string;
  await expect.poll(async () => (await (await request.get(`/api/runs/${id}`)).json()).run.counts.done, { timeout: 30_000 }).toBe(holdAt);
  return id;
}

/** A run stopped before any case ended (it has a count and no result), and a run that is still running. */
async function makeRuns(request: APIRequestContext) {
  const stopped = await makeRun(request, 0);
  expect((await request.post(`/api/runs/${stopped}/stop`)).ok()).toBe(true);
  await makeRun(request, 1);
}

async function openList(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('main tbody tr')).toHaveCount(RUNS);
}

/** The table a screen reader gets: its name, its rows (the head row counts), its column names, its cells. */
async function expectTable(page: Page, heads: string[]) {
  const table = page.getByRole('table', { name: 'Runs', exact: true });
  await expect(table).toHaveCount(1);
  await expect(table.getByRole('row')).toHaveCount(RUNS + 1);
  await expect(table.getByRole('columnheader')).toHaveText(heads);
  await expect(table.getByRole('cell')).toHaveCount(RUNS * heads.length);
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await makeRuns(request);
  await signInDemo(page);
});

for (const { url, heads } of LISTS) {
  test(`${url} on a phone: nothing scrolls sideways, every result is in view, and it is still a table`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openList(page, url);
    await expectTable(page, heads);
    const names = await page.locator('main tbody tr a').allInnerTexts();
    expect(names).toHaveLength(RUNS);

    for (const size of PHONES) {
      await test.step(`${size.width} x ${size.height}`, async () => {
        await page.setViewportSize(size);
        await openList(page, url);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        const wrap = await page.locator('main .table-wrap').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
        expect(wrap.scroll).toBeLessThanOrEqual(wrap.client);

        const rows = page.locator('main tbody tr');
        for (let i = 0; i < RUNS; i++) {
          const row = rows.nth(i);
          const result = row.locator('.runs-results');
          const shown = (await result.count()) ? result : row.getByText(/^\d+ of \d+ done$/);
          await expect(shown).toBeVisible();
          const box = (await shown.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
          // The whole name, and one link in the row, as at 1440 px.
          await expect(row.getByRole('link')).toHaveCount(1);
          await expect(row.getByRole('link', { name: names[i], exact: true })).toBeVisible();
        }
        await expectTable(page, heads);
      });
    }
  });
}
