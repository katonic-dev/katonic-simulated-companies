// What a hosted copy says differently from a copy on your own computer, seen by a signed-in person:
//   Connect says, before the addresses, that an agent cannot reach a company in the preview, and marks them as examples;
//   the form of a company of your own shows the plain labels of the settings and not their own names (INSURER_...);
//   the day and the time of a run are the visitor's own, whatever the clock of the server.
import { expect, test } from '@playwright/test';
import { atMicrosoft, resetInvited, signIn } from './helpers';
import { PEOPLE } from './settings';

const { asha } = PEOPLE;

test.beforeEach(() => resetInvited());

test('a hosted copy: Connect says first that an agent cannot reach a company here, and the addresses are marked as examples', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await page.goto('/companies/thornmere/connect');
  const main = page.getByRole('main');
  const note = main.getByRole('note').filter({ hasText: 'Your agent cannot reach a company in this preview yet.' });
  await expect(note).toBeVisible();
  await expect(note.getByRole('link', { name: 'github.com/katonic-dev/sicaya' })).toHaveAttribute('href', 'https://github.com/katonic-dev/sicaya');
  const address = main.getByLabel('MCP address (example)').first();
  await expect(address).toBeVisible();
  // The note stands above the first address.
  const [noteBox, addressBox] = [await note.boundingBox(), await address.boundingBox()];
  expect(noteBox!.y).toBeLessThan(addressBox!.y);
  await expect(main.getByText('Addresses shown are for a company running on this laptop.')).toHaveCount(0);
});

test('a hosted copy: the form of a company of your own shows no setting by its own name', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await page.goto('/companies/new');
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'Make the company' })).toBeVisible();
  expect((await main.innerText()).match(/\b[A-Z]{3,}_[A-Z_]{3,}\b/g) ?? []).toEqual([]);
});

test('a hosted copy: the company page does not invite to connect an agent, and Connect is headed as a look at how', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await page.goto('/companies/thornmere');
  const main = page.getByRole('main');
  await expect(main.getByRole('link', { name: 'See how an agent connects' }).first()).toBeVisible();
  await expect(main.getByRole('link', { name: 'Connect your agent' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Connect your agent' })).toHaveCount(0);
  await expect(main.getByText('to test your own agent, run Sicaya on your own computer.')).toBeVisible();
  await page.goto('/companies/thornmere/connect');
  await expect(page.getByRole('heading', { level: 1, name: 'How your own agent connects' })).toBeVisible();
  await expect(main.getByText('your agent cannot reach a company here yet.')).toBeVisible();
});

test('a hosted copy: a run of a template says it is an example, and the runs that came with the app are marked in the list', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await page.goto('/runs');
  const rows = page.getByRole('main').locator('table tbody tr');
  await expect(rows.first()).toBeVisible();
  // Before this person starts a run, every run in the list came with the app.
  const n = await rows.count();
  await expect(rows.filter({ hasText: 'An example that came with the app' })).toHaveCount(n);

  await page.goto('/companies/thornmere/cases?template=broker-query');
  await page.locator('#agent').selectOption('template');
  await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
  await page.getByRole('checkbox', { name: 'Choose case BQ-7601' }).check();
  await page.getByRole('main').getByRole('button', { name: 'Run 1 case' }).click();
  await page.waitForURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/);
  const id = page.url().split('/').pop()!;
  await expect(page.getByRole('main').getByText('An example. No model was called.')).toBeVisible();
  // The case has to end before its proof is there.
  await expect(page.locator('main h1').filter({ hasText: /^Ran 1 case/ })).toBeVisible({ timeout: 60_000 });
  await page.goto(`/runs/${id}/cases/bq-7601`);
  await expect(page.getByRole('main').getByText('An example. No model was called.')).toBeVisible();
  // The run this person started is theirs: the list does not mark it.
  await page.goto('/runs');
  await expect(rows.filter({ has: page.locator(`a[href="/runs/${id}"]`) }).getByText('An example that came with the app')).toHaveCount(0);
});

