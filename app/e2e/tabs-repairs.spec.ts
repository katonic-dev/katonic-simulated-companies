// Builder A2: the faults of review round 1 on Connect, Cases and Look inside, one test each.
// Run alone: E2E_PORT=8881 npx playwright test e2e/tabs-repairs.spec.ts
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.setTimeout(120_000);

const question = 'On what date will the loss adjuster visit the house?';

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

const active = (page: Page) => page.evaluate(() => `${document.activeElement?.tagName} ${(document.activeElement?.textContent ?? '').trim()}`);
const fontSize = (page: Page, sel: ReturnType<Page['locator']>) => sel.evaluate((el) => getComputedStyle(el).fontSize);

test('Look inside: a reset stays on the record and shows its starting data; focus stays on Reset', async ({ page }) => {
  await page.goto('/companies/thornmere/inside');
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  const reset = page.getByRole('button', { name: 'Reset to starting data' }).last();
  await reset.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Back to starting data.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /BRK-7503/ })).toBeVisible();
  await expect(page.getByText('Before the run: no request on file.')).toBeVisible();
  await expect(page.getByText(question)).toHaveCount(0);
  await expect(page).toHaveURL(/system=servicing&set=sv_brokers&record=BRK-7503/);
  expect(await active(page)).toBe('BUTTON Reset to starting data');
});

test('Look inside: Starting data changes in place, keeping focus and scroll', async ({ page }) => {
  await page.goto('/companies/thornmere');
  await page.getByRole('link', { name: 'Look inside', exact: true }).click();
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 250));
  await page.getByRole('button', { name: 'Starting data', exact: true }).focus();
  await page.evaluate(() => window.scrollTo(0, 250));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/view=start/);
  await expect(page.getByText('Before the run: no request on file.')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await active(page)).toBe('BUTTON Starting data');
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByText(question)).toBeVisible();
  await page.waitForTimeout(300);
  expect(await active(page)).toBe('BUTTON As it is now');
});

test('Look inside: with nothing changed, Only what changed names no system', async ({ page }) => {
  await page.goto('/companies/thornmere/inside');
  await expect(page.getByText(question)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Reset to starting data' }).last().click();
  await expect(page.getByText('Back to starting data.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Only what changed since the last reset' }).check();
  await expect(page.getByRole('heading', { name: /^Record sets of/ })).toHaveCount(0);
  await expect(page.locator('main .step-label')).toHaveCount(0);
  await expect(page.locator('main').getByText('No record changed', { exact: true })).toHaveCount(3);
});

test('Look inside: nested values are readable and related tables have titles', async ({ page }) => {
  await page.goto('/companies/thornmere/inside?system=health&set=health_schemes');
  await expect(page.locator('main table').first()).toBeVisible({ timeout: 30_000 });
  const main = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  expect(main).not.toContain('kind: per_year; amount');
  expect(main).not.toMatch(/sessions: ?(;|$)/);
  await page.goto('/companies/thornmere/inside?system=policy&set=wordings');
  await expect(page.getByRole('heading', { name: 'Clauses', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'clauses', exact: true })).toHaveCount(0);
});

test('Look inside: the no-data line has the size of the shared empty state', async ({ page }) => {
  await page.goto('/companies/meridian/inside');
  const line = page.locator('main').getByText('This demo build holds no data for it yet.').first();
  await expect(line).toBeVisible({ timeout: 30_000 });
  expect(await fontSize(page, line)).toBe('14px');
});

test('Connect with no system: no empty address, a line instead, and the side card stays', async ({ page, request }) => {
  await page.goto('/companies/thornmere/connect');
  const box = page.getByRole('checkbox', { name: 'servicing', exact: true });
  await expect(box).toBeChecked({ timeout: 30_000 });
  await box.focus();
  await page.keyboard.press('Space');
  await expect(page.getByText('Choose a system first.')).toBeVisible();
  expect((await (await request.get('/api/companies/thornmere/connection')).json()).chosen).toEqual([]);
  await expect(page.locator('#mcp-address')).toHaveCount(0);
  await expect(page.locator('#openapi-doc')).toHaveCount(0);
  await expect(page.locator('pre')).toHaveCount(0);
  await expect(page.getByText('Choose a system to see its tools.')).toBeVisible();
  await expect(page.locator('#api-key')).toBeVisible();
  // Focus stays on the box the user moved.
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value)).toBe('servicing');
  await page.keyboard.press('Space');
  await expect(page.locator('#mcp-address')).toBeVisible();
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value)).toBe('servicing');
});

