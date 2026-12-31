// Builder C1: /companies/new (screen 12), a company of your own.
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText } from './named-text';

test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ request, page }) => {
  await resetData(request);
  await signInDemo(page);
  await page.goto('/companies/new');
  await expect(page.getByRole('heading', { name: 'A company of your own', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Company to start from')).toBeVisible();
});

const side = (page: Page) => page.locator('aside');

test('the drawn state: every string of the spec in order, every field at its starting value', async ({ page }) => {
  await expect(page.locator('input[name="sys"]:checked')).toHaveCount(18);
  const values: [string, string][] = [
    ['f-name', 'Thornmere Mutual Insurance'], ['f-short', 'Thornmere'], ['f-country', 'Meridia'], ['f-currency', 'USD'],
    ['f-regulator', 'Meridia Insurance Authority'], ['f-ombudsman', 'Meridia Insurance Ombudsman'], ['f-grouping', 'thousands'],
    ['f-final', '30'], ['f-today', '2026-11-26'], ['f-auth', 'On'], ['f-hooks', ''], ['f-hosts', ''], ['f-scheme', 'Not forced'],
    ['named-system', 'customers'], ['named-shape', 'salesforce'], ['company-name', ''],
  ];
  for (const [id, v] of values) await expect(page.locator(`#${id}`)).toHaveValue(v);
  await expect(page.locator('#named-system option')).toHaveCount(18);
  await expect(page.locator('#named-shape option')).toHaveText(['Salesforce', 'HubSpot']);
  await expectSpecTextInOrder(page, specText('YourCompany'));
});

test('unticking a system counts again and takes it out of step 5', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'policy' }).uncheck();
  await expect(page.getByText('17 of 18 chosen, 321 operations')).toBeVisible();
  await expect(side(page)).toContainText('17 systems');
  await expect(side(page)).toContainText('321 operations');
  await expect(page.locator('#named-system option')).toHaveCount(17);
  await page.getByRole('checkbox', { name: 'customers' }).uncheck();
  await expect(side(page)).toContainText('0 systems with a second door');
  await expect(page.locator('#named-system option', { hasText: 'customers' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'customers' }).check();
  await page.locator('#named-system').selectOption('customers');
  await expect(page.locator('#named-shape')).toHaveValue('salesforce');
  await expect(side(page)).toContainText('1 system with a second door');
});

test('Add another adds the next free pair; the side panel counts the pairs; none left, it is off', async ({ page }) => {
  const add = page.getByRole('button', { name: 'Add another' });
  await add.click();
  await expect(page.locator('#named-system-2')).toHaveValue('customers');
  await expect(page.locator('#named-shape-2')).toHaveValue('hubspot');
  await expect(side(page)).toContainText('2 systems with a second door');
  // Only customers has products in this demo build: no pair is left to add.
  await expect(add).toBeDisabled();
  await expect(page.locator('.named-pair select[id^="named-system"]')).toHaveCount(2);
});

test('unticking a system drops its pair; ticking it again brings the starting pair back', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'customers' }).uncheck();
  await expect(page.locator('#named-system')).toHaveCount(0);
  await expect(page.getByText('This demo build holds no data for it yet.')).toHaveCount(0);
  await expect(side(page)).toContainText('0 systems with a second door');
  await page.getByRole('checkbox', { name: 'customers' }).check();
  await expect(page.locator('#named-system')).toHaveValue('customers');
  await expect(page.locator('#named-shape')).toHaveValue('salesforce');
  await expect(side(page)).toContainText('1 system with a second door');
});

test('a bad company date is shown under its field; Enter in the name makes the company', async ({ page }) => {
  const date = page.locator('#f-today');
  await date.fill('26 Nov 2026');
  const name = page.getByLabel('Name in your list of companies');
  await name.fill('Harrow Mutual');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(date).toBeFocused();
  await expect(page.locator('#f-today-error')).toHaveText('Write the company date as year-month-day, for example 2026-11-26.');
  await expect(date).toHaveAccessibleDescription(/Write the company date as year-month-day/);
  await date.fill('2026-02-30');
  await name.press('Enter');
  await expect(page.locator('#f-today-error')).toBeVisible();
  await date.fill('2026-12-01');
  await expect(date).not.toHaveAttribute('aria-invalid', 'true');
  await name.press('Enter');
  await expect(page).toHaveURL(/\/companies\/harrow-mutual$/);
});