// A zone no server of these tests is in: 14 hours ahead of UTC, so its clock never reads as the server's does.
test.describe('in the time zone of the visitor', () => {
  test.use({ timezoneId: 'Pacific/Kiritimati' });

  test('a hosted copy: a run is dated and timed by the clock of the visitor', async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, 'microsoft', atMicrosoft(asha));
    await page.goto('/companies/thornmere/cases');
    await page.locator('#case-set').selectOption('broker-query');
    // One case: the copy of these tests lets a run hold only a few.
    await page.getByRole('checkbox', { name: 'Choose all cases' }).uncheck();
    await page.getByRole('checkbox', { name: 'Choose case BQ-7601' }).check();
    await page.getByRole('main').getByRole('button', { name: 'Run 1 case' }).click();
    await page.waitForURL(/\/runs\/run-\d{4}-\d{2}-\d{2}-\d+$/);
    const id = page.url().split('/').pop()!;

    // What the visitor's own clock reads, as the page's browser tells it.
    const mine = await page.evaluate(() => {
      const d = new Date();
      return { minutes: d.getHours() * 60 + d.getMinutes(), day: d.getDate(), year: d.getFullYear() };
    });
    const crumb = page.getByRole('navigation', { name: 'Breadcrumb' }).getByText(/^Run of /);
    await expect(crumb).toHaveText(new RegExp(`^Run of ${mine.day} [A-Z][a-z]{2} ${mine.year}$`));

    await page.goto('/runs');
    const row = page.getByRole('main').locator('table tbody tr').filter({ has: page.locator(`a[href="/runs/${id}"]`) }).first();
    const words = await row.innerText();
    const at = words.match(/Run of (\d{1,2}) [A-Z][a-z]{2} \d{4}, (\d{2}):(\d{2})/);
    expect(at, words).not.toBeNull();
    expect(Number(at![1])).toBe(mine.day);
    const shown = Number(at![2]) * 60 + Number(at![3]);
    const apart = Math.min(Math.abs(shown - mine.minutes), 1440 - Math.abs(shown - mine.minutes));
    expect(apart).toBeLessThanOrEqual(3);
  });
});

test('the Cases page says, before a run, which case sets hold recorded results and where to see a run with results', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  const main = page.getByRole('main');
  const warning = main.getByRole('note').filter({ hasText: 'A run of this case set ends with no result.' });

  // The set that holds recorded results: marked in the list, and no warning.
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await expect(page.locator('#case-set option:checked')).toHaveText('Broker Query (11 cases). Recorded results');
  await expect(page.locator('#case-set option').filter({ hasText: 'Recorded results' })).toHaveCount(1);
  await expect(warning).toHaveCount(0);

  // A set of the same company that holds none: the warning, with the way to the set that does.
  await page.locator('#case-set').selectOption('claims-processing');
  await expect(warning).toBeVisible();
  await expect(warning.getByRole('link', { name: 'Broker Query', exact: true })).toBeVisible();

  // Another company holds none at all: the way leads to the insurer.
  await page.goto('/companies/meridian/cases');
  await expect(warning).toBeVisible();
  await warning.getByRole('link', { name: 'Broker Query on Thornmere Mutual Insurance' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases\?template=broker-query$/);
  await expect(warning).toHaveCount(0);
});

test('the pages a person meets before Cases say which case set holds recorded results', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  const main = page.getByRole('main');
  const way = { name: 'Broker Query on Thornmere Mutual Insurance' };

  // The list of companies and the agent templates: the one case set that holds results, with the way to it.
  for (const path of ['/companies', '/templates']) {
    await page.goto(path);
    const note = main.getByRole('note').filter({ hasText: 'This demo build holds recorded results for one case set' });
    await expect(note).toContainText('A run of any other case set ends with no result.');
    await expect(note.getByRole('link', way)).toHaveAttribute('href', '/companies/thornmere/cases?template=broker-query');
  }

  // A company that holds none, and the one that holds them.
  await page.goto('/companies/meridian');
  await expect(main.getByRole('note').filter({ hasText: 'A run on this company ends with no result.' }).getByRole('link', way)).toBeVisible();
  await page.goto('/companies/thornmere');
  const here = main.getByRole('note').filter({ hasText: 'Recorded results here:' });
  await expect(here.getByRole('link', { name: 'Broker Query', exact: true })).toHaveAttribute('href', '/companies/thornmere/cases?template=broker-query');

  // A template with no recorded result says so; the one that holds them does not.
  await page.goto('/templates/claims-processing');
  await expect(main.getByRole('note').filter({ hasText: 'A run of this template ends with no result.' }).getByRole('link', way)).toBeVisible();
  await page.goto('/templates/broker-query');
  await expect(main.getByRole('heading', { level: 1, name: 'Broker Query' })).toBeVisible();
  await expect(main.getByRole('note').filter({ hasText: 'ends with no result' })).toHaveCount(0);

  // Each case runs once here: a list with one choice is not shown.
  await page.goto('/companies/thornmere/cases?template=broker-query');
  await expect(main.getByRole('button', { name: 'Run 11 cases' })).toBeVisible();
  await expect(main.getByLabel('Runs per case')).toHaveCount(0);
});
