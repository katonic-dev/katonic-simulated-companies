// The whole journey of the brief (steps A to I) as one test in one browser session: from the sign-in page to
// Log out, through the controls on the pages only. The back end is put back to its starting data before the
// test (setup, not part of the journey); after that every step is a click, a key or a typed value on a page.
import { expect, test, type Page } from '@playwright/test';
import { demoUser, resetData } from './helpers';

test.describe.configure({ timeout: 300_000 });
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const RUN_URL = /\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/;

/** Wait for the run page to play out to the end; returns the run id. */
async function playsOut(page: Page, cases: number) {
  await expect(page).toHaveURL(RUN_URL, { timeout: 30_000 });
  const noun = cases === 1 ? 'case' : 'cases';
  await expect(page.locator('main h1')).toHaveText(`Ran ${cases} ${noun}`, { timeout: 60_000 });
  await expect(page.getByText(`${cases} of ${cases} done`).first()).toBeVisible();
  return page.url().split('/').pop()!;
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Company' });
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Breadcrumb' });

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('the journey of the brief, A to I, in one session', async ({ page }) => {
  const main = page.getByRole('main');

  // A. Signed out, / shows the sign-in page. A wrong password shows an error; the demo account lands on Companies.
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
  await expect(nav(page)).toHaveCount(0);
  await page.getByLabel('Email').fill(demoUser().email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.getByRole('button', { name: 'Use the demo account' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(main.getByRole('heading', { name: 'Simulated companies', level: 1 })).toBeVisible();

  // B. Companies: search, filter, clear; start a company that is not started; open Thornmere.
  const rows = main.locator('table tbody tr');
  await expect(rows).toHaveCount(19);
  await page.locator('#find-company').fill('thornmere');
  await expect(rows).toHaveCount(1);
  await expect(main.getByText('1 of 19 companies')).toBeVisible();
  await page.locator('#find-company').fill('');
  await page.locator('#industry').selectOption('Banking');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Meridian Trust Bank');
  await page.locator('#industry').selectOption('Telecom');
  await expect(rows.first()).toContainText('Larkstone Telecom');
  await main.getByRole('link', { name: 'Clear the filter' }).click();
  await expect(rows).toHaveCount(19);
  const larkstone = rows.filter({ hasText: 'Larkstone Telecom' });
  await expect(larkstone).toContainText('Not started');
  await larkstone.getByRole('button', { name: 'Start Larkstone Telecom' }).click();
  await expect(larkstone).toContainText('Running');
  await expect(larkstone.getByRole('button')).toHaveCount(0);
  await main.getByRole('link', { name: 'Thornmere Mutual Insurance' }).click();

  // C. Company overview, Connect (choose a system, copy the address and the key), Cases, run your own agent.
  await expect(page).toHaveURL(/\/companies\/thornmere$/);
  await expect(main.getByRole('heading', { name: 'Thornmere Mutual Insurance', level: 1 })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'The 18 systems' })).toBeVisible();
  await main.getByRole('link', { name: 'Connect your agent' }).first().click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/connect$/);
  await expect(main.getByText('1 of 18 chosen, 30 tools')).toBeVisible({ timeout: 30_000 });
  await main.getByRole('checkbox', { name: 'claims', exact: true }).click();
  await expect(main.getByText(/^2 of 18 chosen/)).toBeVisible();
  await main.getByRole('checkbox', { name: 'claims', exact: true }).click();
  await expect(main.getByText('1 of 18 chosen, 30 tools')).toBeVisible();
  await main.getByRole('button', { name: 'Copy' }).first().click();
  await expect(main.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('http://127.0.0.1:8216/servicing/mcp');
  await main.getByRole('button', { name: 'Show' }).click();
  const key = await page.locator('#api-key').inputValue();
  expect(key).toMatch(/^sk_[0-9a-f]{21}$/);
  await page.locator('.copy-row').filter({ has: page.locator('#api-key') }).getByRole('button', { name: 'Copy' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(key);
  await main.getByRole('link', { name: 'Choose cases' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases/);
  await page.locator('#case-set').selectOption('broker-query');
  await expect(page.locator('#agent')).toHaveValue('own');
  await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
  await expect(main.getByRole('button', { name: 'Run 0 cases' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Choose case BQ-7606' }).check();
  await expect(main.getByRole('button', { name: 'Run 1 case' })).toBeEnabled();
  await page.getByRole('checkbox', { name: 'Choose all cases' }).check();
  await main.getByRole('button', { name: 'Run 11 cases' }).click();
  await expect(page).toHaveURL(RUN_URL, { timeout: 30_000 });
  await expect(page.locator('main h1')).toHaveText('Running 11 cases', { timeout: 30_000 });
  const own = await playsOut(page, 11);
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('naive_agent.py');

  // D. The proof of a failed case, Run again, the proof of a passed case, Compare, Share proof.
  await main.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(`/runs/${own}/cases/bq-7606`);
  await expect(page.locator('main .verdict')).toHaveText('Fail');
  await expect(main.getByText('2 of 7 checks')).toBeVisible();
  await main.getByRole('button', { name: 'Run again' }).click();
  const again = await playsOut(page, 1);
  expect(again).not.toBe(own);
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('ported_agent.py');
  await main.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(`/runs/${again}/cases/bq-7606`);
  await expect(page.locator('main .verdict')).toHaveText('Pass');
  await expect(main.getByText('7 of 7 checks')).toBeVisible();
  await main.getByRole('button', { name: 'Share proof' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/runs/${again}/cases/bq-7606`);
  await main.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`/compare?a=${again}&b=${own}&case=bq-7606`);
  await expect(page.getByRole('region', { name: 'Run A' }).getByRole('heading')).toHaveText('ported_agent.py');
  await expect(page.getByRole('region', { name: 'Run B' }).getByRole('heading')).toHaveText('naive_agent.py');
  await page.getByRole('region', { name: 'Run B' }).getByRole('link', { name: 'Open proof' }).click();
  await expect(page).toHaveURL(`/runs/${own}/cases/bq-7606`);
  await expect(page.getByRole('region', { name: 'Run A' })).toHaveCount(0);
  await expect(page.locator('main .verdict')).toHaveText('Fail');
  // The failed proof's Compare gives the pair of the two own runs; its breadcrumb goes back to the run.
  await crumbs(page).getByRole('link', { name: /^Run of / }).click();
  await expect(page).toHaveURL(`/runs/${own}`);

  // E. Look inside: a system, a record set, a record; now against starting data; reset to starting data.
  await crumbs(page).getByRole('link', { name: 'Thornmere Mutual Insurance' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere$/);
  await tabs(page).getByRole('link', { name: 'Look inside', exact: true }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/inside/);
  await page.getByRole('navigation', { name: 'Systems' }).getByRole('link', { name: 'servicing', exact: true }).click();
  await expect(page).toHaveURL(/system=servicing/);
  await page.getByRole('navigation', { name: 'Record sets of servicing' }).getByRole('link', { name: 'Brokers sv_brokers', exact: true }).click();
  await expect(page).toHaveURL(/set=sv_brokers/);
  await main.getByRole('link', { name: 'BRK-7503', exact: true }).click();
  await expect(page).toHaveURL(/record=BRK-7503/);
  await expect(main.getByText('CBK-7503-1').first()).toBeVisible();
  await main.getByRole('button', { name: 'Starting data', exact: true }).click();
  await expect(page).toHaveURL(/view=start/);
  await main.getByRole('button', { name: 'As it is now', exact: true }).click();
  await expect(page).not.toHaveURL(/view=start/);
  // The record changed by a run leads to its proof, and the proof back here through the company's tabs.
  await main.getByRole('link', { name: 'See the proof' }).click();
  await expect(page).toHaveURL(/\/runs\/run-[\w-]+\/cases\/bq-7606$/, { timeout: 30_000 });
  await page.goBack();
  await expect(page).toHaveURL(/record=BRK-7503/);
  await main.getByRole('button', { name: 'Reset to starting data' }).click();
  await expect(main.getByText('Back to starting data.')).toBeVisible();
  await expect(main.getByText('No record changed').first()).toBeVisible();

  // F. Templates: a pack, a template, its cases on its company, run, proof.
  await nav(page).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);
  await expect(page.locator('main h1')).toHaveText('Agent templates');
  await page.getByRole('navigation', { name: 'Packs' }).getByRole('link', { name: /^Banking/ }).click();
  await expect(page).toHaveURL(/\/templates\?pack=banking$/);
  await page.getByRole('navigation', { name: 'Packs' }).getByRole('link', { name: /^Insurance/ }).click();
  await expect(page).toHaveURL(/\/templates\?pack=insurance$/);
  await main.getByRole('link', { name: 'Broker Query', exact: true }).click();
  await expect(page).toHaveURL('/templates/broker-query');
  await expect(page.locator('main h1')).toHaveText('Broker Query');
  await main.getByRole('link', { name: 'See the cases' }).click();
  await expect(page).toHaveURL('/companies/thornmere/cases?template=broker-query');
  await expect(page.locator('#agent')).toHaveValue('template');
  await main.getByRole('button', { name: 'Run 11 cases' }).click();
  const tpl = await playsOut(page, 11);
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('Broker Query, a template');
  await main.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(`/runs/${tpl}/cases/bq-7606`);
  await expect(page.locator('main .verdict')).toHaveText('Pass');
  await expect(main.getByText('9 seconds, 4 model calls')).toBeVisible();

  // G. A company of your own: fill the steps, save, find it in Companies, open it.
  await nav(page).getByRole('link', { name: 'Companies' }).click();
  await main.getByRole('link', { name: 'A company of your own' }).click();
  await expect(page).toHaveURL('/companies/new');
  await main.getByRole('checkbox', { name: 'health' }).uncheck();
  await page.locator('#f-short').fill('Harrow');
  await page.locator('#named-shape').selectOption('hubspot');
  await main.getByLabel('Name in your list of companies').fill('Harrow Mutual');
  await main.getByRole('button', { name: 'Make the company' }).click();
  await expect(page).toHaveURL(/\/companies\/harrow-mutual$/);
  await expect(main.getByRole('heading', { name: 'Harrow Mutual', level: 1 })).toBeVisible();
  await nav(page).getByRole('link', { name: 'Companies' }).click();
  await expect(rows.first()).toContainText('Harrow Mutual');
  await expect(main.getByRole('heading', { name: 'All 20 companies' })).toBeVisible();
  await page.locator('#find-company').fill('harrow');
  await expect(rows).toHaveCount(1);
  await main.getByRole('link', { name: 'Harrow Mutual' }).click();
  await expect(page).toHaveURL(/\/companies\/harrow-mutual$/);
  await expect(main.getByRole('heading', { name: 'The 17 systems' })).toBeVisible();
  // Its tabs work on its own data.
  for (const [tab, h1] of [['Connect', 'Connect your own agent'], ['Cases', 'Cases'], ['Runs', 'Runs']] as const) {
    await tabs(page).getByRole('link', { name: tab, exact: true }).click();
    await expect(page.locator('main h1')).toHaveText(h1);
    await expect(main.getByText('This page could not be shown.')).toHaveCount(0);
  }
  await expect(main.getByText('No runs yet.')).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Look inside', exact: true }).click();
  // Look inside has the compact company header and its own title (25 Dec 2026).
  await expect(page.locator('main h1')).toHaveText('Look inside');
  await expect(page.locator('.company-compact-row')).toContainText('Harrow Mutual');
  await expect(page.getByRole('navigation', { name: 'Systems' })).toBeVisible();

  // H. Named systems: the list and its filters; Connect through a named door; Tarnwell Group; Companies by product.
  await nav(page).getByRole('link', { name: 'Companies' }).click();
  await main.getByRole('link', { name: 'All 66 products' }).click();
  await expect(page).toHaveURL('/named-systems');
  await expect(main.locator('table tbody tr')).toHaveCount(66);
  await page.locator('#kind').selectOption('Finance');
  await expect(main.locator('table')).toHaveCount(1);
  await page.locator('#kind').selectOption('All kinds');
  await page.locator('#find-product').fill('zendesk');
  await expect(main.locator('table tbody tr')).toHaveCount(1);
  await main.locator('table').getByRole('link', { name: 'Zendesk' }).click();
  await expect(page).toHaveURL('/companies/tarnwell/connect?system=support&door=zendesk');
  await expect(main.getByRole('radio', { name: /In the shape of Zendesk/ })).toBeChecked({ timeout: 30_000 });
  await expect(main.getByText('resolve_tool_schema', { exact: true })).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page).toHaveURL('/companies/tarnwell');
  await expect(main.getByRole('heading', { name: 'Tarnwell Group', level: 1 })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'The 11 systems' })).toBeVisible();
  await main.getByRole('link', { name: 'people', exact: true }).click();
  await expect(page).toHaveURL('/companies/tarnwell/connect?system=people&door=workday');
  await expect(main.getByRole('radio', { name: /In the shape of Workday/ })).toBeChecked({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Sicaya' }).click();
  await expect(page).toHaveURL('/companies');
  await page.locator('#shaped-like').selectOption('zendesk');
  await expect(page).toHaveURL('/companies?product=zendesk');
  await expect(main.getByRole('heading', { name: 'Companies with a system shaped like Zendesk' })).toBeVisible();
  await expect(rows.first()).toContainText('Tarnwell Group');
  await main.getByRole('link', { name: 'Tarnwell Group', exact: true }).click();
  await expect(page).toHaveURL('/companies/tarnwell');
  await nav(page).getByRole('link', { name: 'Runs' }).click();
  await expect(page).toHaveURL('/runs');
  await expect(main.locator('table tbody tr').first()).toContainText('Broker Query, a template');

  // I. Account menu, Log out: back on sign in. Back and a typed address show no page until signing in again.
  await page.getByRole('button', { name: 'Demo user' }).click();
  await expect(page.getByRole('group', { name: 'Account' })).toContainText('This is a demo. The runs and results shown are examples.');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(nav(page)).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.goto('/companies/thornmere');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcompanies%2Fthornmere$/);
  await expect(page.getByText('Thornmere Mutual Insurance')).toHaveCount(0);
  await expect(nav(page)).toHaveCount(0);
});
