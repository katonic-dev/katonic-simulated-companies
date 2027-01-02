// The hosted copy (SICAYA_HOSTED=1): invited people sign in with Microsoft, Google or GitHub, and nobody else gets in.
// The three services are played by a stand-in on this computer (stand-in.ts), which signs in whoever a test names.
// The first tests go through the pages, in the browser; the later ones ask the app directly, one answer at a time.
// They run on both kinds of copy: GitHub for invited people (the usual run) and GitHub open to anyone
// (HOSTED_E2E_GITHUB_OPEN=1). Where the two differ a test says so; what a person who is not invited can do on the
// open copy is in open.spec.ts. Microsoft and Google are for invited people on both.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { atGitHub, atGoogle, atMicrosoft, hops, LIST_COUNTS_AFTER_MS, noteOf, resetInvited, signIn, signInApi, standIn, whoAmI, writeInvited } from './helpers';
import { baseURL, clients, githubOpen, INVITED, PEOPLE, standInBase } from './settings';
import { MICROSOFT_PERSONAL } from './stand-in';
import { userIdOf } from '../server/session';

const { asha, ben, cara, dev, eve, mallory } = PEOPLE;

test.beforeEach(async () => {
  await standIn.clear();
});

const json = async (ctx: APIRequestContext, url: string) => {
  const r = await ctx.get(url);
  expect(r.status(), url).toBe(200);
  return r.json();
};
const statusOf = async (ctx: APIRequestContext, id: string) => (await json(ctx, `/api/companies/${id}`)).company.status;
/** Where a signed-out person lands who asked for Companies: the sign-in page, which keeps where they were going. */
const SIGN_IN_FOR_COMPANIES = /\/sign-in\?next=%2Fcompanies$/;

// ---------------------------------------------------------------------------------------------- through the pages

test('the sign-in page of a hosted copy: the three services, by invitation, no form and no demo account', async ({ page }) => {
  // Signed out, the app's own address shows the sign-in page, which keeps where the person was going.
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in\?next=%2F$/);
  await expect(page.getByRole('link', { name: 'Sign in with Microsoft' })).toHaveAttribute('href', '/api/session/start/microsoft?next=%2F');
  // The page by its own address.
  await page.goto('/sign-in');
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Sicaya' })).toBeVisible();
  await expect(
    page.getByText(
      githubOpen
        ? 'Anyone with a GitHub account can sign in to this preview. Microsoft and Google are for invited people: use the account your invitation was sent to.'
        : 'This preview is by invitation. Sign in with the account your invitation was sent to.',
    ),
  ).toBeVisible();
  // Never both sentences: a copy is one or the other.
  await expect(page.getByText(githubOpen ? 'This preview is by invitation.' : 'Anyone with a GitHub account can sign in')).toHaveCount(0);
  const microsoft = page.getByRole('link', { name: 'Sign in with Microsoft' });
  const google = page.getByRole('link', { name: 'Sign in with Google' });
  await expect(microsoft).toBeVisible();
  await expect(google).toBeVisible();
  await expect(microsoft).toHaveAttribute('href', '/api/session/start/microsoft');
  await expect(google).toHaveAttribute('href', '/api/session/start/google');
  const github = page.getByRole('link', { name: 'Sign in with GitHub' });
  await expect(github).toBeVisible();
  await expect(github).toHaveAttribute('href', '/api/session/start/github');
  await expect(page.getByText('With Microsoft, use your work or school account.')).toBeVisible();
  await expect(page.getByText(githubOpen ? 'With GitHub, your account needs a verified email address. If you were invited, that has to be the address of your invitation, or you start with new data.' : 'With GitHub, the address of your invitation has to be a verified email address of your account.')).toBeVisible();
  // Google's own "G", from Google's file (80 by 80 px, shown at 20), is loaded and stands before the words.
  const mark = google.locator('img');
  await expect(mark).toHaveAttribute('src', '/google-g.png');
  await expect(mark).toHaveJSProperty('complete', true);
  await expect(mark).toHaveJSProperty('naturalWidth', 80);
  await expect(mark).toHaveJSProperty('naturalHeight', 80);
  const [markBox, wordsBox] = [await mark.boundingBox(), await google.locator('span').boundingBox()];
  expect([markBox!.width, markBox!.height]).toEqual([20, 20]);
  // Google's rule for its button: 10 px between the mark and the words, on white, with its own border.
  expect(Math.round(wordsBox!.x - (markBox!.x + markBox!.width))).toBe(10);
  expect(await google.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).borderTopColor, getComputedStyle(el).color])).toEqual(['rgb(255, 255, 255)', 'rgb(116, 119, 117)', 'rgb(31, 31, 31)']);
  await google.hover();
  expect(await google.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).borderTopColor])).toEqual(['rgb(255, 255, 255)', 'rgb(116, 119, 117)']);
  await expect(page.getByText('This is a preview. The runs and results shown are examples.')).toBeVisible();
  // Nothing of the laptop install: no form, no demo account, no note.
  await expect(page.getByLabel('Email')).toHaveCount(0);
  await expect(page.getByLabel('Password')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue on this computer' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  // The three buttons are the same size, one under the other, and big enough for a finger.
  // Whole pixels: a browser may lay a box out a hair off (47.99997 px).
  const whole = (box: { x: number; y: number; width: number; height: number } | null) => ({ x: Math.round(box!.x), y: Math.round(box!.y), width: Math.round(box!.width), height: Math.round(box!.height) });
  const [m, g, h] = [whole(await microsoft.boundingBox()), whole(await google.boundingBox()), whole(await github.boundingBox())];
  expect(m.width).toBe(g.width);
  expect(m.height).toBe(g.height);
  expect(h.width).toBe(m.width);
  expect(h.height).toBe(m.height);
  expect(m.height).toBeGreaterThanOrEqual(44);
  // On the narrowest phone the words of each button stay on one line, and nothing is wider than the window.
  const linesOf = (el: Element) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('span')!);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  };
  for (const button of [microsoft, google, github]) expect(await button.evaluate(linesOf)).toBe(1);
  await page.setViewportSize({ width: 320, height: 700 });
  for (const button of [microsoft, google, github]) expect(await button.evaluate(linesOf)).toBe(1);
  for (const button of [microsoft, google, github]) expect(whole(await button.boundingBox()).height).toBe(m.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(g.y).toBeGreaterThan(m.y + m.height);
  expect(h.y).toBeGreaterThan(g.y + g.height);
});

