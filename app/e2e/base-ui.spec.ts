// The repaired base, front end: titles, the company frame, the account menu, sign in, two tabs, boundaries.
import { expect, test, type Page } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { screenToJsx, SCREEN_ROUTES } from '../tools/screen-to-jsx';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('every page has its own title', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page).toHaveTitle('Sign in · Sicaya');
  await page.getByRole('button', { name: 'Continue on this computer' }).click();
  await page.goto('/companies/thornmere/connect');
  await expect(page).toHaveTitle('Connect · Thornmere Mutual Insurance · Sicaya');
  await page.goto('/no-such-page');
  await expect(page).toHaveTitle('Not found · Sicaya');
});

test('a company that is not started shows "Not started" in its status row, and its industry above the name', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/companies/meridian');
  await expect(page.locator('.status-row')).toContainText('Not started');
  await expect(page.locator('.page-label').first()).toHaveText('Company · Banking');
});

test('a broken company record shows a note under the shell, not a blank app', async ({ page }) => {
  await signInDemo(page);
  await page.route('**/api/companies/thornmere', (route) => route.fulfill({ json: { company: null } }));
  await page.goto('/companies/thornmere');
  await expect(page.getByText('This page could not be shown.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('account menu: Log out shows a navy focus ring, Escape gives focus back, Tab out closes it', async ({ page }) => {
  await signInDemo(page);
  const button = page.getByRole('button', { name: 'Local user' });
  await expect(button).toHaveAttribute('aria-haspopup', 'true');
  await expect(button).not.toHaveAttribute('aria-controls');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-controls', 'account-panel');
  await page.keyboard.press('Tab');
  const logOut = page.getByRole('button', { name: 'Log out' });
  await expect(logOut).toBeFocused();
  expect(await logOut.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(11, 30, 59)');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Account' })).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('group', { name: 'Account' })).toHaveCount(0);
});