test('days take leading zeros and at most 999; the name at most 120 characters, and not a name already in the list', async ({ page, request }) => {
  await expect(page.getByLabel('Name in your list of companies')).toHaveAttribute('maxlength', '120');
  await page.locator('#f-final').fill('99999999999');
  await page.getByLabel('Name in your list of companies').fill('Thornmere Mutual Insurance');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page.getByText('Give the days to the final response as a whole number of at most 999.')).toBeVisible();
  await page.locator('#f-final').fill('007');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page.getByText('There is already a company with this name. Give it another name.')).toBeVisible();
  await expect(page).toHaveURL(/\/companies\/new$/);
  await page.getByLabel('Name in your list of companies').fill('Days Co');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page).toHaveURL(/\/companies\/days-co$/);
  const { company } = await (await request.get('/api/companies/days-co')).json();
  expect(company.settings.complaint_final_days).toBe('7');
  const long = await request.post('/api/companies', { data: { name: 'A'.repeat(121), startsFrom: 'thornmere' } });
  expect(long.status()).toBe(400);
  expect((await long.json()).error).toBe('Give a name of at most 120 characters.');
  expect((await request.post('/api/companies', { data: { name: 'thornmere mutual insurance', startsFrom: 'thornmere' } })).status()).toBe(400);
});

test('a company that keeps some systems counts only the templates whose tools sit on them', async ({ request }) => {
  const r = await request.post('/api/companies', { data: { name: 'Review Co Two', startsFrom: 'thornmere', systems: ['policy', 'claims', 'servicing'] } });
  expect(r.status()).toBe(201);
  const { id } = await r.json();
  const { company } = await (await request.get(`/api/companies/${id}`)).json();
  // policy, claims and servicing: the 7 claims templates on claims and policy, and 3 servicing templates.
  expect(company.facts.find((f: { label: string }) => f.label === 'Templates that work here').value).toBe('10');
  expect(company.packs).toEqual([{ pack: 'Insurance', count: 10 }]);
  const sets = (await (await request.get(`/api/companies/${id}/case-sets`)).json()).sets.map((s: { id: string }) => s.id);
  expect(sets).toHaveLength(10);
  expect(sets).toContain('broker-query');
  expect(sets).not.toContain('fraud-detection');
  const list = await (await request.get('/api/companies')).json();
  expect(list.companies[0].packs).toEqual([{ pack: 'Insurance', count: 10 }]);
});

test('Add a cases file and Deploy on Katonic show the demo note; the case count stays', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a cases file' }).click();
  await expect(page.getByText('Not part of this demo build.')).toHaveCount(1);
  await expect(page.getByText('0 cases of your own').first()).toBeVisible();
  await page.getByRole('button', { name: 'Deploy on Katonic' }).click();
  await expect(page.getByText('Not part of this demo build.')).toHaveCount(2);
});

test('with no name it does not send and says so; a bad number of days is refused', async ({ page, request }) => {
  let posted = false;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/companies')) posted = true;
  });
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page.getByText('Give the company a name.')).toBeVisible();
  await page.locator('#f-final').fill('0');
  await page.getByLabel('Name in your list of companies').fill('Harrow Mutual');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page.getByText('Give the days to the final response as a whole number of at least 1.')).toBeVisible();
  expect(posted).toBe(false);
  const list = await (await request.get('/api/companies')).json();
  expect(list.companies).toHaveLength(20);
});