test('Microsoft: an invited person signs in, lands on Companies, and the account menu names them', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toContainText('Asha Rao');
  await page.locator('.account-button').click();
  const menu = page.getByRole('group', { name: 'Account' });
  await expect(menu.getByText('Asha Rao')).toBeVisible();
  await expect(menu.getByText(asha.email)).toBeVisible();
  await expect(menu.getByText('This is a preview. The runs and results shown are examples.')).toBeVisible();
  expect(await whoAmI(page.request)).toEqual({ id: userIdOf(asha.email), name: 'Asha Rao', email: asha.email });

  // What the app asked of the service: the code flow with PKCE, for this sign-in alone, and always the choice of account.
  const { authorize, token } = await standIn.seen();
  expect(authorize).toHaveLength(1);
  expect(authorize[0].query).toMatchObject({
    client_id: clients.microsoft.id,
    redirect_uri: `${baseURL}/api/session/callback/microsoft`,
    response_type: 'code',
    scope: 'openid profile email',
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  expect(authorize[0].query.state.length).toBeGreaterThanOrEqual(32);
  expect(authorize[0].query.nonce.length).toBeGreaterThanOrEqual(32);
  expect(authorize[0].query.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(token).toEqual([{ service: 'microsoft', status: 200 }]);
});

test('Google: a Workspace person and a Gmail person sign in', async ({ page, browser }) => {
  await signIn(page, 'google', atGoogle(cara));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toContainText('Cara Lindt');
  expect(await whoAmI(page.request)).toEqual({ id: userIdOf(cara.email), name: 'Cara Lindt', email: cara.email });

  const other = await browser.newContext();
  try {
    const second = await other.newPage();
    await signIn(second, 'google', atGoogle(dev));
    await expect(second).toHaveURL(/\/companies$/);
    await expect(second.locator('.account-button')).toContainText('Dev Mehta');
    expect((await whoAmI(second.request))?.email).toBe(dev.email);
  } finally {
    await other.close();
  }
});

test('GitHub: an invited person signs in with a verified address of the account, also when it is not the first one', async ({ page, browser }) => {
  await signIn(page, 'github', atGitHub(eve, { login: 'eve-t' }));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toContainText('Eve Tanaka');
  expect(await whoAmI(page.request)).toEqual({ id: userIdOf(eve.email), name: 'Eve Tanaka', email: eve.email });

  // What the app asked of GitHub: the code flow with PKCE, the addresses of the account and nothing else, always the
  // choice of account. The token it was given is deleted at GitHub before the person sees a page.
  const { authorize, token, api, forgotten } = await standIn.seen();
  expect(authorize).toHaveLength(1);
  expect(authorize[0].query).toMatchObject({ client_id: clients.github.id, redirect_uri: `${baseURL}/api/session/callback/github`, scope: 'user:email', code_challenge_method: 'S256', prompt: 'select_account' });
  expect(authorize[0].query.state.length).toBeGreaterThanOrEqual(32);
  expect(authorize[0].query.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(token).toEqual([{ service: 'github', status: 200 }]);
  expect(api.map((a) => `${a.method} ${a.path} ${a.status}`)).toEqual(['GET /user 200', 'GET /user/emails 200', 'DELETE /applications/:id/token 204']);
  expect(forgotten).toHaveLength(1);

  // The invitation went to the second verified address of the account: the person is signed in as that address.
  const other = await browser.newContext();
  try {
    const second = await other.newPage();
    await signIn(
      second,
      'github',
      atGitHub(ben, {
        emails: [
          { email: 'ben@home.example', primary: true, verified: true },
          { email: ben.email, primary: false, verified: true },
        ],
      }),
    );
    await expect(second).toHaveURL(/\/companies$/);
    await expect(second.locator('.account-button')).toContainText('Ben Okafor');
    expect(await whoAmI(second.request)).toEqual({ id: userIdOf(ben.email), name: 'Ben Okafor', email: ben.email });
  } finally {
    await other.close();
  }
});

test('GitHub: an account with no invited address, or with no verified one, is told so and is not signed in', async ({ page }) => {
  const alert = page.getByRole('alert');
  const notInvited = 'No verified email address of that GitHub account is on the invitation list. Sign in with the account your invitation was sent to.';
  const noAddress = `GitHub gave Sicaya no verified email address for that account. Verify ${githubOpen ? 'an email address' : 'the address of your invitation'} at GitHub, let Sicaya read your email addresses when GitHub asks, and try again.`;
  // `invitedOnly`: a case of the copy where GitHub is for invited people. Where GitHub is open to anyone such an
  // account is signed in (open.spec.ts).
  const all: { what: string; plan: Parameters<typeof standIn.plan>[1]; says: string; invitedOnly?: boolean }[] = [
    {
      what: 'two verified addresses, neither invited',
      plan: atGitHub(mallory, {
        emails: [
          { email: mallory.email, primary: true, verified: true },
          { email: 'mallory@home.example', primary: false, verified: true },
        ],
      }),
      says: notInvited,
      invitedOnly: true,
    },
    {
      // Anyone can add any address to a GitHub account. Until its holder opens GitHub's link it counts for nothing.
      what: 'an invited address that the account holds and never verified',
      plan: atGitHub(mallory, {
        emails: [
          { email: mallory.email, primary: true, verified: true },
          { email: asha.email, primary: false, verified: false },
        ],
      }),
      says: notInvited,
      invitedOnly: true,
    },
    {
      what: 'the invited address, not verified',
      plan: atGitHub(eve, { emails: [{ email: eve.email, primary: true, verified: false }] }),
      says: noAddress,
    },
    {
      what: 'the person did not let the app read the addresses',
      plan: atGitHub(eve, { scope: '' }),
      says: noAddress,
    },
    { what: 'the person does not go on at GitHub', plan: { refuse: 'access_denied' }, says: 'The sign-in with GitHub was not finished.' },
    { what: 'GitHub is down', plan: { ...atGitHub(eve), tokenAnswer: { status: 503, body: {} } }, says: 'Sicaya could not reach GitHub just now. Try again in a moment.' },
    { what: 'GitHub does not say whose token it is', plan: atGitHub(eve, { userAnswer: { status: 401, body: {} } }), says: 'Sicaya could not confirm the answer from GitHub. Try again.' },
    { what: 'an answer for another sign-in', plan: { ...atGitHub(eve), state: 'a-state-the-app-never-sent' }, says: 'That sign-in took too long, or was started in another window. Try again.' },
  ];
  const cases = all.filter((c) => !(githubOpen && c.invitedOnly));
  expect(cases).toHaveLength(githubOpen ? 6 : 8);
  for (const c of cases) {
    await signIn(page, 'github', c.plan);
    await expect(page, c.what).toHaveURL(/\/sign-in$/);
    await expect(alert, c.what).toHaveText(c.says);
    expect(await whoAmI(page.request), c.what).toBeNull();
    expect((await page.request.get('/api/companies')).status(), c.what).toBe(401);
  }
  // The log of the stand-in: every token the app was given it had deleted again.
  const { token, forgotten } = await standIn.seen();
  expect(forgotten).toHaveLength(token.filter((t) => t.status === 200 && t.why === undefined).length);
});

test('GitHub: the note of an account that is not invited names no address, and an account with two invited addresses is the primary one', async ({ playwright }) => {
  const ctx = await playwright.request.newContext({ baseURL });
  try {
    // Microsoft vouches for one address and the note names it. A GitHub account has several: none is handed to the page.
    expect((await signInApi(ctx, 'microsoft', atMicrosoft(mallory))).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(ctx)).toEqual({ kind: 'not-invited', via: 'microsoft', address: mallory.email });
    const twoOfHers = [
      { email: mallory.email, primary: true, verified: true },
      { email: 'mallory@home.example', primary: false, verified: true },
    ];
    // (Where GitHub is open to anyone this account is signed in: open.spec.ts.)
    if (!githubOpen) {
      expect((await signInApi(ctx, 'github', atGitHub(mallory, { emails: twoOfHers }))).url()).toBe(`${baseURL}/sign-in`);
      expect(await noteOf(ctx)).toEqual({ kind: 'not-invited', via: 'github' });
      expect(await whoAmI(ctx)).toBeNull();
    }

    // Two invited addresses on one account: the primary one is who signs in, wherever it stands in GitHub's list.
    const both = (primary: string, other: string) => [
      { email: other, primary: false, verified: true },
      { email: primary, primary: true, verified: true },
    ];
    expect((await signInApi(ctx, 'github', atGitHub(ben, { emails: both(ben.email, asha.email) }))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(ctx))?.email).toBe(ben.email);
    expect((await ctx.delete('/api/session')).status()).toBe(204);
    expect(await whoAmI(ctx)).toBeNull();
    expect((await signInApi(ctx, 'github', atGitHub(ben, { emails: both(asha.email, ben.email) }))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(ctx))?.email).toBe(asha.email);
  } finally {
    await ctx.dispose();
  }
});

test('GitHub: an answer is taken once, and only by the browser that started the sign-in', async ({ playwright }) => {
  const mine = await playwright.request.newContext({ baseURL });
  const other = await playwright.request.newContext({ baseURL });
  try {
    await standIn.plan('github', atGitHub(eve));
    // One answer at a time: the app sends the browser to GitHub, GitHub sends it back with a code.
    const trail = await hops(mine, '/api/session/start/github', 2);
    expect(trail[0].location).toContain('/github/login/oauth/authorize?');
    const back = trail[1].location!;
    expect(back).toContain(`${baseURL}/api/session/callback/github?code=`);
    // Carried to another browser, the answer signs nobody in: that browser started no sign-in.
    expect((await other.get(back)).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(other)).toEqual({ kind: 'expired', via: 'github' });
    expect(await whoAmI(other)).toBeNull();
    // Sent to the address of another service, it is not taken either: the sign-in was started for GitHub.
    expect((await mine.get(back.replace('/callback/github', '/callback/google'))).url()).toBe(`${baseURL}/sign-in`);
    expect(await whoAmI(mine)).toBeNull();
    // That one answer ended the sign-in of this browser: sent again to its own address, it is too late.
    expect((await mine.get(back)).url()).toBe(`${baseURL}/sign-in`);
    expect(await whoAmI(mine)).toBeNull();
    // A sign-in from the start works, and its answer sent a second time changes nothing.
    const again = await hops(mine, '/api/session/start/github', 2);
    expect((await mine.get(again[1].location!)).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(mine))?.email).toBe(eve.email);
    expect((await other.get(again[1].location!)).url()).toBe(`${baseURL}/sign-in`);
    expect(await whoAmI(other)).toBeNull();
  } finally {
    await mine.dispose();
    await other.dispose();
  }
});

test('a person is the same through GitHub as through Microsoft: one user, the same data', async ({ playwright }) => {
  const a = await playwright.request.newContext({ baseURL });
  const b = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(b, 'github', atGitHub(asha), '/runs')).url()).toBe(`${baseURL}/runs`);
    expect(await whoAmI(a)).toEqual({ id: userIdOf(asha.email), name: 'Asha Rao', email: asha.email });
    expect(await whoAmI(b)).toEqual({ id: userIdOf(asha.email), name: 'Asha Rao', email: asha.email });
    expect((await a.post('/api/reset')).status()).toBe(204);
    expect(await statusOf(b, 'tarnwell')).toBe('not-started');
    expect((await a.post('/api/companies/tarnwell/start')).status()).toBe(200);
    expect(await statusOf(b, 'tarnwell')).toBe('running');
    expect((await b.post('/api/reset')).status()).toBe(204);
    // The address taken off the list signs the person out, whichever way they came in.
    writeInvited(INVITED.filter((address) => address !== asha.email));
    await new Promise((resolve) => setTimeout(resolve, LIST_COUNTS_AFTER_MS));
    expect(await whoAmI(b)).toBeNull();
    expect((await b.get('/api/companies')).status()).toBe(401);
  } finally {
    resetInvited();
    await new Promise((resolve) => setTimeout(resolve, LIST_COUNTS_AFTER_MS));
    await a.dispose();
    await b.dispose();
  }
});

