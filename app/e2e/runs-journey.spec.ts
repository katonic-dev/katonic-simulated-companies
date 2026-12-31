// Builder B2: the whole runs area end to end, through the pages only (journey C, D, F): from the Cases page start
// a run of your own agent and of the Broker Query template, watch each play to the end, open proofs of a failed and
// a passed case, run again (rule 5: the first own run repeats the naive agent, a later one the ported agent),
// compare (rule 4), and find the runs in the runs lists.
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 300_000 });

async function startFromCases(page: Page, agent: 'own' | 'template') {
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await expect(page.locator('select#agent')).toBeVisible({ timeout: 30_000 });
  await page.locator('select#agent').selectOption(agent);
  await page.getByLabel('Choose all cases').check();
  await page.getByRole('button', { name: 'Run 11 cases' }).click();
  await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/, { timeout: 30_000 });
  // It plays: running first, then every case done.
  await expect(page.locator('main h1')).toHaveText('Running 11 cases', { timeout: 30_000 });
  await expect(page.locator('main h1')).toHaveText('Ran 11 cases', { timeout: 60_000 });
  await expect(page.getByText('11 of 11 done').first()).toBeVisible();
  return page.url().split('/').pop()!;
}

test.beforeEach(async ({ page, request }) => {
  await resetData(request);
  await signInDemo(page);
});

test('your own agent: run, proofs, run again, compare', async ({ page }) => {
  const first = await startFromCases(page, 'own');
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('naive_agent.py');

  // The failed proof of BQ-7606 (the naive agent's result, screen 5).
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page).toHaveURL(`/runs/${first}/cases/bq-7606`);
  await expect(page.locator('.verdict')).toHaveText('Fail');
  await expect(page.getByText('2 of 7 checks')).toBeVisible();
  await expect(page.getByText('Expected and not found:')).toBeVisible();

  // Its breadcrumb goes back to the run; another case's proof from the naive agent's real results (ruling 6).
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: /^Run of / }).click();
  await expect(page).toHaveURL(`/runs/${first}`);
  await page.getByRole('link', { name: 'Proof of case BQ-7601' }).click();
  await expect(page.locator('main .page-label')).toHaveText('Proof · Case BQ-7601');
  await expect(page.getByRole('heading', { name: 'What the agent did' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Checks' })).toBeVisible();
  await page.goBack();

  // Run again from the failed proof: a later run of your own agent repeats the ported agent (rule 5): Pass.
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(page).toHaveURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/, { timeout: 30_000 });
  const second = page.url().split('/').pop()!;
  expect(second).not.toBe(first);
  await expect(page.locator('main h1')).toHaveText('Ran 1 case', { timeout: 30_000 });
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('ported_agent.py');
  await page.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
  await expect(page.locator('.verdict')).toHaveText('Pass');
  await expect(page.getByText('7 of 7 checks')).toBeVisible();

  // Compare from it: the most recent other finished run of the case is the first own run (rule 4).
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`/compare?a=${second}&b=${first}&case=bq-7606`);
  await expect(page.getByRole('region', { name: 'Run A' }).getByRole('heading')).toHaveText('ported_agent.py');
  await expect(page.getByRole('region', { name: 'Run B' }).getByRole('heading')).toHaveText('naive_agent.py');
  await expect(page.getByText('Both built with LangGraph.', { exact: false })).toBeVisible();
  await expect(page.getByText(/^What differs: /)).toBeVisible();

  // Share proof from the passed proof.
  await page.getByRole('region', { name: 'Run A' }).getByRole('link', { name: 'Open proof' }).click();
  await page.getByRole('button', { name: 'Share proof' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();

  // Both runs are in the runs lists, newest first.
  await page.locator('.topnav').getByRole('link', { name: 'Runs' }).click();
  await expect(page).toHaveURL('/runs');
  const rows = page.locator('table tbody tr');
  await expect(rows.first()).toContainText('ported_agent.py');
  await expect(rows.nth(1)).toContainText('naive_agent.py');
  await page.goto('/companies/thornmere/runs');
  await expect(page.locator('table tbody tr')).toHaveCount(5, { timeout: 30_000 });
});

test('the Broker Query template: run, proof, compare from the run page, Cases shows the results', async ({ page }) => {
  const id = await startFromCases(page, 'template');
  await expect(page.locator('section[aria-label="Run details"]')).toContainText('Broker Query, a template');
  await expect(page.locator('table tbody tr')).toHaveCount(11);

  // Compare from the run page: a = this run, b = the most recent other finished run of the case with a proof.
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/compare\\?a=${id}&b=${SEEDED_RUNS.ported}&case=bq-7606$`));
  await expect(page.getByRole('region', { name: 'Run A' }).getByRole('heading')).toHaveText('Broker Query, a template');
  await page.getByRole('region', { name: 'Run A' }).getByRole('link', { name: 'Open proof' }).click();

  // The proof of BQ-7606 repeats the drawn result of screen 4.
  await expect(page).toHaveURL(`/runs/${id}/cases/bq-7606`);
  await expect(page.getByRole('region', { name: 'Run A' })).toHaveCount(0);
  await expect(page.locator('.verdict')).toHaveText('Pass');
  await expect(page.getByText('9 seconds, 4 model calls')).toBeVisible();
  await expect(page.getByText('Nothing else changed. One system out of 18 was called.')).toBeVisible();

  // The Cases page shows the template's latest run, with the proof link to this run.
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Broker Query cases' }).click();
  await expect(page).toHaveURL('/companies/thornmere/cases?template=broker-query');
  await expect(page.locator(`a[href="/runs/${id}/cases/bq-7606"]`)).toBeVisible({ timeout: 30_000 });
});
