// Builder C2. /templates/:id (screen 9): Broker Query shows the spec's text in order; every control works.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.setTimeout(120_000);
const spec = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design/spec/Template.json'), 'utf8'));

async function expectInOrder(page: Page, strings: string[]) {
  const text = ((await page.locator('body').textContent()) ?? '').replace(/\s+/g, ' ');
  let at = 0;
  for (const s of strings) {
    const i = text.indexOf(s.replace(/\s+/g, ' ').trim(), at);
    expect(i, `"${s.slice(0, 60)}" in order`).toBeGreaterThanOrEqual(0);
    at = i + 1;
  }
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('drawn state: every string of screen 9 in order', async ({ page }) => {
  await page.goto('/templates/broker-query');
  await expect(page.getByText('11 of 11 passed, one run per case, on gpt-4o, with the open runner.')).toBeVisible();
  await expectInOrder(page, spec.text);
  await expect(page.locator('.catalog-code')).toHaveText(spec.data.codes[0].value);
  await expect(page).toHaveTitle('Broker Query · Sicaya');
});

test('Show all unfolds the 95 lines of instructions.md, Show fewer folds them', async ({ page, request }) => {
  const { detail } = await (await request.get('/api/templates/broker-query')).json();
  expect(detail.instructions.lines).toHaveLength(95);
  await page.goto('/templates/broker-query');
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByText('All 95 of its lines.')).toBeVisible();
  await expect(page.locator('.catalog-code')).toHaveText(detail.instructions.lines.join('\n'));
  await page.getByRole('button', { name: 'Show fewer' }).click();
  await expect(page.getByText('The first 12 of its 95 lines.')).toBeVisible();
  await expect(page.locator('.catalog-code')).toHaveText(spec.data.codes[0].value);
});

test('Copy and change, Get the files, Deploy on Katonic show the shared note', async ({ page }) => {
  await page.goto('/templates/broker-query');
  for (const name of ['Copy and change', 'Get the files', 'Deploy on Katonic']) {
    const pair = page.locator('.catalog-note-pair', { has: page.getByRole('button', { name }) });
    await pair.getByRole('button', { name }).click();
    await expect(pair.getByText('Not part of this demo build.')).toBeVisible();
  }
});

test('the crumbs, See the cases and See a proof go where the spec says', async ({ page }) => {
  await page.goto('/templates/broker-query');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Insurance' }).click();
  await expect(page).toHaveURL(/\/templates\?pack=insurance$/);
  await page.goto('/templates/broker-query');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);
  await page.goto('/templates/broker-query');
  await expect(page.getByRole('link', { name: 'See the cases' })).toHaveAttribute('href', '/companies/thornmere/cases?template=broker-query');
  await expect(page.getByRole('link', { name: 'See a proof' })).toHaveAttribute('href', '/runs/run-2026-12-22-bq-template/cases/bq-7606');
  await page.getByRole('link', { name: 'See a proof' }).click();
  await expect(page).toHaveURL(/\/runs\/run-2026-12-22-bq-template\/cases\/bq-7606$/);
  await page.goto('/templates/broker-query');
  await page.getByRole('link', { name: 'See the cases' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases\?template=broker-query$/);
});

test('Run its cases starts a template run of the 11 cases and opens it', async ({ page, request }) => {
  await page.goto('/templates/broker-query');
  await page.getByRole('button', { name: 'Run its cases' }).click();
  await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/);
  const id = page.url().split('/').pop()!;
  const { run } = await (await request.get(`/api/runs/${id}`)).json();
  expect(run.companyId).toBe('thornmere');
  expect(run.agent).toEqual({ kind: 'template', templateId: 'broker-query' });
  expect(run.cases.map((c: { caseId: string }) => c.caseId)).toEqual([
    'broker-query-1', 'bq-7601', 'bq-7602', 'bq-7603', 'bq-7608', 'bq-7604', 'bq-7605', 'bq-7606', 'bq-7607', 'broker-query-10', 'broker-query-11',
  ]);
});

