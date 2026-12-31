// Builder C2. /templates (screen 8): the drawn state shows the spec's text in order, and every control works.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.setTimeout(120_000);
const spec = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design/spec/Templates.json'), 'utf8'));

/** Every string appears in the page text in this order (other text may come between). */
async function expectInOrder(page: Page, strings: string[]) {
  const text = ((await page.locator('body').textContent()) ?? '').replace(/\s+/g, ' ');
  let at = 0;
  for (const s of strings) {
    const i = text.indexOf(s.replace(/\s+/g, ' '), at);
    expect(i, `"${s.slice(0, 60)}" in order`).toBeGreaterThanOrEqual(0);
    at = i + 1;
  }
}

const bodyRows = (page: Page) => page.locator('main table tbody tr');

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('drawn state: Insurance chosen, every string of screen 8 in order', async ({ page }) => {
  await page.goto('/templates');
  await expect(page.getByRole('heading', { level: 2, name: 'Insurance' })).toBeVisible();
  await expect(bodyRows(page)).toHaveCount(31);
  await expectInOrder(page, spec.text);
  await expect(page.getByRole('navigation', { name: 'Packs' }).getByRole('link', { name: /Insurance/ })).toHaveAttribute('aria-current', 'page');
  // The table is exactly the spec's rows.
  const rows = await bodyRows(page).evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => (td.textContent ?? '').trim())));
  expect(rows).toEqual(spec.data.tables[0].rows);
  // The Area options are the spec's.
  await expect(page.locator('#area option')).toHaveText(spec.data.lists.find((l: { id: string }) => l.id === 'area-options').items);
  await expect(page).toHaveTitle('Agent templates · Sicaya');
});

test('the head of the list: no small label over the heading, and its line says what an agent template is', async ({ page }) => {
  await page.goto('/templates');
  await expect(page.locator('main h1')).toHaveText('Agent templates');
  await expect(page.locator('main .page-label')).toHaveCount(0);
  await expect(page.locator('main .page-head .intro')).toHaveText(/^An agent template is a ready-made agent you can read here, .* 644 agent templates in 26 packs\.$/);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(/^Agent templates\s*\/\s*Insurance$/);
  await page.goto('/templates?pack=no-such-pack');
  await expect(page.locator('main h1')).toHaveText('Agent templates');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(/^Agent templates$/);
});

test('the back end serves the packs and the rows', async ({ request }) => {
  const packs = await (await request.get('/api/packs')).json();
  expect(packs.total).toBe(644);
  expect(packs.packCount).toBe(26);
  expect(packs.groups.map((g: { name: string }) => g.name)).toEqual(['Industries', 'Departments', 'Languages']);
  const items = packs.groups.flatMap((g: { packs: { name: string; count: number }[] }) => g.packs.map((p) => `${p.name} ${p.count}`));
  expect(items).toEqual(spec.controls.find((c: { id: string }) => c.id === 'pack').options);
  let sum = 0;
  for (const g of packs.groups) for (const p of g.packs) {
    const { templates } = await (await request.get(`/api/templates?pack=${p.id}`)).json();
    expect(templates.length, p.name).toBe(p.count);
    sum += templates.length;
  }
  expect(sum).toBe(644);
  expect((await (await request.get('/api/templates?pack=all')).json()).templates).toHaveLength(644);
  expect((await (await request.get('/api/templates')).json()).templates).toHaveLength(31);
});

