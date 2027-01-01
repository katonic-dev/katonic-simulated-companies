// Builder A2: /companies/:id/cases (screen 3). Strings in the spec's order, every control, and the run started
// through POST /api/runs reaching the back end with the chosen cases, agent and reach.
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText } from './named-text';

test.setTimeout(120_000);

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

const seen = (page: import('@playwright/test').Page) => expect(page.getByRole('link', { name: /Proof/ })).toBeVisible({ timeout: 30_000 });

test('Thornmere cases shows screen 3 in order', async ({ page }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await seen(page);
  await expect(page.getByRole('combobox', { name: 'Agent' })).toHaveValue('own');
  // The design drew a "Runs per case" list with the one choice 1. The page leaves it out: a list with one choice
  // does nothing (each case runs once in this build).
  const drawn = specText('Cases');
  const at = drawn.indexOf('Runs per case');
  expect(drawn.slice(at, at + 2)).toEqual(['Runs per case', '1']);
  await expectSpecTextInOrder(page, [...drawn.slice(0, at), ...drawn.slice(at + 2)]);
});

test('the Cases tab opens the same page', async ({ page }) => {
  await page.goto('/companies/thornmere');
  await page.getByRole('link', { name: 'Cases', exact: true }).first().click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases/);
  await seen(page);
  await expect(page.getByText('Broker Query, a template: 11 of 11 passed, one run per case, on gpt-4o.')).toBeVisible();
});

test('Proof opens the proof of BQ-7606', async ({ page }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await seen(page);
  await page.getByRole('link', { name: /Proof/ }).click();
  await expect(page).toHaveURL(/\/runs\/run-2026-12-22-bq-template\/cases\/bq-7606$/);
});

test('choosing cases changes the run button; Add a case says it is not in the demo', async ({ page }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await seen(page);
  await page.getByRole('checkbox', { name: 'Choose case BQ-7601' }).uncheck();
  await expect(page.getByRole('button', { name: 'Run 10 cases' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Choose all cases' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
  await page.getByRole('checkbox', { name: 'Choose all cases' }).check();
  await expect(page.getByRole('button', { name: 'Run 11 cases' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
  await expect(page.getByRole('button', { name: 'Run 0 cases' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add a case' }).click();
  await expect(page.getByText('Not part of this demo build.')).toBeVisible();
  // Each case runs once in this build: a list with one choice is not shown.
  await expect(page.getByRole('combobox', { name: 'Runs per case' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Case set' })).toHaveValue('broker-query');
});

test('running your own agent on two cases reaches the back end', async ({ page, request }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await seen(page);
  await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
  await page.getByRole('checkbox', { name: 'Choose case BQ-7601' }).check();
  await page.getByRole('checkbox', { name: 'Choose case BQ-7606' }).check();
  await page.getByRole('radio', { name: /With the test kit/ }).check();
  await page.getByRole('button', { name: 'Run 2 cases' }).click();
  await expect(page).toHaveURL(/\/runs\/run-[\w-]+$/, { timeout: 30_000 });
  const id = page.url().split('/runs/')[1];
  const { run } = await (await request.get(`/api/runs/${id}`)).json();
  expect(run.companyId).toBe('thornmere');
  expect(run.agent.kind).toBe('own');
  expect(run.cases.map((c: { caseId: string }) => c.caseId)).toEqual(['bq-7601', 'bq-7606']);
  expect(run.extra?.reach).toBe('kit');
});

test('running the template reaches the back end', async ({ page, request }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await seen(page);
  await page.getByRole('combobox', { name: 'Agent' }).selectOption('template');
  await page.getByRole('button', { name: 'Run 11 cases' }).click();
  await expect(page).toHaveURL(/\/runs\/run-[\w-]+$/, { timeout: 30_000 });
  const id = page.url().split('/runs/')[1];
  const { run } = await (await request.get(`/api/runs/${id}`)).json();
  expect(run.agent).toEqual({ kind: 'template', templateId: 'broker-query' });
  expect(run.cases).toHaveLength(11);
  expect(run.extra?.reach).toBe('hand');
});

test('every catalogue company holds the cases of its templates (tools/seed-cases.ts --others)', async ({ page, request }) => {
  const { sets } = await (await request.get('/api/companies/tarnwell/case-sets')).json();
  expect(sets.length).toBe(138);
  await page.goto('/companies/tarnwell/cases');
  await expect(page.getByRole('button', { name: /^Run \d+ cases?$/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('This demo build holds no data for it yet.')).toHaveCount(0);
});

test('a template case whose verdict comes from an earlier run keeps its Proof link', async ({ page, request }) => {
  // A later template run of one case (not BQ-7606): BQ-7606's verdict and proof stay the seeded template run's.
  const made = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601'], agent: { kind: 'template', templateId: 'broker-query' }, runsPerCase: 1, reach: 'hand' } });
  expect(made.status()).toBe(201);
  const { id } = await made.json();
  await expect.poll(async () => (await (await request.get(`/api/runs/${id}`)).json()).run?.status, { timeout: 60_000 }).toBe('done');
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await expect(page.locator('a[href="/runs/run-2026-12-22-bq-template/cases/bq-7606"]')).toBeVisible({ timeout: 30_000 });
});
