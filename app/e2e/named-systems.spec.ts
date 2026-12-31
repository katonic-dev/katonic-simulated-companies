// Builder C1: /named-systems (screen 16).
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText } from './named-text';

test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ request, page }) => {
  await resetData(request);
  await signInDemo(page);
  await page.goto('/named-systems');
  await expect(page.getByRole('heading', { name: 'Named systems', level: 1 })).toBeVisible();
  await expect(page.locator('main table')).toHaveCount(11);
});

test('the drawn state: every string of the spec in order, 66 rows in 11 groups', async ({ page }) => {
  await expect(page.locator('main table tbody tr')).toHaveCount(66);
  await expect(page).toHaveTitle('Named systems · Sicaya');
  await expectSpecTextInOrder(page, specText('NamedSystems'));
});

test('only Zendesk links, to Connect of Tarnwell Group through its Zendesk door', async ({ page }) => {
  await expect(page.locator('main table a')).toHaveCount(1);
  const link = page.locator('main table a');
  await expect(link).toHaveText('Zendesk');
  await expect(link).toHaveAttribute('href', '/companies/tarnwell/connect?system=support&door=zendesk');
  await link.click();
  await expect(page).toHaveURL(/\/companies\/tarnwell\/connect\?system=support&door=zendesk$/);
});

test('the four filters work together; the group counts follow; nothing matching says so', async ({ page }) => {
  await page.locator('#find-product').fill('google');
  await expect(page.locator('main table')).toHaveCount(3);
  await expect(page.locator('main table tbody tr')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Marketing and web 2 products' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Files 1 product' })).toBeVisible();
  await page.locator('#find-product').fill('');

  await page.locator('#kind').selectOption('Finance');
  await expect(page.locator('main table')).toHaveCount(1);
  await expect(page.locator('main table tbody tr')).toHaveText([/SAP/, /Stripe/]);
  await page.locator('#status').selectOption("Fits today's data");
  await expect(page.locator('main table tbody tr')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Finance 1 product' })).toBeVisible();
  await page.locator('#step').selectOption('Step 4');
  await expect(page.locator('main table')).toHaveCount(0);
  await expect(page.getByText('No product matches.')).toBeVisible();

  await page.locator('#kind').selectOption('All kinds');
  await page.locator('#status').selectOption('Needs a new system');
  await page.locator('#step').selectOption('Step 2');
  await expect(page.locator('main table tbody tr')).toHaveCount(4);
  await page.locator('#step').selectOption('All steps');
  await page.locator('#status').selectOption('All');
  await expect(page.locator('main table tbody tr')).toHaveCount(66);
  // The four facts stay as drawn.
  await expect(page.getByRole('region', { name: 'Facts' })).toContainText('66');
});