test('ConnectNamed: the door radios keep focus, and every door card is half the row', async ({ page, request }) => {
  await page.goto('/companies/tarnwell/connect?system=support&door=zendesk');
  const zendesk = page.getByRole('radio', { name: /In the shape of Zendesk/ });
  await expect(zendesk).toBeChecked({ timeout: 30_000 });
  const widths = await page.locator('.tabs-door').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(widths.length).toBeGreaterThanOrEqual(2);
  for (const w of widths) expect(Math.abs(w - widths[0])).toBeLessThanOrEqual(1);
  await zendesk.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await (await request.get('/api/companies/tarnwell/connection')).json()).doors.support).toBe('plain');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value)).toBe('plain');
});

test('Cases: the Proof link is 13 px', async ({ page }) => {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  const proof = page.locator('main a.tabs-proof').first();
  await expect(proof).toBeVisible({ timeout: 30_000 });
  expect(await fontSize(page, proof)).toBe('13px');
});

test('Cases of another company: the cases a template page says are planted are there', async ({ page }) => {
  await page.goto('/companies/meridian/cases?template=sanctions-alert-review');
  await expect(page.getByRole('button', { name: 'Run 14 cases' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('This demo build holds no data for it yet.')).toHaveCount(0);
});

// Review round 2 (A2).
test('ConnectNamed: a door with no data gives no address, Copy or snippet entry', async ({ page }) => {
  await page.goto('/companies/tarnwell/connect?system=support&door=zendesk');
  const zendesk = page.getByRole('radio', { name: /In the shape of Zendesk/ });
  await expect(zendesk).toBeChecked({ timeout: 30_000 });
  const intercom = page.getByRole('radio', { name: /In the shape of Intercom/ });
  await intercom.click();
  await expect(intercom).toBeChecked();
  const step3 = page.locator('section').filter({ hasText: 'Give your agent the address and the key' }).last();
  await expect(step3.getByText('This demo build holds no data for it yet.')).toBeVisible();
  await expect(page.locator('#mcp-address')).toHaveCount(0);
  await expect(page.getByText('/support/intercom/mcp')).toHaveCount(0);
  await expect(page.getByText('tarnwell-support-intercom')).toHaveCount(0);
});

test('Cases: a template run that marked no case shows no result line', async ({ page, request }) => {
  const { sets } = await (await request.get('/api/companies/thornmere/case-sets')).json();
  const set = (sets as { id: string; runnable: boolean }[]).find((s) => s.id === 'claims-processing' && s.runnable) ?? (sets as { id: string; runnable: boolean }[]).find((s) => s.runnable && s.id !== 'broker-query')!;
  const { company } = await (await request.get('/api/companies/thornmere')).json();
  const caseIds = (company.cases as { id: string; set: string }[]).filter((c) => c.set === set.id).map((c) => c.id);
  const made = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent: { kind: 'template', templateId: set.id }, runsPerCase: 1, reach: 'hand' } });
  expect(made.status()).toBe(201);
  const { id: runId } = await made.json();
  const results = async () => (await (await request.get(`/api/companies/thornmere/case-results?set=${set.id}`)).json()) as { template: { runId: string; model: string; cases: Record<string, unknown> } | null };
  await expect.poll(async () => (await (await request.get(`/api/runs/${runId}`)).json()).run?.status, { timeout: 90_000 }).toBe('done');
  const { template } = await results();
  await page.goto(`/companies/thornmere/cases?template=${set.id}`);
  await expect(page.getByRole('button', { name: /^Run \d+ cases?$/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/, on \.$/)).toHaveCount(0);
  if (!template || Object.keys(template.cases).length === 0) await expect(page.locator('.tabs-cases-card .card-intro')).toHaveCount(0);
  else if (!template.model) await expect(page.locator('.tabs-cases-card .card-intro')).not.toContainText(', on');
});