test('a page asked for while signed out is where the person lands after signing in', async ({ page }) => {
  await standIn.plan('microsoft', atMicrosoft(asha));
  await page.goto('/runs?kind=own');
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const link = page.getByRole('link', { name: 'Sign in with Microsoft' });
  await expect(link).toHaveAttribute('href', `/api/session/start/microsoft?next=${encodeURIComponent('/runs?kind=own')}`);
  await link.click();
  await expect(page).toHaveURL(/\/runs\?kind=own$/);
  await expect(page.locator('.account-button')).toContainText('Asha Rao');
});

test('an address that is not invited is told so by name, is not signed in, and the note shows once', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(mallory));
  await expect(page).toHaveURL(/\/sign-in$/);
  // Microsoft is for invited people on every copy. Where GitHub is open to anyone the note names that way in.
  await expect(page.getByRole('alert')).toHaveText(`${mallory.email} is not on the invitation list. Sign in with the account your invitation was sent to${githubOpen ? ', or with GitHub' : ''}.`);
  await expect(page.getByRole('link', { name: 'Sign in with Microsoft' })).toBeVisible();
  expect(await whoAmI(page.request)).toBeNull();
  expect((await page.request.get('/api/companies')).status()).toBe(401);
  // No part of the app opens.
  await page.goto('/companies');
  await expect(page).toHaveURL(SIGN_IN_FOR_COMPANIES);
  // The note was for that one sign-in.
  await expect(page.getByRole('link', { name: 'Sign in with Microsoft' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a sign-in that does not end well says why, in the words of the app', async ({ page }) => {
  const alert = page.getByRole('alert');
  const cases: { service: 'microsoft' | 'google'; plan: Parameters<typeof standIn.plan>[1]; says: string }[] = [
    {
      service: 'microsoft',
      plan: { refuse: 'access_denied' },
      says: "The sign-in with Microsoft was not finished. If Microsoft asked for an administrator's approval, your organisation has to allow Sicaya first.",
    },
    { service: 'microsoft', plan: atMicrosoft(asha, { tid: MICROSOFT_PERSONAL }), says: 'That is a personal Microsoft account. Sign in with a work or school account.' },
    {
      service: 'microsoft',
      plan: atMicrosoft(asha, { acct: 1 }),
      says: 'That account is a guest in another organisation. Sign in with the work or school account of your own organisation.',
    },
    {
      service: 'microsoft',
      plan: atMicrosoft(asha, { xms_edov: false }),
      says: 'Microsoft did not confirm an email address for this account. Sign in with a work or school account that has a mailbox.',
    },
    {
      service: 'google',
      plan: atGoogle(cara, { hd: undefined, email: 'cara.lindt@outlook.example' }),
      says: 'Google does not host the email address of this account, so it cannot confirm it. Sign in with a Google Workspace or Gmail account, or with Microsoft.',
    },
    { service: 'google', plan: { ...atGoogle(cara), sign: 'other-key' }, says: 'Sicaya could not confirm the answer from Google. Try again.' },
    { service: 'google', plan: { ...atGoogle(cara), tokenAnswer: { status: 503, body: { error: 'temporarily_unavailable' } } }, says: 'Sicaya could not reach Google just now. Try again in a moment.' },
    { service: 'microsoft', plan: { ...atMicrosoft(asha), state: 'a-state-the-app-never-sent' }, says: 'That sign-in took too long, or was started in another window. Try again.' },
  ];
  for (const c of cases) {
    await signIn(page, c.service, c.plan);
    await expect(page, c.says).toHaveURL(/\/sign-in$/);
    await expect(alert, c.says).toHaveText(c.says);
    expect(await whoAmI(page.request), c.says).toBeNull();
  }
});

test('Log out signs this browser out; signing in again works, also as somebody else', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await expect(page.locator('.account-button')).toContainText('Asha Rao');
  await page.locator('.account-button').click();
  await page.getByRole('group', { name: 'Account' }).getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('link', { name: 'Sign in with Microsoft' })).toBeVisible();
  expect(await whoAmI(page.request)).toBeNull();
  await page.goto('/companies');
  await expect(page).toHaveURL(SIGN_IN_FOR_COMPANIES);

  await signIn(page, 'microsoft', atMicrosoft(ben));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toContainText('Ben Okafor');
});