test('a pack link chooses the pack and clears search and area', async ({ page }) => {
  await page.goto('/templates?pack=insurance&q=claim&area=Claims%20intake');
  await expect(bodyRows(page)).toHaveCount(4);
  await page.getByRole('navigation', { name: 'Packs' }).getByRole('link', { name: /^Banking/ }).click();
  await expect(page).toHaveURL(/\/templates\?pack=banking$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Banking' })).toBeVisible();
  await expect(page.getByText('31 templates, built against Meridian Trust Bank (simulated)')).toBeVisible();
  await expect(bodyRows(page)).toHaveCount(31);
  await expect(page.locator('#find-template')).toHaveValue('');
  await expect(page.locator('#area')).toHaveValue('All areas');
  await expect(page.getByRole('navigation', { name: 'Packs' }).getByRole('link', { name: /^Banking/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(/Agent templates\s*\/\s*Banking/);
  await page.getByRole('link', { name: /^Taiwan \(Traditional Chinese\)/ }).click();
  await expect(bodyRows(page)).toHaveCount(4);
});

test('search and area narrow the table, together, and keep the address', async ({ page }) => {
  await page.goto('/templates');
  await page.locator('#find-template').fill('broker');
  await expect(bodyRows(page)).toHaveCount(3);
  await expect(page).toHaveURL(/q=broker/);
  await page.locator('#find-template').fill('BROKER QUERY');
  await expect(bodyRows(page)).toHaveCount(1);
  await expect(bodyRows(page).first()).toContainText('Broker Query');
  await page.locator('#find-template').fill('');
  await page.locator('#area').selectOption('Underwriting');
  await expect(bodyRows(page)).toHaveCount(4);
  await expect(page).toHaveURL(/area=Underwriting/);
  await page.locator('#find-template').fill('renewal');
  await expect(bodyRows(page)).toHaveCount(1);
  await page.locator('#find-template').fill('nothing like this');
  await expect(bodyRows(page)).toHaveCount(1);
  await expect(bodyRows(page).first()).toHaveText('No template matches.');
  await page.locator('#area').selectOption('All areas');
  await page.locator('#find-template').fill('');
  await expect(bodyRows(page)).toHaveCount(31);
  // The address brings the filters back.
  await page.goto('/templates?pack=insurance&area=Health%20claims');
  await expect(bodyRows(page)).toHaveCount(3);
  await expect(page.locator('#area')).toHaveValue('Health claims');
});

// The page draws a change of the address a moment after it is made (the router updates in a transition), and on a
// busy computer that moment is long. Here both controls change inside it, in one go, so the second change is made
// before the page has drawn the first.
test('a search cleared and an area chosen before the page has caught up both count', async ({ page }) => {
  await page.goto('/templates');
  await page.locator('#find-template').fill('BROKER QUERY');
  await expect(bodyRows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/q=BROKER/);
  await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('#find-template')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    const area = document.querySelector<HTMLSelectElement>('#area')!;
    area.value = 'Underwriting';
    area.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(bodyRows(page)).toHaveCount(4);
  await expect(page).toHaveURL(/area=Underwriting/);
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.locator('#find-template')).toHaveValue('');
  await expect(page.locator('#area')).toHaveValue('Underwriting');
});

test('a template name opens its page; links of the head and crumbs work', async ({ page }) => {
  await page.goto('/templates');
  await page.getByRole('link', { name: 'Broker Query', exact: true }).click();
  await expect(page).toHaveURL(/\/templates\/broker-query$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Broker Query' })).toBeVisible();
  await page.goto('/templates?pack=hr');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Insurance' })).toBeVisible();
  await page.getByRole('link', { name: 'Runs', exact: true }).first().click();
  await expect(page).toHaveURL(/\/runs$/);
  await page.goto('/templates');
  await page.getByRole('link', { name: 'Companies', exact: true }).first().click();
  await expect(page).toHaveURL(/\/companies$/);
  await page.goto('/templates?pack=no-such-pack');
  await expect(page.getByText('This demo build holds no data for it yet.')).toBeVisible();
});

test('Deploy on Katonic shows the shared note', async ({ page }) => {
  await page.goto('/templates');
  await page.getByRole('button', { name: 'Deploy on Katonic' }).click();
  await expect(page.getByText('Not part of this demo build.')).toBeVisible();
});

test('an area in the address that is not one of the pack\'s reads as All areas', async ({ page }) => {
  await page.goto('/templates?pack=insurance&area=Nonsense');
  await expect(page.locator('#area')).toHaveValue('All areas');
  await expect(page.locator('main table tbody tr')).toHaveCount(31);
  await expect(page.getByText('No template matches.')).toHaveCount(0);
});

test('typing fast into the search never loses a character, in the field or the address', async ({ page }) => {
  await page.goto('/templates');
  await expect(bodyRows(page)).toHaveCount(31);
  const find = page.locator('#find-template');
  for (let i = 0; i < 8; i++) {
    await find.fill('');
    await expect(page).not.toHaveURL(/q=/);
    await find.focus();
    await page.keyboard.type('broker query');
    await expect(find).toHaveValue('broker query');
    await expect(page).toHaveURL(/q=broker\+query/);
    await expect(bodyRows(page)).toHaveCount(1);
  }
  // A link that changes the address still changes the field.
  await page.goto('/templates?pack=insurance&q=renewal');
  await expect(find).toHaveValue('renewal');
});
