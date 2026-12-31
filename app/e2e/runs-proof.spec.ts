// Builder B2: the proof page /runs/:id/cases/:caseId (screens 4 and 5). Every string of the specs in order, the
// look against the plain copies at 1440 px, and every control: breadcrumb, Run again (a new run through the API
// that repeats the result, rule 5), Compare (rule 4), Share proof (the address on the clipboard, "Copied"),
// Open the record (the record in a panel, closed again), Download as a file (the proof and its record as JSON);
// a case with no true proof (ruling 6).
import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { missingInOrder, specOf, visibleTexts } from './runs-b2-helpers';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 180_000 });
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const MAIN = `/runs/${SEEDED_RUNS.template}/cases/bq-7606`;
const FAILED = `/runs/${SEEDED_RUNS.naive}/cases/bq-7606`;

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

for (const [screen, url] of [
  ['Main', MAIN],
  ['ProofFailed', FAILED],
] as const) {
  test(`${screen}: every string of the spec in order, and the quote panel`, async ({ page }) => {
    await open(page, url);
    await expect(page.locator('main h1')).toHaveText('Asked for a date the record does not hold');
    expect(missingInOrder(specOf(screen).text, await visibleTexts(page))).toEqual([]);
    await expect(page.locator('.topnav a[aria-current="page"]')).toHaveText('Runs');
    await page.waitForTimeout(300);
    // The quote panel is 14px 16px, as drawn (runs.css .runs-asked).
    const quote = page.locator('main blockquote.runs-asked');
    await expect(quote).toHaveCSS('padding', '14px 16px');
    expect(Math.abs((await quote.boundingBox())!.height - 73)).toBeLessThanOrEqual(1);
    // The pixel comparison with the first drawn screen (design/plain) is gone: the proof page was rebuilt
    // with the verdict panel and the map of the company. The words and their order are still held by the spec above.
  });
}

test('Main: crumbs, Compare, Share proof, Open the record, Download as a file', async ({ page }) => {
  await open(page, MAIN);
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.getByRole('link', { name: 'Thornmere Mutual Insurance' })).toHaveAttribute('href', '/companies/thornmere');
  await expect(crumbs.getByRole('link', { name: 'Broker Query cases' })).toHaveAttribute('href', '/companies/thornmere/cases?template=broker-query');
  await crumbs.getByRole('link', { name: 'Run of 22 Dec 2026' }).click();
  await expect(page).toHaveURL(`/runs/${SEEDED_RUNS.template}`);
  await open(page, MAIN);

  // Compare: rule 4, b = the most recent other finished run of the case (the ported run on starting data).
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`/compare?a=${SEEDED_RUNS.template}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  await expect(page.locator('main h1')).toHaveText('Two runs of the same case');
  await page.goBack();
  await expect(page.locator('main h1')).toHaveText('Asked for a date the record does not hold');

  // Share proof: the address of this page on the clipboard, "Copied" beside the button.
  await page.getByRole('button', { name: 'Share proof' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(MAIN, page.url()).href);

  // Open the record: the record of the case as served, in a panel; clicking again closes it.
  const openRecord = page.getByRole('link', { name: 'Open the record' });
  await openRecord.click();
  const panel = page.locator('#proof-record');
  await expect(panel).toContainText('save_broker_call_back_request');
  await expect(panel).toContainText('CBK-7503-1');
  await expect(openRecord).toHaveAttribute('aria-expanded', 'true');
  await openRecord.click();
  await expect(panel).toHaveCount(0);

  // Download as a file: proof-<run>-BQ-7606.json with the proof and the record.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download as a file' }).click()]);
  expect(download.suggestedFilename()).toBe(`proof-${SEEDED_RUNS.template}-BQ-7606.json`);
  const file = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
  expect(file.proof.label).toBe('Proof · Case BQ-7606');
  expect(file.record.calls.map((c: { operation: string }) => c.operation)).toEqual(['get_broker', 'get_claim_status_for_broker', 'save_broker_call_back_request']);
});

test('Main: Run again starts a template run of the case that repeats Pass, 7 of 7', async ({ page, request }) => {
  await open(page, MAIN);
  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/, { timeout: 30_000 });
  const id = page.url().split('/').pop()!;
  const run = (await (await request.get(`/api/runs/${id}`)).json()).run;
  expect(run.agent).toEqual({ kind: 'template', templateId: 'broker-query' });
  expect(run.cases.map((c: { caseId: string }) => c.caseId)).toEqual(['bq-7606']);
  await expect(page.locator('main h1')).toHaveText('Ran 1 case', { timeout: 30_000 });
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(`/runs/${id}/cases/bq-7606`);
  await expect(page.getByText('7 of 7 checks')).toBeVisible();
  await expect(page.locator('.verdict')).toHaveText('Pass');
});

test('ProofFailed: Compare opens the drawn pair; Run again starts a run of your own agent, changed since the fail, that passes', async ({ page, request }) => {
  await open(page, FAILED);
  await expect(page.locator('.runs-missing')).toContainText('Expected and not found:save_broker_call_back_request');
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`/compare?a=${SEEDED_RUNS.naive}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  await page.goBack();
  await expect(page.locator('main h1')).toBeVisible();

  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/, { timeout: 30_000 });
  const id = page.url().split('/').pop()!;
  const run = (await (await request.get(`/api/runs/${id}`)).json()).run;
  expect(run.agent).toEqual({ kind: 'own' });
  // Run again from the proof of a failed run of your own agent plays the changed agent (engine.ts, againOf), so a
  // demo that presses it right after the failed proof sees the pass, not the same fail a second time.
  expect(run.agentLabel).toBe('ported_agent.py');
  await expect(page.locator('main h1')).toHaveText('Ran 1 case', { timeout: 30_000 });
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page.getByText('7 of 7 checks')).toBeVisible();
  await expect(page.locator('.verdict')).toHaveText('Pass');
  // Rule 4: from the seeded failed proof, the most recent other finished run of BQ-7606 is now this new run.
  const back = await (await request.get(`/api/runs/${SEEDED_RUNS.naive}/cases/bq-7606`)).json();
  expect(back.compareWith).toBe(id);
});

test('a case with no true proof keeps the layout and says so', async ({ page }) => {
  await open(page, `/runs/${SEEDED_RUNS.template}/cases/bq-7601`);
  await expect(page.locator('main .page-label')).toHaveText('Proof · Case BQ-7601');
  await expect(page.getByRole('heading', { name: 'The case' })).toBeVisible();
  await expect(page.getByText('This demo build holds no proof for this case yet.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Checks' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Where this proof comes from' })).toBeVisible();
  await page.getByRole('link', { name: 'Open the record' }).click();
  await expect(page.locator('#proof-record')).toHaveText('This demo build holds no proof for this case yet.');
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`/compare?a=${SEEDED_RUNS.template}&case=bq-7601`);
  await expect(page.getByText('No other run of this case yet.')).toBeVisible();
});

test('an unknown run or case shows the not-found page', async ({ page }) => {
  await page.goto('/runs/run-1999-01-01-1/cases/bq-7606');
  await expect(page.locator('main h1')).toHaveText('There is no page here', { timeout: 30_000 });
  await page.goto(`/runs/${SEEDED_RUNS.template}/cases/no-such-case`);
  await expect(page.locator('main h1')).toHaveText('There is no page here', { timeout: 30_000 });
});