test('an address taken off the invitation list is signed out at its next request', async ({ page }) => {
  try {
    await signIn(page, 'microsoft', atMicrosoft(ben));
    await expect(page.locator('.account-button')).toContainText('Ben Okafor');
    writeInvited(INVITED.filter((a) => a !== ben.email));
    await page.waitForTimeout(LIST_COUNTS_AFTER_MS);
    expect(await whoAmI(page.request)).toBeNull();
    expect((await page.request.get('/api/companies')).status()).toBe(401);
    await page.goto('/companies');
    await expect(page).toHaveURL(SIGN_IN_FOR_COMPANIES);
    // Signing in again does not help: the address is not on the list.
    await signIn(page, 'microsoft', atMicrosoft(ben));
    await expect(page.getByRole('alert')).toContainText(`${ben.email} is not on the invitation list.`);
    // The others are untouched.
    const other = await page.context().browser()!.newContext();
    try {
      const second = await other.newPage();
      await signIn(second, 'microsoft', atMicrosoft(asha));
      await expect(second.locator('.account-button')).toContainText('Asha Rao');
    } finally {
      await other.close();
    }
  } finally {
    resetInvited();
    await page.waitForTimeout(LIST_COUNTS_AFTER_MS);
  }
});

// ------------------------------------------------------------------------------------------- data of one's own

