// Builder A2: /companies/:id/inside (screen 11). Strings in the spec's order, every control, and the reset reaching
// the back end (POST /api/companies/:id/reset, then GET /api/companies/:id/records).
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText } from './named-text';

test.setTimeout(120_000);

const drawn = '/companies/thornmere/inside?system=servicing&set=sv_brokers&record=BRK-7503';
const question = 'On what date will the loss adjuster visit the house?';

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('Thornmere look inside shows screen 11 in order', async ({ page }) => {
  await page.goto(drawn);
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  await expectSpecTextInOrder(page, specText('LookInside'));
});

test('the Look inside tab lands on the record the run changed', async ({ page }) => {
  await page.goto('/companies/thornmere');
  await page.getByRole('link', { name: 'Look inside', exact: true }).click();
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: /BRK-7503/ })).toBeVisible();
});

test('starting data, only what changed and the record links', async ({ page }) => {
  await page.goto(drawn);
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Starting data', exact: true }).click();
  await expect(page).toHaveURL(/view=start/);
  await expect(page.getByRole('button', { name: 'Starting data', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Before the run: no request on file.')).toBeVisible();
  await expect(page.getByText(question)).toHaveCount(0);
  await page.getByRole('button', { name: 'As it is now', exact: true }).click();
  await expect(page.getByText(question)).toBeVisible();

  await page.getByRole('checkbox', { name: 'Only what changed since the last reset' }).check();
  const systems = page.getByRole('navigation', { name: 'Systems' }).getByRole('link');
  await expect(systems).toHaveCount(1);
  await expect(systems.first()).toHaveText('servicing');
  await page.getByRole('checkbox', { name: 'Only what changed since the last reset' }).uncheck();
  await expect(systems).toHaveCount(18);

  await page.getByRole('link', { name: 'BRK-7501', exact: true }).click();
  await expect(page).toHaveURL(/record=BRK-7501/);
  await expect(page.getByRole('heading', { name: /BRK-7501/ })).toBeVisible();
  await page.getByRole('navigation', { name: 'Record sets of servicing' }).getByRole('link', { name: 'Rules sv_rules', exact: true }).click();
  await expect(page).toHaveURL(/set=sv_rules/);
  await page.getByRole('navigation', { name: 'Systems' }).getByRole('link', { name: 'claims', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Record sets of claims' })).toBeVisible();
});

test('a record shows plain names first and the raw names of the data after them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(drawn);
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });

  // The row heads of the Field table: the plain name, a space, the raw name. A name that would only repeat stands alone.
  const fields = page.locator('.tabs-record .table-wrap').first();
  const rowNames = ['Broker id broker_id', 'Name', 'Address', 'Contact', 'Policies placed policies_placed_count'];
  await expect(fields.locator('tbody th')).toHaveText(rowNames);
  for (const name of rowNames) await expect(fields.getByRole('rowheader', { name, exact: true })).toBeVisible();

  // Every row is one line high: no taller than the row of a single word.
  const heights = await fields.locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
  expect(heights).toHaveLength(5);
  expect(Math.max(...heights), `row heights ${heights.join(', ')}`).toBeLessThan(heights[1] + 2);

  // The label above the record is in capitals; the raw name in it keeps its true small letters, to copy.
  const label = page.locator('.tabs-record-head .step-label');
  await expect(label).toHaveText('servicing · Brokers sv_brokers');
  await expect(label).toHaveCSS('text-transform', 'uppercase');
  await expect(label.getByText('sv_brokers', { exact: true })).toHaveCSS('text-transform', 'none');

  // The heading of a list keeps its own words; the raw name of the list stands beside it. Column heads are plain.
  await expect(page.getByRole('heading', { name: 'Call-back requests', exact: true })).toBeVisible();
  await expect(page.locator('.tabs-sub-head').getByText('call_back_requests', { exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Call-back id', exact: true })).toBeVisible();
  await expect(page.getByTitle('call_back_id', { exact: true })).toHaveText('Call-back id');
  await expect(page.getByText('Records in Brokers:', { exact: true })).toBeVisible();
});

test('below 1220 px the record set select shows both names and still sends the raw one', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(drawn);
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  const sets = page.getByLabel('Record set', { exact: true });
  await expect(sets).toBeVisible();
  await expect(sets).toHaveValue('sv_brokers');
  await expect(sets.locator('option:checked')).toHaveText('Brokers (sv_brokers)');
  await sets.selectOption({ label: 'Rules (sv_rules)' });
  await expect(page).toHaveURL(/set=sv_rules/);
});

test('a key inside a nested value is plain, with the raw name in its title', async ({ page }) => {
  await page.goto('/companies/thornmere/inside?system=claims&set=claims&record=CLM-4001');
  const driver = page.locator('.tabs-record tbody tr').filter({ has: page.getByRole('rowheader', { name: 'Driver', exact: true }) });
  const key = driver.getByText('Date of birth', { exact: true });
  await expect(key).toBeVisible({ timeout: 30_000 });
  await expect(key).toHaveAttribute('title', 'date_of_birth');
  // An id used as a key is no name: it stays as the data has it.
  await expect(page.locator('.tabs-kv-key').getByText('DOC-4001-1', { exact: true })).toBeVisible();
});

test('See the proof opens the case that made the change', async ({ page }) => {
  await page.goto(drawn);
  await page.getByRole('link', { name: 'See the proof' }).click();
  await expect(page).toHaveURL(/\/runs\/run-2026-12-22-bq-template\/cases\/bq-7606$/, { timeout: 30_000 });
});

test('reset to starting data reaches the back end', async ({ page, request }) => {
  await page.goto(drawn);
  await expect(page.getByText('1 record changed')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Reset to starting data' }).click();
  await expect(page.getByText('Back to starting data.')).toBeVisible();
  await expect(page.getByText('No record changed')).toBeVisible();
  await expect(page.getByText(question)).toHaveCount(0);
  await expect(page.getByText('Before the run: no request on file.')).toBeVisible();
  const overview = await (await request.get('/api/companies/thornmere/records')).json();
  expect(overview.changed).toBe(0);
});

test('a company with no records shows the empty state', async ({ page }) => {
  await page.goto('/companies/tarnwell/inside');
  await expect(page.getByText('This demo build holds no data for it yet.').first()).toBeVisible({ timeout: 30_000 });
});
