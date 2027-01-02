// Builder C1: /companies (screens 7 and 15 as one page, ruling 7).
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText } from './named-text';

test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ request, page }) => {
  await resetData(request);
  await signInDemo(page);
});

const rows = (page: import('@playwright/test').Page) => page.locator('main table tbody tr');

test('the drawn state of screen 7: every string of the spec in order', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'All 20 companies' })).toBeVisible();
  await expect(rows(page)).toHaveCount(20);
  // Additions (ruling 7): the select "Has a system shaped like" and the link "All 66 products".
  await expect(page.locator('#shaped-like')).toHaveValue('');
  await expect(page.getByRole('link', { name: 'All 66 products' })).toHaveAttribute('href', '/named-systems');
  await expect(page.getByText('of 20 companies')).toHaveCount(0);
  await expectSpecTextInOrder(page, specText('Companies'));
});

test('the drawn state of screen 15: /companies?product=zendesk', async ({ page }) => {
  await page.goto('/companies?product=zendesk');
  await expect(page.getByRole('heading', { name: 'Companies with a system shaped like Zendesk' })).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('#shaped-like')).toHaveValue('zendesk');
  await expect(page.locator('#shaped-like')).toHaveClass(/input-active/);
  await expect(page.getByRole('heading', { name: 'Where a company runs' })).toHaveCount(0);
  await expectSpecTextInOrder(page, specText('CompaniesNamed'));
});

test('search narrows by name or what it is, the result line counts, Clear the filter brings back all', async ({ page }) => {
  const find = page.locator('#find-company');
  await find.fill('tarnwell group');
  await expect(rows(page)).toHaveCount(5);
  await expect(page.getByText('5 of 20 companies')).toBeVisible();
  await find.fill('HOSPITAL');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Halverne Health');
  await find.fill('no such company');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toHaveText('No company matches.');
  await expect(page.getByText('0 of 20 companies')).toBeVisible();
  await page.getByRole('link', { name: 'Clear the filter' }).click();
  await expect(find).toHaveValue('');
  await expect(rows(page)).toHaveCount(20);
  await expect(page.getByText('of 20 companies')).toHaveCount(0);
});

test('Industry narrows to its companies and works with the search', async ({ page }) => {
  const industry = page.locator('#industry');
  await expect(industry.locator('option')).toHaveText([
    'All industries', 'Banking', 'Insurance', 'Telecom', 'Healthcare', 'Government and public sector', 'Retail and restaurants',
    'Manufacturing', 'Oil, gas and energy', 'Utilities', 'Logistics and ports', 'Airlines and airports', 'Education',
  ]);
  await industry.selectOption('Insurance');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Thornmere Mutual Insurance');
  await expect(page.getByText('1 of 20 companies')).toBeVisible();
  await page.locator('#find-company').fill('bank');
  await expect(rows(page).first()).toHaveText('No company matches.');
  await industry.selectOption('All industries');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Meridian Trust Bank');
});

test('the product select goes to ?product= and Any product back; the other filters still apply', async ({ page }) => {
  const shaped = page.locator('#shaped-like');
  await expect(shaped.locator('optgroup')).toHaveCount(11);
  await expect(shaped.locator('option')).toHaveCount(67);
  await shaped.selectOption('okta');
  await expect(page).toHaveURL(/\/companies\?product=okta$/);
  await expect(page.getByRole('heading', { name: 'Companies with a system shaped like Okta' })).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Tarnwell Group IT systems');
  await expect(rows(page).first()).toContainText('identity as Okta or Entra');
  await shaped.selectOption('gong');
  await expect(page.getByText('0 of 20 companies')).toBeVisible();
  await expect(rows(page).first()).toHaveText('No company matches.');
  await shaped.selectOption('');
  await expect(page).toHaveURL(/\/companies$/);
  await expect(rows(page)).toHaveCount(20);
  // From screen 15, Clear the filter goes to the full list.
  await page.goto('/companies?product=zendesk');
  await page.getByRole('link', { name: 'Clear the filter' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('heading', { name: 'All 20 companies' })).toBeVisible();
});

test('Start marks a company running, in the list and in the back end', async ({ page, request }) => {
  const row = rows(page).filter({ hasText: 'Meridian Trust Bank' });
  await row.getByRole('button', { name: 'Start Meridian Trust Bank' }).click();
  await expect(row.getByText('Running')).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(0);
  const res = await request.get('/api/companies/meridian');
  expect((await res.json()).company.status).toBe('running');
  // On screen 15 the filter stays.
  await page.goto('/companies?product=zendesk');
  await rows(page).first().getByRole('button', { name: 'Start Tarnwell Group' }).click();
  await expect(rows(page).first().getByText('Running')).toBeVisible();
  await expect(page).toHaveURL(/product=zendesk/);
  await page.reload();
  await expect(rows(page).first().getByText('Running')).toBeVisible();
});

test('links: a company, a company of your own, All 66 products; Get the files is not in the demo', async ({ page }) => {
  await page.getByRole('button', { name: 'Get the files' }).click();
  await expect(page.getByText('Not part of this demo build.')).toBeVisible();
  await page.getByRole('link', { name: 'Thornmere Mutual Insurance', exact: true }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere$/);
  await page.goto('/companies');
  await page.getByRole('link', { name: 'Tarnwell Group', exact: true }).click();
  await expect(page).toHaveURL(/\/companies\/tarnwell$/);
  await page.goto('/companies');
  await page.getByRole('link', { name: 'A company of your own' }).click();
  await expect(page).toHaveURL(/\/companies\/new$/);
  await page.goto('/companies');
  await page.getByRole('link', { name: 'All 66 products' }).click();
  await expect(page).toHaveURL(/\/named-systems$/);
});

test('the Companies tab and the logo clear the search and the Industry', async ({ page }) => {
  await page.locator('#find-company').fill('thorn');
  await page.locator('#industry').selectOption('Insurance');
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('link', { name: 'Companies', exact: true }).first().click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('#find-company')).toHaveValue('');
  await expect(page.locator('#industry')).toHaveValue('All industries');
  await expect(rows(page)).toHaveCount(20);
  await page.locator('#find-company').fill('thorn');
  await page.locator('a.brand').click();
  await expect(page.locator('#find-company')).toHaveValue('');
  await expect(rows(page)).toHaveCount(20);
});

