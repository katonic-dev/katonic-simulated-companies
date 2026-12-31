// Builder A1. The Overview of a company, /companies/:id (screens 1 and 13), for all 20 companies and a company of
// your own. Run alone: E2E_PORT=8862 npx playwright test e2e/company-overview.spec.ts
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.setTimeout(120_000);

const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), rel), 'utf8'));
const specText = (name: string): string[] => readJson(`design/spec/${name}.json`).text;

/** The text of the page as written (not as CSS shows it), one text node per entry, in document order. */
async function pageTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // Text nodes next to each other in one element are one text (React writes "Company date {date}" as two nodes).
    const out: string[] = [];
    let lastParent: Element | null = null;
    let lastNode: Node | null = null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest('script,style') !== null || !el.getClientRects().length) continue;
      const raw = n.textContent ?? '';
      if (el === lastParent && lastNode && lastNode.nextSibling === n && out.length) out[out.length - 1] = (out[out.length - 1] + raw).replace(/\s+/g, ' ');
      else if (raw.trim()) out.push(raw.replace(/\s+/g, ' '));
      else continue;
      lastParent = el;
      lastNode = n;
    }
    return out.map((t) => t.trim()).filter(Boolean);
  });
}

/** Every string of the spec, in order, as a whole text of the page (additions in between are skipped). */
async function expectTextInOrder(page: Page, expected: string[]) {
  const texts = await pageTexts(page);
  let at = 0;
  const missing: string[] = [];
  for (const s of expected) {
    const i = texts.indexOf(s, at);
    if (i < 0) missing.push(`${s} (after "${texts[at - 1] ?? ''}")`);
    else at = i + 1;
  }
  expect(missing, 'strings of the spec not found in order').toEqual([]);
}

test.beforeEach(async ({ request, page }) => {
  await resetData(request);
  await signInDemo(page);
});

test('Thornmere reads as screen 1, every string in order', async ({ page }) => {
  await page.goto('/companies/thornmere');
  await expect(page.getByRole('heading', { name: 'The 18 systems' })).toBeVisible();
  await expectTextInOrder(page, specText('Company'));
  await expect(page).toHaveTitle('Overview · Thornmere Mutual Insurance · Sicaya');
});

test('Thornmere: every control does its behaviour', async ({ page, request }) => {
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  await expect(main.getByRole('link', { name: 'Run a template' })).toHaveAttribute('href', '/templates?pack=insurance');
  await expect(main.getByRole('link', { name: 'Connect your agent' }).first()).toHaveAttribute('href', '/companies/thornmere/connect');
  await expect(main.getByRole('link', { name: 'Connect your agent' }).nth(1)).toHaveAttribute('href', '/companies/thornmere/connect');
  await expect(main.getByRole('link', { name: 'See the 31 templates' })).toHaveAttribute('href', '/templates?pack=insurance');
  const tabs = page.getByRole('navigation', { name: 'Company' });
  for (const [label, href] of [
    ['Overview', '/companies/thornmere'],
    ['Connect', '/companies/thornmere/connect'],
    ['Cases', '/companies/thornmere/cases'],
    ['Runs', '/companies/thornmere/runs'],
    ['Look inside', '/companies/thornmere/inside'],
  ])
    await expect(tabs.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);

  // Deploy on Katonic: the shared note and nothing else.
  await main.getByRole('link', { name: 'Deploy on Katonic' }).click();
  await expect(main.getByText('Not part of this demo build.')).toBeVisible();
  await expect(page).toHaveURL(/\/companies\/thornmere$/);

  // Change date: a date field in place; Cancel changes nothing, Save reaches the back end.
  await main.getByRole('button', { name: 'Change date' }).click();
  const field = main.getByLabel('Company date');
  await expect(field).toHaveValue('2026-11-26');
  await main.getByRole('button', { name: 'Cancel' }).click();
  await expect(field).toHaveCount(0);
  await main.getByRole('button', { name: 'Change date' }).click();
  await field.fill('2026-12-03');
  await main.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('Company date 3 Dec 2026')).toBeVisible();
  expect((await (await request.get('/api/companies/thornmere')).json()).company.companyDate).toBe('3 Dec 2026');

  // Reset to starting data: the date goes back, a small confirmation shows.
  await main.getByRole('button', { name: 'Reset to starting data' }).click();
  await expect(main.getByText('Back to starting data.')).toBeVisible();
  await expect(main.getByText('Company date 26 Nov 2026')).toBeVisible();
  expect((await (await request.get('/api/companies/thornmere')).json()).company.companyDate).toBe('26 Nov 2026');

  // The links lead where they say.
  await main.getByRole('link', { name: 'See the 31 templates' }).click();
  await expect(page).toHaveURL(/\/templates\?pack=insurance$/);
  await page.goBack();
  await main.getByRole('link', { name: 'Connect your agent' }).first().click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/connect$/);
});