test('a template that is not drawn shows the catalogue in the layout of screen 9', async ({ page, request }) => {
  const { template, detail } = await (await request.get('/api/templates/sanctions-alert-review')).json();
  await page.goto('/templates/sanctions-alert-review');
  await expect(page.getByRole('heading', { level: 1, name: template.name })).toBeVisible();
  await expect(page.getByText(`Agent template · ${template.pack}`)).toBeVisible();
  await expect(page.getByText(detail.description)).toBeVisible();
  await expect(page.getByText('Meridian Trust Bank, simulated')).toBeVisible();
  for (const t of detail.tools) await expect(page.getByText(t.tool, { exact: true })).toBeVisible();
  await expect(page.getByText(`${template.cases} cases with right answers, planted in the company.`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'See a proof' })).toHaveCount(0);
  // Run its cases follows the cases its company holds: none, the page says so before a click and the button is off;
  // some, the button is on and no such note shows.
  const held = (await (await request.get('/api/templates/sanctions-alert-review')).json()).casesHeld;
  const run = page.getByRole('button', { name: 'Run its cases' });
  if (held === 0) {
    await expect(run).toBeDisabled();
    await expect(run).toHaveAccessibleDescription('This demo build holds no cases for it yet.');
    await expect(page.getByText('This demo build holds no cases for it yet.')).toHaveCount(2);
    await expect(page.getByRole('link', { name: 'See the cases' })).toHaveCount(0);
  } else {
    expect(held).toBe(template.cases);
    await expect(run).toBeEnabled();
    await expect(page.getByText('This demo build holds no cases for it yet.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'See the cases' })).toBeVisible();
  }
  await expect(page).toHaveURL(/\/templates\/sanctions-alert-review$/);
  // Broker Query's company holds its 11 cases: the button is on and no such note shows.
  expect((await (await request.get('/api/templates/broker-query')).json()).casesHeld).toBe(11);
});

test('an unknown template is not found', async ({ page }) => {
  await page.goto('/templates/no-such-template');
  await expect(page.getByRole('heading', { level: 1, name: 'There is no page here' })).toBeVisible();
});

test('Run its cases on a company that is not started starts it, then runs, with no failed request', async ({ page, request }) => {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  for (const id of ['sanctions-alert-review', 'trouble-ticket-enrichment']) {
    const before = (await (await request.get('/api/templates/' + id)).json()).template.companyId;
    expect((await (await request.get(`/api/companies/${before}`)).json()).company.status).toBe('not-started');
    await page.goto(`/templates/${id}`);
    await page.getByRole('button', { name: 'Run its cases' }).click();
    await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/);
    const runId = page.url().split('/').pop()!;
    const { run } = await (await request.get(`/api/runs/${runId}`)).json();
    expect(run.companyId).toBe(before);
    expect(run.agent).toEqual({ kind: 'template', templateId: id });
    const { company } = await (await request.get(`/api/companies/${before}`)).json();
    expect(company.status).toBe('running');
  }
  await expect(page.locator('.catalog-actions-note')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('See a proof keeps the run that holds the proof case when a later template run leaves it out', async ({ page, request }) => {
  // A later template run of one case (not BQ-7606): the result line speaks of that run, but BQ-7606's verdict, and so
  // its proof, is still the seeded template run's.
  const made = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601'], agent: { kind: 'template', templateId: 'broker-query' }, runsPerCase: 1, reach: 'hand' } });
  expect(made.status()).toBe(201);
  const { id } = await made.json();
  await expect.poll(async () => (await (await request.get(`/api/runs/${id}`)).json()).run?.status, { timeout: 60_000 }).toBe('done');
  const { template } = await (await request.get('/api/companies/thornmere/case-results?set=broker-query')).json();
  expect(template.runId).toBe(id);
  expect(template.cases['bq-7606'].runId).toBe('run-2026-12-22-bq-template');
  await page.goto('/templates/broker-query');
  await expect(page.getByRole('link', { name: 'See a proof' })).toHaveAttribute('href', '/runs/run-2026-12-22-bq-template/cases/bq-7606');
});