test('choosing a product keeps the search and the Industry', async ({ page }) => {
  await page.locator('#industry').selectOption('Banking');
  await page.locator('#shaped-like').selectOption('zendesk');
  await expect(page).toHaveURL(/product=zendesk/);
  await expect(page.locator('#industry')).toHaveValue('Banking');
  await expect(rows(page).first()).toHaveText('No company matches.');
  await expect(page.getByText('0 of 20 companies')).toBeVisible();
  await page.locator('#industry').selectOption('All industries');
  await page.locator('#find-company').fill('group');
  await page.locator('#shaped-like').selectOption('okta');
  await expect(page.locator('#find-company')).toHaveValue('group');
  await expect(rows(page)).toHaveCount(1);
});

// The page draws a change of the address a moment after it is made (the router updates in a transition), and on a
// busy computer that moment is long. Here two controls change inside it, in one go, so the second change is made
// before the page has drawn the first.
test('two filters changed before the page has caught up both count: the search with the Industry, the Industry with a product', async ({ page }) => {
  await page.locator('#find-company').fill('thornmere');
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/q=thornmere/);
  await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('#find-company')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    const industry = document.querySelector<HTMLSelectElement>('#industry')!;
    industry.value = 'Banking';
    industry.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Meridian Trust Bank');
  await expect(page).toHaveURL(/industry=Banking/);
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.locator('#find-company')).toHaveValue('');
  await page.evaluate(() => {
    const industry = document.querySelector<HTMLSelectElement>('#industry')!;
    industry.value = 'Telecom';
    industry.dispatchEvent(new Event('change', { bubbles: true }));
    const shaped = document.querySelector<HTMLSelectElement>('#shaped-like')!;
    shaped.value = 'zendesk';
    shaped.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page).toHaveURL(/product=zendesk/);
  await expect(page).toHaveURL(/industry=Telecom/);
  await expect(page.locator('#industry')).toHaveValue('Telecom');
  await expect(page.locator('#shaped-like')).toHaveValue('zendesk');
});

test('Start by keyboard keeps focus in the row, on the company name', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Start Meridian Trust Bank' });
  await button.focus();
  await page.keyboard.press('Enter');
  const row = rows(page).filter({ hasText: 'Meridian Trust Bank' });
  await expect(row.getByText('Running')).toBeVisible();
  await expect(row.getByRole('link', { name: 'Meridian Trust Bank' })).toBeFocused();
});

test('a long name with no spaces does not widen the Company column', async ({ page, request }) => {
  expect((await request.post('/api/companies', { data: { name: 'A'.repeat(120), startsFrom: 'thornmere' } })).status()).toBe(201);
  await page.reload();
  await expect(rows(page)).toHaveCount(21);
  const widths = await page.locator('main table thead th').evaluateAll((ths) => ths.map((th) => th.getBoundingClientRect().width));
  const table = await page.locator('main table').evaluate((t) => t.getBoundingClientRect().width);
  expect(widths[0]).toBeLessThan(table * 0.4);
});

test('typing fast into the search never loses a character, in the field or the address', async ({ page }) => {
  const find = page.locator('#find-company');
  await expect(rows(page)).toHaveCount(20);
  for (let i = 0; i < 8; i++) {
    await find.fill('');
    await expect(page).not.toHaveURL(/q=/);
    await find.focus();
    await page.keyboard.type('tarnwell group');
    await expect(find).toHaveValue('tarnwell group');
    await expect(page).toHaveURL(/q=tarnwell\+group/);
    await expect(rows(page)).toHaveCount(5);
  }
  await page.getByRole('link', { name: 'Clear the filter' }).click();
  await expect(find).toHaveValue('');
});