test('PATCH /api/companies/:id checks its date', async ({ request }) => {
  const bad = await request.patch('/api/companies/thornmere', { data: { companyDate: '31 Feb 2026' } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toBe('Give the company date as a day, for example 26 Nov 2026.');
  expect((await request.patch('/api/companies/nobody', { data: { companyDate: '2026-12-01' } })).status()).toBe(404);
  expect((await request.patch('/api/companies/meridian', { data: { companyDate: '2026-12-01' } })).status()).toBe(409);
  const ok = await request.patch('/api/companies/thornmere', { data: { companyDate: '1 dec 2026' } });
  expect((await ok.json()).company.companyDate).toBe('1 Dec 2026');
});

test('Tarnwell Group reads as screen 13, every string in order', async ({ page }) => {
  await page.goto('/companies/tarnwell');
  await expect(page.getByRole('heading', { name: 'The 11 systems' })).toBeVisible();
  await expectTextInOrder(page, specText('CompanyNamed'));
  // The parts of screen 1 that screen 13 does not have.
  for (const gone of ['Two ways to test', 'Where it runs', 'Doors']) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
  // Each product is its own tag.
  const people = page.getByRole('row', { name: /^people/ });
  await expect(people.locator('.tag')).toHaveText(['Workday', 'HiBob']);
});

test('Tarnwell Group: every control does its behaviour, Start reaches the back end', async ({ page, request }) => {
  await page.goto('/companies/tarnwell');
  const main = page.getByRole('main');
  await expect(main.getByRole('link', { name: 'Run a template' })).toHaveAttribute('href', '/templates?pack=finance');
  await expect(main.getByRole('link', { name: 'Connect your agent' })).toHaveAttribute('href', '/companies/tarnwell/connect');
  await expect(main.getByRole('link', { name: 'support', exact: true })).toHaveAttribute('href', '/companies/tarnwell/connect?system=support&door=zendesk');
  await expect(main.getByRole('link', { name: 'people', exact: true })).toHaveAttribute('href', '/companies/tarnwell/connect?system=people&door=workday');
  await expect(main.getByRole('link', { name: 'registry', exact: true })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'All 66 products' })).toHaveAttribute('href', '/named-systems');

  await expect(main.getByText('Not started', { exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(main.getByText('Running', { exact: true })).toBeVisible();
  // Tarnwell has no company date, so there is no date to change (review round 2).
  await expect(main.getByRole('button', { name: 'Reset to starting data' })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Change date' })).toHaveCount(0);
  expect((await (await request.get('/api/companies/tarnwell')).json()).company.status).toBe('running');

  await main.getByRole('link', { name: 'support', exact: true }).click();
  await expect(page).toHaveURL(/\/companies\/tarnwell\/connect\?system=support&door=zendesk$/);
  await page.goBack();
  await main.getByRole('link', { name: 'All 66 products' }).click();
  await expect(page).toHaveURL(/\/named-systems$/);
});

test('every company: its systems add up to screen 7, and its page shows them', async ({ page, request }) => {
  const { companies } = await (await request.get('/api/companies')).json();
  expect(companies).toHaveLength(20);
  for (const row of companies as { id: string; systems: number; operations: number }[]) {
    const { company } = await (await request.get(`/api/companies/${row.id}`)).json();
    expect(company.systemList.length, row.id).toBe(row.systems);
    expect(company.systemList.reduce((n: number, s: { operations: number }) => n + s.operations, 0), row.id).toBe(row.operations);
  }
  for (const id of ['meridian', 'lanchuan', 'tarnwell-it']) {
    const { company } = await (await request.get(`/api/companies/${id}`)).json();
    await page.goto(`/companies/${id}`);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: `The ${company.systems} systems` })).toBeVisible();
    const first = company.systemList[0];
    const row = main.getByRole('row').nth(1);
    await expect(row).toContainText(first.id);
    await expect(row).toContainText(first.holds);
    await expect(row).toContainText(String(first.operations));
    await expect(main.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  }
  // A company with a named door that is not drawn (Tarnwell IT: identity as Okta or Entra) gets the parts of screen 13.
  await expect(page.getByRole('main').getByText('Also answers as')).toBeVisible();
  await expect(page.getByRole('row', { name: /^identity/ }).locator('.tag')).toHaveText(['Okta', 'Entra']);
});

test('a company of your own opens on this page and its date goes back on reset', async ({ page, request }) => {
  const made = await request.post('/api/companies', { data: { name: 'Harrow Mutual', startsFrom: 'thornmere', systems: ['policy', 'claims', 'servicing'] } });
  expect(made.status()).toBe(201);
  const { id } = await made.json();
  await page.goto(`/companies/${id}`);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Harrow Mutual', level: 1 })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'The 3 systems' })).toBeVisible();
  await expect(main.getByRole('row')).toHaveCount(4);
  await main.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(main.getByText('Company date 26 Nov 2026')).toBeVisible();
  await main.getByRole('button', { name: 'Change date' }).click();
  await main.getByLabel('Company date').fill('2027-01-05');
  await main.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('Company date 5 Jan 2027')).toBeVisible();
  await main.getByRole('button', { name: 'Reset to starting data' }).click();
  await expect(main.getByText('Company date 26 Nov 2026')).toBeVisible();
  expect((await (await request.get(`/api/companies/${id}`)).json()).company.companyDate).toBe('26 Nov 2026');
});

// Review round 1 (A1).
test('Thornmere: the links of the cards take the card width, and the systems intro is not capped', async ({ page }) => {
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Two ways to test' })).toBeVisible({ timeout: 30_000 });
  const width = async (name: string) => (await main.getByRole('link', { name, exact: true }).last().boundingBox())!.width;
  expect(await width('Connect your agent')).toBeGreaterThan(400);
  expect(await width('See the 31 templates')).toBeGreaterThan(400);
  expect(await width('Deploy on Katonic')).toBeGreaterThan(900);
  const intro = main.getByText('Each system has its own MCP address and its own OpenAPI document.');
  expect((await intro.boundingBox())!.width).toBeGreaterThan(900);
});

test('Change date: Cancel, Save and Escape put focus back on Change date', async ({ page }) => {
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  const change = main.getByRole('button', { name: 'Change date' });
  await change.focus();
  await page.keyboard.press('Enter');
  await expect(main.getByLabel('Company date')).toBeFocused();
  await main.getByRole('button', { name: 'Cancel' }).click();
  await expect(change).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(main.getByLabel('Company date')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(main.getByLabel('Company date')).toHaveCount(0);
  await expect(change).toBeFocused();
  await page.keyboard.press('Enter');
  await main.getByLabel('Company date').fill('2027-01-05');
  await main.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('Company date 5 Jan 2027')).toBeVisible();
  await expect(change).toBeFocused();
});

// Review round 2 (A1).
const activeText = (page: Page) => page.evaluate(() => `${document.activeElement?.tagName} ${(document.activeElement?.textContent ?? '').trim()}`);

test('Start and Reset keep the keyboard focus on the status row', async ({ page, request }) => {
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  const reset = main.getByRole('button', { name: 'Reset to starting data' });
  await reset.focus();
  await page.keyboard.press('Enter');
  await expect(main.getByText('Back to starting data.')).toBeVisible();
  expect(await activeText(page)).toBe('BUTTON Reset to starting data');

  // Not started, with a date (a company of your own from Thornmere): focus goes to Change date.
  const made = await request.post('/api/companies', { data: { name: 'Focus Co', startsFrom: 'thornmere', systems: ['policy'] } });
  const { id } = await made.json();
  await page.goto(`/companies/${id}`);
  await main.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(main.getByText('Running', { exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Change date' })).toBeFocused();

  // Not started, no date (Tarnwell): focus goes to Reset to starting data.
  await page.goto('/companies/tarnwell');
  await main.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(main.getByText('Running', { exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Reset to starting data' })).toBeFocused();
});

test('Change date: the field takes only the years the back end takes', async ({ page }) => {
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Change date' }).click();
  const field = main.getByLabel('Company date');
  await expect(field).toHaveAttribute('min', '1900-01-01');
  await expect(field).toHaveAttribute('max', '2999-12-31');
  await field.fill('9999-12-31');
  await main.getByRole('button', { name: 'Save' }).click();
  expect(await field.evaluate((el) => (el as HTMLInputElement).validity.rangeOverflow)).toBe(true);
  await expect(main.getByText('Give the company date as a day, for example 26 Nov 2026.')).toHaveCount(0);
});

test('a company of your own: the template links open its Cases, which list the templates that work there', async ({ page, request }) => {
  const made = await request.post('/api/companies', { data: { name: 'Review Co Two', startsFrom: 'thornmere', systems: ['policy', 'claims', 'servicing'] } });
  const { id } = await made.json();
  await page.goto(`/companies/${id}`);
  const main = page.getByRole('main');
  const see = main.getByRole('link', { name: /^See the \d+ templates$/ });
  const n = Number(((await see.textContent()) ?? '').match(/\d+/)![0]);
  await expect(see).toHaveAttribute('href', `/companies/${id}/cases`);
  await expect(main.getByRole('link', { name: 'Run a template' })).toHaveAttribute('href', `/companies/${id}/cases`);
  await see.click();
  await expect(page).toHaveURL(new RegExp(`/companies/${id}/cases$`));
  await expect(page.locator('#case-set option')).toHaveCount(n, { timeout: 30_000 });
});
