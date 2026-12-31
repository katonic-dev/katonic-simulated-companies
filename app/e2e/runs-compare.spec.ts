// Builder B2: Compare /compare?a=&b=&case= (screen 6, ruling 4). The drawn pair (naive against ported) shows every
// string of the spec in order and matches the plain copy at 1440 px; another pair is built from the two runs' data
// with no new sentence; with no other run, the empty state; an unknown run, the not-found page.
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { missingInOrder, specOf, visibleTexts } from './runs-b2-helpers';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 180_000 });

const DRAWN = `/compare?a=${SEEDED_RUNS.naive}&b=${SEEDED_RUNS.ported}&case=bq-7606`;

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('the drawn pair: every string of the spec in order, and the two rows that differ', async ({ page }) => {
  await open(page, DRAWN);
  expect(missingInOrder(specOf('Compare').text, await visibleTexts(page))).toEqual([]);
  await expect(page.locator('.topnav a[aria-current="page"]')).toHaveText('Runs');
  // Cells on a gold ground: the two rows that differ.
  await expect(page.locator('td.runs-differs-cell')).toHaveCount(4);
  // The pixel comparison with the first drawn screen (design/plain/Compare.html) is gone: the look layer
  // (src/styles/look.css) changed the page on purpose. The words and their order are still held by the spec above.
});

test('the drawn pair: crumbs and Open proof of each run', async ({ page }) => {
  await open(page, DRAWN);
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await crumbs.getByRole('link', { name: 'Broker Query cases' }).click();
  await expect(page).toHaveURL('/companies/thornmere/cases?template=broker-query');
  await open(page, DRAWN);
  await crumbs.getByRole('link', { name: 'Thornmere Mutual Insurance' }).click();
  await expect(page).toHaveURL('/companies/thornmere');
  await open(page, DRAWN);
  await page.getByRole('region', { name: 'Run A' }).getByRole('link', { name: 'Open proof' }).click();
  await expect(page).toHaveURL(`/runs/${SEEDED_RUNS.naive}/cases/bq-7606`);
  await expect(page.getByText('2 of 7 checks')).toBeVisible();
  await open(page, DRAWN);
  await page.getByRole('region', { name: 'Run B' }).getByRole('link', { name: 'Open proof' }).click();
  await expect(page).toHaveURL(`/runs/${SEEDED_RUNS.ported}/cases/bq-7606`);
  await expect(page.getByText('7 of 7 checks')).toBeVisible();
});

test('another pair is built from the two runs: no sentence that only the drawn pair makes true', async ({ page }) => {
  await open(page, `/compare?a=${SEEDED_RUNS.template}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  await expect(page.locator('main h1')).toHaveText('Two runs of the same case');
  await expect(page.getByText('Both on Thornmere Mutual Insurance, simulated, company date 26 Nov 2026.', { exact: true })).toBeVisible();
  await expect(page.getByText('Both built with LangGraph.')).toHaveCount(0);
  await expect(page.getByText(/^What differs:/)).toHaveCount(0);
  const a = page.getByRole('region', { name: 'Run A' });
  await expect(a.getByRole('heading')).toHaveText('Broker Query, a template');
  await expect(a).toContainText('Through OpenAPI');
  await expect(a).toContainText('9 seconds');
  await expect(page.getByRole('region', { name: 'Run B' }).getByRole('heading')).toHaveText('ported_agent.py');
  await expect(page.locator('td.runs-differs-cell')).toHaveCount(0);
  await expect(page.getByText('Run A · Broker Query, a template')).toBeVisible();
});

test('with no other run of the case: Run A and the empty state', async ({ page }) => {
  await open(page, `/compare?a=${SEEDED_RUNS.template}&case=bq-7601`);
  await expect(page.locator('main .page-label')).toHaveText('Compare · Case BQ-7601');
  await expect(page.getByText('No other run of this case yet.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Run B' })).toHaveCount(0);
  await page.getByRole('region', { name: 'Run A' }).getByRole('link', { name: 'Open proof' }).click();
  await expect(page).toHaveURL(`/runs/${SEEDED_RUNS.template}/cases/bq-7601`);
});

test('an unknown run shows the not-found page', async ({ page }) => {
  await open(page, `/compare?a=run-1999-01-01-1&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  await expect(page.locator('main h1')).toHaveText('There is no page here');
});