test('two invited people have data of their own; one person has the same data through Microsoft and through Google', async ({ playwright }) => {
  const a = await playwright.request.newContext({ baseURL });
  const b = await playwright.request.newContext({ baseURL });
  const c = await playwright.request.newContext({ baseURL });
  const c2 = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(b, 'microsoft', atMicrosoft(ben))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(a))?.email).toBe(asha.email);
    expect((await whoAmI(b))?.email).toBe(ben.email);
    expect((await a.post('/api/reset')).status()).toBe(204);
    expect((await b.post('/api/reset')).status()).toBe(204);

    expect((await a.post('/api/companies/tarnwell/start')).status()).toBe(200);
    expect(await statusOf(a, 'tarnwell')).toBe('running');
    expect(await statusOf(b, 'tarnwell')).toBe('not-started');

    const made = await a.post('/api/companies', { data: { name: 'Only Asha Insurance', startsFrom: 'thornmere' } });
    expect(made.status()).toBe(201);
    const { id: ownId } = await made.json();
    expect((await a.get(`/api/companies/${ownId}`)).status()).toBe(200);
    expect((await b.get(`/api/companies/${ownId}`)).status()).toBe(404);

    // A reset by one person leaves the other as they were.
    expect((await b.post('/api/reset')).status()).toBe(204);
    expect(await statusOf(a, 'tarnwell')).toBe('running');
    expect((await a.get(`/api/companies/${ownId}`)).status()).toBe(200);

    // Cara signs in with Google, changes something, and finds it when she signs in with Microsoft on the same address.
    await signInApi(c, 'google', atGoogle(cara));
    expect((await c.post('/api/reset')).status()).toBe(204);
    expect((await c.post('/api/companies/larkstone/start')).status()).toBe(200);
    await signInApi(c2, 'microsoft', atMicrosoft(cara));
    expect(await whoAmI(c2)).toEqual({ id: userIdOf(cara.email), name: 'Cara Lindt', email: cara.email });
    expect(await statusOf(c2, 'larkstone')).toBe('running');
    expect(await statusOf(a, 'larkstone')).toBe('not-started');
  } finally {
    for (const ctx of [a, b, c, c2]) {
      await ctx.post('/api/reset');
      await ctx.dispose();
    }
  }
});

