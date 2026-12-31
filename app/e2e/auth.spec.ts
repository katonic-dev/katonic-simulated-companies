// Journey steps A (sign in) and I (log out) of the brief.
import { expect, test, type Page, type Request } from '@playwright/test';
import { demoUser, resetData, signInDemo } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('A. signed out, / shows the sign-in page; a wrong password shows an error; the demo account lands on Companies', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Sicaya' })).toBeVisible();
  await expect(page.getByText('This is a demo. The runs and results shown are examples.')).toBeVisible();

  const user = demoUser();
  // A wrong password is an expected answer: the page says so, and the browser logs no failed request.
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The email or the password is not right.');
  await expect(page).toHaveURL(/\/sign-in/);
  expect(errors).toEqual([]);

  await page.getByRole('button', { name: 'Use the demo account' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Companies' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: user.name })).toBeVisible();
});

test('A. the right email and password sign in', async ({ page }) => {
  const user = demoUser();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/companies$/);
});

test('the guard sends a signed-out visitor to sign in and back to where they were going', async ({ page }) => {
  await page.goto('/companies/thornmere/cases');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcompanies%2Fthornmere%2Fcases$/);
  await page.getByRole('button', { name: 'Use the demo account' }).click();
  await expect(page).toHaveURL(/\/companies\/thornmere\/cases$/);
  await expect(page.getByRole('navigation', { name: 'Company' }).getByRole('link', { name: 'Cases' })).toHaveAttribute('aria-current', 'page');
});

test('the API answers 401 without a session; GET /api/session answers { user: null }', async ({ playwright, baseURL }) => {
  const fresh = await playwright.request.newContext({ baseURL });
  expect((await fresh.get('/api/companies')).status()).toBe(401);
  const session = await fresh.get('/api/session');
  expect(session.status()).toBe(200);
  expect(await session.json()).toEqual({ user: null });
  await fresh.dispose();
});

test('a signed-out page load asks for the session once and logs no error', async ({ page }) => {
  const errors: string[] = [];
  const calls: number[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    if (new URL(r.url()).pathname === '/api/session' && r.request().method() === 'GET') calls.push(r.status());
  });
  await page.goto('/companies/thornmere');
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await expect(page.getByRole('button', { name: 'Use the demo account' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(calls).toEqual([200]);
  expect(errors).toEqual([]);
});

/**
 * Holds the next GET /api/session of the page. The question goes to the server at once, so the answer is about the
 * session as it is at that moment; the page gets it only when `letThrough` is called. These tests pin the rule of
 * src/auth/AuthProvider.tsx: an answer that was asked before a sign in or a log out is dropped.
 */
async function holdNextSessionCheck(page: Page) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let answered: () => void = () => undefined;
  const asked = new Promise<void>((resolve) => (answered = resolve));
  let heldRequest: Request | null = null;
  await page.route(/\/api\/session$/, async (route) => {
    if (route.request().method() !== 'GET' || heldRequest) return route.continue();
    heldRequest = route.request();
    const response = await route.fetch();
    answered();
    await gate;
    await route.fulfill({ response });
  });
  return {
    /** Resolves when the server has answered the held question. Await it before the session is changed. */
    asked,
    /** Gives the page the held answer and waits until the page has taken it in. */
    async letThrough() {
      const taken = page.waitForEvent('requestfinished', (r) => r === heldRequest);
      release();
      await taken;
      // The wait runs inside the page, so a slow page waits longer too.
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
    },
  };
}

test('a session check that answers late does not undo a sign in made after it was asked', async ({ page }) => {
  // The first session check of the page load is held back until the visitor has signed in. It was asked while
  // nobody was signed in, so its answer says so. The page must drop it.
  const check = await holdNextSessionCheck(page);
  await page.goto('/sign-in');
  await check.asked;
  await page.getByRole('button', { name: 'Use the demo account' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toBeVisible();

  await check.letThrough();
  // Nothing may change: still signed in, still on Companies.
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use the demo account' })).toHaveCount(0);
  // And the next page opens: the sign-in page does not come back.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates(\?|$)/);
  await expect(page.locator('.account-button')).toBeVisible();
});

test('a check made when the window gets the focus, answered late, does not undo a sign in with email and password', async ({ page }) => {
  const user = demoUser();
  // The first check of the page load answers as usual, so the one held is the check the focus starts.
  const first = page.waitForResponse((r) => r.request().method() === 'GET' && new URL(r.url()).pathname === '/api/session');
  await page.goto('/sign-in');
  // Wait until the page has taken the first answer in: a focus before that would share it and ask nothing new.
  await (await first).finished();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  const check = await holdNextSessionCheck(page);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await check.asked;

  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toBeVisible();

  await check.letThrough();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use the demo account' })).toHaveCount(0);
});

test('a session check that answers late does not sign the page back in after Log out', async ({ page }) => {
  await signInDemo(page);
  await expect(page.locator('.account-button')).toBeVisible();
  // Asked while signed in, so the held answer says "signed in".
  const check = await holdNextSessionCheck(page);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await check.asked;

  await page.locator('.account-button').click();
  await page.getByRole('group', { name: 'Account' }).getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('button', { name: 'Use the demo account' })).toBeVisible();

  // A late "signed in" would send the page into the app and back out again. Every move from here on is recorded.
  const moves: string[] = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) moves.push(new URL(frame.url()).pathname);
  });
  await check.letThrough();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('button', { name: 'Use the demo account' })).toBeVisible();
  await expect(page.locator('.account-button')).toHaveCount(0);
  expect(moves).toEqual([]);
  expect((await page.request.get('/api/companies')).status()).toBe(401);
});

test('an unknown address shows Not found', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { level: 1, name: 'There is no page here' })).toBeVisible();
});

test('I. Log out from the account menu; Back and a typed address show nothing until signed in again', async ({ page }) => {
  await signInDemo(page);
  // Move inside the app so Back stays in the same document.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);

  await page.getByRole('button', { name: 'Demo user' }).click();
  const menu = page.getByRole('group', { name: 'Account' });
  await expect(menu.getByText('This is a demo. The runs and results shown are examples.')).toBeVisible();
  await menu.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Sicaya' })).toBeVisible();

  await page.goto('/companies/thornmere');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcompanies%2Fthornmere$/);
  await expect(page.getByText('Thornmere Mutual Insurance')).toHaveCount(0);

  expect((await page.request.get('/api/companies')).status()).toBe(401);
});

test('I. Back after log out shows nothing, also across full page loads', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/companies/thornmere');
  await expect(page.getByRole('heading', { level: 1, name: 'Thornmere Mutual Insurance' })).toBeVisible();
  await page.goto('/templates');
  await page.getByRole('button', { name: 'Demo user' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText('Thornmere Mutual Insurance')).toHaveCount(0);
});
