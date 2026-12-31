// Builder A2: /companies/:id/connect (screens 2 and 14). Strings in the spec's order, every control, and the changes
// that reach the back end (GET/PUT /api/companies/:id/connection).
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { expectSpecTextInOrder, specText as rawSpecText } from './named-text';

/** The spec's strings with runs of white space as one space (the snippet is one multi-line string). */
const specText = (name: string) => rawSpecText(name).map((s) => s.replace(/\s+/g, ' '));

test.setTimeout(120_000);

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('Thornmere connect shows screen 2 in order', async ({ page }) => {
  await page.goto('/companies/thornmere/connect');
  await expect(page.getByText('get_claim_status_for_broker', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  // The tools list loads after the connection (its own call): wait for it too, or the text is read without it.
  await expect(page.getByText('get_servicing_rules', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expectSpecTextInOrder(page, specText('Connect'));
});

test('Tarnwell support through Zendesk shows screen 14 in order', async ({ page, request }) => {
  await page.goto('/companies/tarnwell/connect?system=support&door=zendesk');
  await expect(page.getByText('resolve_tool_schema', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('radio', { name: /In the shape of Zendesk/ })).toBeChecked();
  const conn = await (await request.get('/api/companies/tarnwell/connection')).json();
  expect(conn.chosen).toEqual(['support']);
  expect(conn.doors.support).toBe('zendesk');
  await expectSpecTextInOrder(page, specText('ConnectNamed').filter((s) => s !== 'Simulated'));
});

test('choosing systems and doors reaches the back end', async ({ page, request }) => {
  await page.goto('/companies/thornmere/connect');
  await expect(page.getByText('1 of 18 chosen, 30 tools')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('checkbox', { name: 'claims', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'claims', exact: true })).toBeChecked();
  await expect(page.getByText(/^2 of 18 chosen, \d+ tools$/)).toBeVisible();
  await expect(page.locator('input[value="http://127.0.0.1:8216/claims/mcp"]')).toBeVisible();
  let conn = await (await request.get('/api/companies/thornmere/connection')).json();
  expect(conn.chosen).toEqual(expect.arrayContaining(['servicing', 'claims']));
  await page.getByRole('checkbox', { name: 'claims', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'claims', exact: true })).not.toBeChecked();
  await expect(page.getByText('1 of 18 chosen, 30 tools')).toBeVisible();
  conn = await (await request.get('/api/companies/thornmere/connection')).json();
  expect(conn.chosen).toEqual(['servicing']);

  // Tarnwell: switch the door to Plain and back.
  await page.goto('/companies/tarnwell/connect?system=support&door=zendesk');
  await expect(page.getByRole('radio', { name: /In the shape of Zendesk/ })).toBeChecked({ timeout: 30_000 });
  await page.getByRole('radio', { name: /^Plain/ }).click();
  await expect(page.getByRole('radio', { name: /^Plain/ })).toBeChecked();
  await expect(page.getByText('The 62 tools of support')).toBeVisible();
  await expect.poll(async () => (await (await request.get('/api/companies/tarnwell/connection')).json()).doors.support).toBe('plain');
  await page.getByRole('radio', { name: /In the shape of Intercom/ }).click();
  await expect(page.getByRole('radio', { name: /In the shape of Intercom/ })).toBeChecked();
  await expect(page.getByText('This demo build holds no data for it yet.').first()).toBeVisible();
  await expect.poll(async () => (await (await request.get('/api/companies/tarnwell/connection')).json()).doors.support).toBe('intercom');
});

test('key show, hide and copy buttons work', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/companies/thornmere/connect');
  const key = page.locator('#api-key');
  await expect(key).toHaveValue(/^•+$/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(key).toHaveValue(/^sk_[0-9a-f]{21}$/);
  await page.getByRole('button', { name: 'Hide' }).click();
  await expect(key).toHaveValue(/^•+$/);
  const copies = page.getByRole('button', { name: 'Copy' });
  await copies.first().click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('http://127.0.0.1:8216/servicing/mcp');
  await page.getByRole('link', { name: 'Choose cases' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases/);
});

test('connection answers its errors', async ({ request }) => {
  await request.post('/api/session/demo');
  expect((await request.put('/api/companies/thornmere/connection', { data: { systems: ['nope'] } })).status()).toBe(400);
  expect((await request.put('/api/companies/thornmere/connection', { data: { systems: 'x' } })).status()).toBe(400);
  const tools = await (await request.get('/api/companies/tarnwell/tools?system=support&door=zendesk')).json();
  expect(tools.tools).toHaveLength(34);
});