// --------------------------------------------------------------------------------------- asked directly, no page

test('the ways of the laptop install are not there, and nothing of the app answers a person who is not signed in', async ({ request }) => {
  expect(await json(request, '/api/session/ways')).toEqual({
    hosted: true,
    // The copy of the tests has owners (settings.ts): the page says what they can see of a person (Activity), and
    // for how long the record of it is kept.
    watched: true,
    recordMonths: 13,
    ways: [
      { id: 'microsoft', label: 'Microsoft' },
      { id: 'google', label: 'Google' },
      // `open` is said only where GitHub is open to anyone, and only of GitHub.
      githubOpen ? { id: 'github', label: 'GitHub', open: true } : { id: 'github', label: 'GitHub' },
    ],
  });
  expect(await json(request, '/api/session/mode')).toEqual({ companies: [], hosted: true });
  expect(await whoAmI(request)).toBeNull();
  expect((await request.post('/api/session/demo')).status()).toBe(404);
  expect((await request.post('/api/session', { data: { email: 'demo@sicaya.ai', password: 'anything' } })).status()).toBe(404);
  expect((await request.post('/api/session/test-visitor', { data: { id: 'visitor-b' } })).status()).toBe(404);
  expect(await whoAmI(request)).toBeNull();
  for (const url of ['/api/companies', '/api/runs', '/api/templates', '/api/companies/thornmere/records']) {
    expect((await request.get(url)).status(), url).toBe(401);
  }
  expect((await request.post('/api/reset')).status()).toBe(401);
  expect((await request.get('/api/session/start/facebook', { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get('/api/session/callback/facebook?code=x&state=y', { maxRedirects: 0 })).status()).toBe(404);
  // An address with a broken percent sign is a wrong request, said in a plain sentence, not a fault of the server.
  for (const url of ['/api/session/start/%FF', '/api/session/callback/%E0%A4%A']) {
    const broken = await request.get(url, { maxRedirects: 0 });
    expect(broken.status(), url).toBe(400);
    expect(await broken.json(), url).toEqual({ error: 'The request is not valid.' });
  }
});

test('a change is taken only from a page of this copy: no other site can reset a signed-in person, or log them out', async ({ request }) => {
  await signInApi(request, 'microsoft', atMicrosoft(asha));
  try {
    expect((await request.post('/api/reset')).status()).toBe(204);
    expect((await request.post('/api/companies/tarnwell/start')).status()).toBe(200);
    // What a browser says of a request that a page elsewhere made, also one at a neighbouring address.
    const elsewhere: Record<string, string>[] = [
      { Origin: 'https://elsewhere.example' },
      { Origin: 'http://localhost:9999' },
      { Origin: 'null' },
      { 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': 'same-site' },
      { Origin: baseURL, 'Sec-Fetch-Site': 'same-site' },
      { Origin: 'https://elsewhere.example', 'Sec-Fetch-Site': 'same-origin' },
    ];
    for (const headers of elsewhere) {
      const res = await request.post('/api/reset', { headers });
      expect(res.status(), JSON.stringify(headers)).toBe(403);
      expect(await res.json()).toEqual({ error: 'This request did not come from a page of Sicaya.' });
    }
    expect((await request.post('/api/companies/larkstone/start', { headers: { Origin: 'https://elsewhere.example' } })).status()).toBe(403);
    expect((await request.delete('/api/session', { headers: { Origin: 'https://elsewhere.example' } })).status()).toBe(403);
    expect(await statusOf(request, 'tarnwell')).toBe('running');
    expect(await statusOf(request, 'larkstone')).toBe('not-started');
    expect((await whoAmI(request))?.email).toBe(asha.email);
    // Reading is not a change: it is answered wherever it is asked from (the cookie decides).
    expect((await request.get('/api/companies', { headers: { Origin: 'https://elsewhere.example' } })).status()).toBe(200);
    // A page of this copy says where it is, and passes.
    expect((await request.post('/api/reset', { headers: { Origin: baseURL, 'Sec-Fetch-Site': 'same-origin' } })).status()).toBe(204);
    expect(await statusOf(request, 'tarnwell')).toBe('not-started');
  } finally {
    await request.post('/api/reset');
  }
});

test('every answer of a hosted copy says: not in a frame, not read as another kind of file, nothing told to other sites', async ({ request }) => {
  for (const url of ['/api/session', '/api/companies', '/api/session/start/facebook']) {
    const headers = (await request.get(url, { maxRedirects: 0 })).headers();
    expect(headers['x-frame-options'], url).toBe('DENY');
    expect(headers['content-security-policy'], url).toBe("frame-ancestors 'none'");
    expect(headers['x-content-type-options'], url).toBe('nosniff');
    expect(headers['referrer-policy'], url).toBe('same-origin');
    // "Always https" is said only at an https address; this one is plain http on this computer.
    expect(headers['strict-transport-security'], url).toBeUndefined();
    expect(headers['x-powered-by'], url).toBeUndefined();
  }
});

test('the cookies of a sign-in: what is set, with which marks, and what is cleared', async ({ request }) => {
  await standIn.plan('microsoft', atMicrosoft(asha));
  const trail = await hops(request, '/api/session/start/microsoft');
  // start -> the service -> back to the app -> Companies
  expect(trail.map((h) => h.status)).toEqual([302, 302, 302, 200]);
  expect(trail[0].location).toContain(`${standInBase}/microsoft/organizations/oauth2/v2.0/authorize?`);
  expect(trail[1].location).toContain(`${baseURL}/api/session/callback/microsoft?code=`);
  expect(trail[2].location).toBe('/companies');

  // The sign-in on its way: one cookie, ten minutes, not readable by scripts, sent on the way back from the service.
  expect(trail[0].setCookie).toHaveLength(1);
  expect(trail[0].setCookie[0]).toMatch(/^sicaya_signin=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}; HttpOnly; Path=\/; SameSite=Lax; Max-Age=600$/);
  // Back at the app: that cookie is cleared and the session is set, for seven days.
  expect(trail[2].setCookie).toHaveLength(2);
  expect(trail[2].setCookie[0]).toBe('sicaya_signin=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  expect(trail[2].setCookie[1]).toMatch(/^sicaya_session=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}; HttpOnly; Path=\/; SameSite=Lax; Max-Age=604800$/);
  // Neither holds anything the browser should not carry: the secrets of the sign-in stay out of every address.
  const first = new URL(trail[0].location!);
  for (const name of ['code_verifier', 'client_secret', 'next']) expect(first.searchParams.has(name), name).toBe(false);
  expect((await whoAmI(request))?.email).toBe(asha.email);

  // Log out clears the session cookie.
  const out = await request.delete('/api/session');
  expect(out.status()).toBe(204);
  expect(out.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value)).toEqual(['sicaya_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0']);
  expect(await whoAmI(request)).toBeNull();
});

test('a session cookie that was changed, or made up, signs nobody in', async ({ request, playwright }) => {
  await signInApi(request, 'microsoft', atMicrosoft(asha));
  const state = await request.storageState();
  const cookie = state.cookies.find((c) => c.name === 'sicaya_session')!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe('Lax');
  const [body, hash] = cookie.value.split('.');
  const told = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  expect(told).toMatchObject({ v: 1, id: userIdOf(asha.email), email: asha.email, name: 'Asha Rao' });

  const asBen = Buffer.from(JSON.stringify({ ...told, id: userIdOf(ben.email), email: ben.email }), 'utf8').toString('base64url');
  const longer = Buffer.from(JSON.stringify({ ...told, exp: told.exp + 86_400 }), 'utf8').toString('base64url');
  const tries: Record<string, string> = {
    'another person, the old hash': `${asBen}.${hash}`,
    'a later end, the old hash': `${longer}.${hash}`,
    'the hash with one letter changed': `${body}.${hash.slice(0, -1)}${hash.endsWith('A') ? 'B' : 'A'}`,
    'no hash': body,
    'an empty hash': `${body}.`,
    'the id of a laptop session': '0b2f6d4e-6f0f-4b83-9a55-0d2d7f1c9e11',
    'the demo user': Buffer.from(JSON.stringify({ v: 1, id: 'demo', email: 'demo@sicaya.ai', name: 'Demo', exp: told.exp }), 'utf8').toString('base64url') + `.${hash}`,
  };
  for (const [what, value] of Object.entries(tries)) {
    const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: `sicaya_session=${value}` } });
    try {
      expect(await whoAmI(ctx), what).toBeNull();
      expect((await ctx.get('/api/companies')).status(), what).toBe(401);
    } finally {
      await ctx.dispose();
    }
  }
  // The cookie as it was given still works.
  const same = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: `sicaya_session=${cookie.value}` } });
  try {
    expect((await whoAmI(same))?.email).toBe(asha.email);
  } finally {
    await same.dispose();
  }
});

