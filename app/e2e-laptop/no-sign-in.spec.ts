// The app as a person starts it on their own computer, with no password chosen (playwright.laptop.config.ts).
import { expect, test } from '@playwright/test';

test('a browser on the same computer lands on Companies with no sign-in', async ({ page }) => {
  test.setTimeout(120_000); // the first page of a dev server that has just started takes its time
  await page.goto('/');
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Simulated companies' })).toBeVisible();
});

test('signing out holds: the page offers the demo account and no password form, and one click signs in again', async ({ page }) => {
  await page.goto('/companies');
  await expect(page).toHaveURL(/\/companies$/);
  await page.request.delete('/api/session');
  await page.goto('/companies');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByLabel('Password')).toHaveCount(0);
  await expect(page.getByText('it asks for no password')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
  // The picture side says what the copy holds, counted from its data, and where to read more.
  const facts = await (await page.request.get('/api/session/ways')).json();
  expect(facts.facts.companies).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Read the docs' })).toHaveAttribute('href', 'https://sicaya.ai/docs/');
  await page.getByRole('button', { name: 'Continue on this computer' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  // Signed in again by choice: a new page load no longer needs the button.
  await page.goto('/');
  await expect(page).toHaveURL(/\/companies$/);
});

test('no password ships with the app: the form route signs nobody in', async ({ playwright, baseURL }) => {
  const fresh = await playwright.request.newContext({ baseURL });
  try {
    for (const password of ['', 'demo', 'password', 'undefined']) {
      const r = await fresh.post('/api/session', { data: { email: 'local.user@example.com', password } });
      expect(r.status(), JSON.stringify(password)).toBe(401);
    }
  } finally {
    await fresh.dispose();
  }
});

test('from another computer there is no way in: no session by itself, and the demo account is closed', async ({ playwright, baseURL }) => {
  // A request that names another address, and one passed on by a proxy, are not from this computer. (The address is
  // a number: the dev server itself turns away a name it does not know, before the app is asked.)
  for (const headers of [{ host: '192.168.1.20:8863' }, { 'x-forwarded-for': '203.0.113.7' }]) {
    const other = await playwright.request.newContext({ baseURL, extraHTTPHeaders: headers });
    try {
      expect((await (await other.get('/api/session')).json()).user, JSON.stringify(headers)).toBeNull();
      expect((await other.post('/api/session/demo')).status(), JSON.stringify(headers)).toBe(403);
      const ways = await (await other.get('/api/session/ways')).json();
      expect(ways).toMatchObject({ hosted: false, form: false, demo: false });
      expect((await other.get('/api/companies')).status()).toBe(401);
    } finally {
      await other.dispose();
    }
  }
});