test('Make the company saves it through the API, it opens, and it is first in Companies', async ({ page, request }) => {
  await page.getByRole('checkbox', { name: 'health' }).uncheck();
  await page.locator('#f-short').fill('Harrow');
  await page.locator('#f-today').fill('2026-12-01');
  await page.locator('#named-shape').selectOption('hubspot');
  await page.getByLabel('Name in your list of companies').fill('Harrow Mutual');
  await page.getByRole('button', { name: 'Make the company' }).click();
  await expect(page).toHaveURL(/\/companies\/harrow-mutual$/);
  await expect(page.getByRole('heading', { name: 'Harrow Mutual', level: 1 })).toBeVisible();

  const { company } = await (await request.get('/api/companies/harrow-mutual')).json();
  expect(company).toMatchObject({ own: true, startsFrom: 'thornmere', status: 'not-started', systems: 17, operations: 295, companyDate: '1 Dec 2026' });
  expect(company.settings).toMatchObject({ short_name: 'Harrow', INSURER_TODAY: '2026-12-01', complaint_final_days: '30', grouping: 'thousands' });
  expect(company.namedDoors).toEqual([{ system: 'customers', products: ['hubspot'] }]);
  expect(company.systemList.map((s: { id: string }) => s.id)).not.toContain('health');

  await page.getByRole('link', { name: 'Companies', exact: true }).first().click();
  await expect(page).toHaveURL(/\/companies$/);
  const first = page.locator('main table tbody tr').first();
  await expect(first).toContainText('Harrow Mutual');
  await expect(first).toContainText('Started from Thornmere Mutual Insurance');
  await expect(page.getByRole('heading', { name: 'All 21 companies' })).toBeVisible();
  await page.goto('/companies?product=hubspot');
  await expect(page.locator('main table tbody tr')).toHaveCount(2);
  await expect(page.locator('main table tbody tr').first()).toContainText('customers as HubSpot');
  await page.getByRole('link', { name: 'Harrow Mutual' }).click();
  await expect(page).toHaveURL(/\/companies\/harrow-mutual$/);
});

test('the breadcrumb and All 66 products link out', async ({ page }) => {
  await page.getByRole('link', { name: 'All 66 products' }).click();
  await expect(page).toHaveURL(/\/named-systems$/);
  await page.goto('/companies/new');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Companies' }).click();
  await expect(page).toHaveURL(/\/companies$/);
});

test('step 5: the two selects of a pair are the same width and every pair row lines up; an added pair has Remove', async ({ page }) => {
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const s1 = await box('#named-system');
  const p1 = await box('#named-shape');
  // At 1440 px: two selects of one width, side by side on one line. (The first look drew them 215 px wide; the look layer gives the card more padding.)
  expect(Math.round(p1.width)).toBe(Math.round(s1.width));
  expect(s1.width).toBeGreaterThanOrEqual(200);
  expect(Math.round(p1.y)).toBe(Math.round(s1.y));
  await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add another' }).click();
  const s2 = await box('#named-system-2');
  const p2 = await box('#named-shape-2');
  for (const [a, b] of [[s1, s2], [p1, p2]]) {
    expect(Math.round(b.x)).toBe(Math.round(a.x));
    expect(Math.round(b.width)).toBe(Math.round(a.width));
  }
  // The first row is as before.
  const s1After = await box('#named-system');
  expect([s1After.x, s1After.width]).toEqual([s1.x, s1.width]);
  await page.getByRole('button', { name: 'Remove pair 2' }).click();
  await expect(page.locator('#named-system-2')).toHaveCount(0);
  await expect(side(page)).toContainText('1 system with a second door');
  await expect(page.getByRole('button', { name: 'Add another' })).toBeEnabled();
});

test('step 5: two pairs never hold the same system and product', async ({ page }) => {
  await page.getByRole('button', { name: 'Add another' }).click();
  await expect(page.locator('#named-shape-2')).toHaveValue('hubspot');
  // What the other pair holds is not offered.
  await expect(page.locator('#named-shape-2 option[value="salesforce"]')).toBeDisabled();
  await expect(page.locator('#named-shape option[value="hubspot"]')).toBeDisabled();
  await expect(page.locator('#named-shape-2 option[value="hubspot"]')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Add another' })).toBeDisabled();
  await expect(side(page)).toContainText('2 systems with a second door');
  // Moving pair 2 to another system and back takes the product no other pair holds.
  const other = await page.locator('#named-system-2 option:not([disabled])').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter((v) => v !== 'customers'));
  await page.locator('#named-system-2').selectOption(other[0]);
  await page.locator('#named-system-2').selectOption('customers');
  await expect(page.locator('#named-shape-2')).toHaveValue('hubspot');
  await expect(page.locator('.named-pair select[id^="named-system"]')).toHaveCount(2);
});