test('after signing in, a person is only ever sent to a page of this app', async ({ playwright }) => {
  const outside = [
    'https://elsewhere.example/steal',
    '//elsewhere.example/steal',
    '/\\elsewhere.example/steal',
    '\\\\elsewhere.example',
    'javascript:alert(1)',
    '/api/reset',
    '/api/session/start/google',
    '/sign-in?next=/runs',
    'companies',
    `/${'a'.repeat(600)}`,
    '/runs\r\nSet-Cookie: x=1',
  ];
  for (const next of outside) {
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      await standIn.plan('microsoft', atMicrosoft(asha));
      const trail = await hops(ctx, `/api/session/start/microsoft?next=${encodeURIComponent(next)}`);
      expect(trail.map((h) => h.status), next).toEqual([302, 302, 302, 200]);
      expect(trail[2].location, next).toBe('/companies');
      expect(trail[3].url, next).toBe(`${baseURL}/companies`);
    } finally {
      await ctx.dispose();
    }
  }
  // A page of the app is kept, with its question mark and its # part.
  for (const next of ['/runs', '/companies/thornmere?tab=cases#top', '/templates/broker-query']) {
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      await standIn.plan('google', atGoogle(cara));
      const trail = await hops(ctx, `/api/session/start/google?next=${encodeURIComponent(next)}`);
      expect(trail[2].location, next).toBe(next);
    } finally {
      await ctx.dispose();
    }
  }
});