test('sign in: ?next= that points at another site goes to Companies', async ({ page }) => {
  await page.goto('/sign-in?next=%2F%5Cevil.test%2Fx');
  await page.getByRole('button', { name: 'Continue on this computer' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('sign in: one person, so no email is asked; Password has focus; an error marks it and keeps the focus there', async ({ page }) => {
  await page.goto('/sign-in');
  const password = page.getByLabel('Password');
  await expect(page.getByLabel('Email')).toHaveCount(0);
  await expect(password).toBeFocused();
  // The field is described by the line that says which password is meant.
  await expect(page.locator('#signin-hint')).toHaveText('The password chosen when this copy was started.');
  await expect(password).toHaveAttribute('aria-describedby', 'signin-hint');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter the password.');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toBeFocused();
  await password.fill('wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The password is not right.');
  await expect(password).toBeFocused();
  await expect(password).toHaveAttribute('aria-describedby', 'signin-error signin-hint');
  // On the computer the copy runs on, the other way in says why it needs no password.
  await expect(page.getByText('You are on the computer this copy runs on, so no password is needed.')).toBeVisible();
});

test('log out in one tab signs out the other tab', async ({ page, context }) => {
  await signInDemo(page);
  const other = await context.newPage();
  await other.goto('/companies/thornmere');
  await expect(other.getByRole('heading', { level: 1, name: 'Thornmere Mutual Insurance' })).toBeVisible();
  await page.bringToFront();
  await page.getByRole('button', { name: 'Local user' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(other).toHaveURL(/\/sign-in$/);
  await expect(other.getByText('Thornmere Mutual Insurance')).toHaveCount(0);
});

test('after a link, focus moves to the new page h1', async ({ page }) => {
  await signInDemo(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Agent templates' }).click();
  await expect(page.locator('main h1')).toBeFocused();
});

test('screen-to-jsx: no duplicate style keys, numbers for numeric ARIA, heading text that looks like a selector', () => {
  for (const screen of Object.keys(SCREEN_ROUTES)) {
    const jsx = screenToJsx(screen);
    for (const m of jsx.matchAll(/style=\{\{ (.*?) \}\}/g)) {
      const keys = m[1].split(/, (?=[A-Za-z'-]+: )/).map((p) => p.slice(0, p.indexOf(':')));
      expect(new Set(keys).size, `${screen}: ${m[1]}`).toBe(keys.length);
    }
    expect(jsx, screen).not.toMatch(/aria-value(min|max|now)="/);
  }
  expect(screenToJsx('Run')).toContain('aria-valuemax={11}');
  expect(screenToJsx('Compare', 'naive_agent.py')).toContain('naive_agent.py');
});

// True on the Vite dev server only: it marks every style it serves. The built app has one style file and no page chunk by source path.
const onDevServer = (page: Page) => page.evaluate(() => document.querySelector('[data-vite-dev-id]') !== null);

test('a page whose chunk keeps failing shows the note once, asks a bounded number of times, and loads on the next visit', async ({ page }) => {
  await signInDemo(page);
  test.skip(!(await onDevServer(page)), 'Dev server only: the test blocks a page file by its source path, which the built app does not serve.');
  let asked = 0;
  const chunk = '**/src/pages/templates/TemplatesPage.tsx*';
  await page.route(chunk, (route) => {
    asked++;
    return route.abort();
  });
  const main = page.getByRole('navigation', { name: 'Main' });
  await main.getByRole('link', { name: 'Agent templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);
  await expect(page.getByText('This page could not be shown.')).toBeVisible();
  await page.waitForTimeout(2000);
  const settled = asked;
  expect(settled).toBeLessThanOrEqual(4);
  await page.waitForTimeout(2000);
  expect(asked).toBe(settled);
  // A direct visit fails the same way, without a loop.
  asked = 0;
  await page.goto('/templates');
  await expect(page.getByText('This page could not be shown.')).toBeVisible();
  await page.waitForTimeout(2000);
  expect(asked).toBeLessThanOrEqual(4);
  // Once the chunk loads again, the next visit shows the page.
  await page.unroute(chunk);
  await main.getByRole('link', { name: 'Companies' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await main.getByRole('link', { name: 'Agent templates' }).click();
  await expect(page.locator('main h1')).toHaveText('Agent templates');
  await expect(page.getByText('This page could not be shown.')).toHaveCount(0);
});

test('a company that is not started shows no status chip in the compact header (screen 14), but keeps the status row on Overview', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/companies/tarnwell/connect?system=support&door=zendesk');
  const row = page.locator('.company-compact-row');
  await expect(row).toContainText('Tarnwell Group');
  await expect(row).toContainText('Simulated');
  await expect(row).not.toContainText('Not started');
  await page.goto('/companies/thornmere/connect');
  await expect(page.locator('.company-compact-row')).toContainText('Running');
  await page.goto('/companies/tarnwell');
  await expect(page.locator('.status-row')).toContainText('Not started');
});

test('the area styles load after app.css, so an area rule of the same specificity wins', async ({ page }) => {
  await signInDemo(page);
  test.skip(!(await onDevServer(page)), 'Dev server only: the built app joins every style file into one, so there is no order to read.');
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('style, link[rel=stylesheet]')].map((s) => s.getAttribute('data-vite-dev-id') ?? (s as HTMLLinkElement).href ?? ''),
  );
  const app = order.findIndex((s) => /src[\\/]styles[\\/]app\.css/.test(s));
  const areas = order.map((s, i) => (/src[\\/]styles[\\/]areas[\\/]/.test(s) ? i : -1)).filter((i) => i >= 0);
  expect(app).toBeGreaterThanOrEqual(0);
  expect(areas.length).toBeGreaterThan(0);
  expect(Math.min(...areas)).toBeGreaterThan(app);
});

test('the account menu panel has the hairline border and the soft shadow of the look layer (look.css)', async ({ page }) => {
  await signInDemo(page);
  await page.getByRole('button', { name: /Local user/ }).click();
  const panel = page.locator('.account-panel');
  await expect(panel).toBeVisible();
  const [border, shadow] = await panel.evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).boxShadow]);
  // look.css: border-color var(--hair), box-shadow var(--shadow-lg). The first look had the light line and no shadow.
  expect(border).toBe('rgba(11, 30, 59, 0.08)');
  expect(shadow).not.toBe('none');
});

test('a note inside a proof card is full width, as screens 4 and 5 draw it', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/runs/run-2026-12-22-bq-template/cases/bq-7606');
  const note = page.locator('.card-intro', { hasText: "Read from the company's record" });
  await expect(note).toBeVisible();
  expect(await note.evaluate((e) => getComputedStyle(e).maxWidth)).toBe('none');
});

test('at 390 px no page with a side column scrolls sideways', async ({ page }) => {
  await signInDemo(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const r of ['/templates/broker-query', '/runs/run-2026-12-22-bq-template', '/runs/run-2026-12-22-bq-template/cases/bq-7606', '/companies/thornmere/connect', '/companies/tarnwell/connect?system=support&door=zendesk', '/companies/thornmere/cases?template=broker-query', '/companies/new']) {
    await page.goto(r);
    await expect(page.locator('.col-side').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), r).toBeLessThanOrEqual(390);
  }
});

test('the menu link is named exactly "Agent templates", and the three links share one row in the top bar of one row and of two', async ({ page }) => {
  await signInDemo(page);
  const main = page.getByRole('navigation', { name: 'Main' });
  await expect(main.getByRole('link', { name: 'Agent templates', exact: true })).toHaveAttribute('href', '/templates');
  await expect(main.getByRole('link', { name: 'Templates', exact: true })).toHaveCount(0);
  await expect(main.getByRole('link')).toHaveText(['Companies', 'Agent templates', 'Runs']);
  // Up to 719 px the bar is two rows on purpose (look.css); from 720 px it is one. It never wraps by itself.
  for (const [width, height, rows] of [[320, 700, 2], [372, 700, 2], [373, 700, 2], [719, 800, 2], [720, 800, 1]]) {
    await page.setViewportSize({ width, height });
    const at = await page.evaluate(() => {
      const top = (e: Element) => e.getBoundingClientRect().top;
      const links = [...document.querySelectorAll('.topnav a')];
      const mid = (s: string) => { const r = document.querySelector(s)!.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
      return {
        tops: links.map(top),
        // A point 43 px below the top of each link is still that link in the two-row bar: a target 44 px high.
        targets: links.map((a) => { const r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint((r.left + r.right) / 2, r.top + 43)); }),
        account: Math.round(mid('.account') - mid('.brand')),
        below: mid('.topnav') > mid('.brand') + 20,
        page: document.documentElement.scrollWidth,
      };
    });
    expect(at.tops, `${width} px`).toHaveLength(3);
    expect(new Set(at.tops).size, `one row of links at ${width} px`).toBe(1);
    expect(Math.abs(at.account), `the account button beside the logo at ${width} px`).toBeLessThanOrEqual(1);
    expect(at.below, `${rows} rows at ${width} px`).toBe(rows === 2);
    if (rows === 2) expect(at.targets, `44 px targets at ${width} px`).toEqual([true, true, true]);
    expect(at.page, `${width} px`).toBeLessThanOrEqual(width);
  }
});

test('a long unbroken company name wraps in the h1 and no page scrolls sideways', async ({ page }) => {
  await signInDemo(page);
  const made = await page.request.post('/api/companies', { data: { name: 'Q'.repeat(120), startsFrom: 'thornmere' } });
  expect(made.status()).toBe(201);
  const { id } = await made.json();
  for (const r of [`/companies/${id}`, `/companies/${id}/inside`, `/companies/${id}/connect`, `/companies/${id}/cases`, `/companies/${id}/runs`, '/companies']) {
    await page.goto(r);
    await expect(page.locator('main h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), r).toBeLessThanOrEqual(1440);
  }
});

test('a new query on the same path (a filter) keeps the scroll position; a link to a new path goes to the top', async ({ page }) => {
  await signInDemo(page);
  await page.setViewportSize({ width: 1440, height: 400 });
  await page.goto('/templates');
  await page.getByRole('link', { name: 'Companies', exact: true }).first().click();
  await expect(page.locator('main h1')).toBeFocused();
  await page.evaluate(() => window.scrollTo(0, 120));
  await page.selectOption('#industry', { index: 1 });
  await expect(page).toHaveURL(/industry=/);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('the account menu opened while a page loads stays open when the page comes in', async ({ page }) => {
  await signInDemo(page);
  await page.route(/TemplatesPage\.tsx/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Agent templates' }).click();
  await page.getByRole('button', { name: 'Local user' }).click();
  await expect(page.locator('main h1')).toHaveText('Agent templates');
  await page.waitForTimeout(300);
  await expect(page.getByRole('button', { name: 'Local user' })).toBeFocused();
  await expect(page.getByRole('group', { name: 'Account' }).getByRole('button', { name: 'Log out' })).toBeVisible();
});

test('a typed address for something that does not exist asks the API once and logs no error', async ({ page }) => {
  await signInDemo(page);
  for (const [address, api] of [
    ['/companies/nope', '/api/companies/nope'],
    ['/runs/nope', '/api/runs/nope'],
    ['/runs/run-2026-12-22-bq-naive/cases/nope', '/api/runs/run-2026-12-22-bq-naive/cases/nope'],
    ['/templates/nope', '/api/templates/nope'],
  ]) {
    const errors: string[] = [];
    const asked: number[] = [];
    const onConsole = (m: { type(): string; text(): string }) => void (m.type() === 'error' && errors.push(m.text()));
    const onResponse = (r: { url(): string; status(): number }) => void (new URL(r.url()).pathname === api && asked.push(r.status()));
    page.on('console', onConsole);
    page.on('response', onResponse);
    await page.goto(address);
    await expect(page.locator('main h1')).toHaveText('There is no page here');
    await page.waitForTimeout(500);
    page.off('console', onConsole);
    page.off('response', onResponse);
    expect(asked, address).toEqual([200]);
    expect(errors, address).toEqual([]);
  }
});

test('the quoted question of a proof is padded 14px 16px, as screens 4 and 5 draw it', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/runs/run-2026-12-22-bq-template/cases/bq-7606');
  await expect(page.locator('main blockquote')).toHaveCSS('padding', '14px 16px');
});