test('an answer that does not belong to a sign-in this browser started is not taken', async ({ request, playwright }) => {
  // 1. Straight to the way back, with nothing started.
  let trail = await hops(request, '/api/session/callback/microsoft?code=made-up&state=made-up');
  expect(trail[0].status).toBe(302);
  expect(trail[0].location).toBe('/sign-in');
  expect(await noteOf(request)).toEqual({ kind: 'expired', via: 'microsoft' });
  expect(await noteOf(request)).toBeUndefined(); // given once
  expect(await whoAmI(request)).toBeNull();

  // 2. A real answer from the service, carried to a browser that did not start the sign-in.
  await standIn.plan('microsoft', atMicrosoft(asha));
  const victim = await playwright.request.newContext({ baseURL });
  const thief = await playwright.request.newContext({ baseURL });
  try {
    const started = await victim.get('/api/session/start/microsoft', { maxRedirects: 0 });
    const atService = await victim.get(started.headers()['location'], { maxRedirects: 0 });
    const wayBack = atService.headers()['location'];
    expect(wayBack).toContain('/api/session/callback/microsoft?code=');
    trail = await hops(thief, wayBack);
    expect(trail[0].location).toBe('/sign-in');
    expect(await noteOf(thief)).toEqual({ kind: 'expired', via: 'microsoft' });
    expect(await whoAmI(thief)).toBeNull();
    // The browser that started it still finishes.
    trail = await hops(victim, wayBack);
    expect(trail[0].location).toBe('/companies');
    expect((await whoAmI(victim))?.email).toBe(asha.email);
    // The same answer a second time: the sign-in is over, and the service takes a code only once.
    trail = await hops(victim, wayBack);
    expect(trail[0].location).toBe('/sign-in');
    expect(await noteOf(victim)).toEqual({ kind: 'expired', via: 'microsoft' });
  } finally {
    await victim.dispose();
    await thief.dispose();
  }

  // 3. A sign-in started at one service cannot end at the other.
  const mixed = await playwright.request.newContext({ baseURL });
  try {
    await standIn.plan('microsoft', atMicrosoft(asha));
    const started = await mixed.get('/api/session/start/microsoft', { maxRedirects: 0 });
    const atService = await mixed.get(started.headers()['location'], { maxRedirects: 0 });
    const wayBack = atService.headers()['location'].replace('/callback/microsoft', '/callback/google');
    trail = await hops(mixed, wayBack);
    expect(trail[0].location).toBe('/sign-in');
    expect(await noteOf(mixed)).toEqual({ kind: 'expired', via: 'google' });
    expect(await whoAmI(mixed)).toBeNull();
  } finally {
    await mixed.dispose();
  }
});

test('a code is traded once: the same answer sent twice with the same cookie signs in once', async ({ playwright }) => {
  await standIn.plan('microsoft', atMicrosoft(asha));
  const ctx = await playwright.request.newContext({ baseURL });
  try {
    const started = await ctx.get('/api/session/start/microsoft', { maxRedirects: 0 });
    const flow = started.headersArray().find((h) => h.name.toLowerCase() === 'set-cookie')!.value.split(';')[0];
    const atService = await ctx.get(started.headers()['location'], { maxRedirects: 0 });
    const wayBack = atService.headers()['location'];
    // Two browsers that both hold the cookie of the sign-in (a copy of it) and the answer.
    const first = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: flow } });
    const second = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: flow } });
    try {
      const one = await first.get(wayBack, { maxRedirects: 0 });
      expect(one.headers()['location']).toBe('/companies');
      const two = await second.get(wayBack, { maxRedirects: 0 });
      expect(two.headers()['location']).toBe('/sign-in');
      expect(two.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value.split('=')[0])).toEqual(['sicaya_signin', 'sicaya_signin_note']);
    } finally {
      await first.dispose();
      await second.dispose();
    }
    const { token } = await standIn.seen();
    expect(token.map((t) => t.status)).toEqual([200, 400]);
    expect(token[1].why).toBe('code used twice');
  } finally {
    await ctx.dispose();
  }
});

test('the invitation list counts as it is now: an address added signs in without a restart, upper case or not', async ({ page }) => {
  const newcomer = { email: 'New.Comer@Contoso.example', name: 'New Comer' };
  try {
    await signIn(page, 'microsoft', atMicrosoft(newcomer));
    await expect(page.getByRole('alert')).toContainText('new.comer@contoso.example is not on the invitation list.');
    writeInvited([...INVITED, 'NEW.comer@contoso.example  # added during the run']);
    await page.waitForTimeout(LIST_COUNTS_AFTER_MS);
    await signIn(page, 'microsoft', atMicrosoft(newcomer));
    await expect(page).toHaveURL(/\/companies$/);
    await expect(page.locator('.account-button')).toContainText('New Comer');
    expect((await whoAmI(page.request))?.email).toBe('new.comer@contoso.example');
  } finally {
    resetInvited();
    await page.waitForTimeout(LIST_COUNTS_AFTER_MS);
  }
});
