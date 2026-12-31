// The hosted copy where GitHub is open to anyone (SICAYA_GITHUB_OPEN=1): what a person who is NOT invited can do.
// These tests run only with HOSTED_E2E_GITHUB_OPEN=1 (playwright.hosted.config.ts); on the usual run, where GitHub is
// for invited people, every one of them is skipped, and sign-in.spec.ts shows such a person refused.
//
// What they hold the app to:
//   - anyone with a GitHub account that has a verified address signs in with GitHub;
//   - Microsoft and Google stay for invited people;
//   - a person who is not invited is their GitHub account (its lasting number), with data of their own: never the
//     data of an invited address, of another account, or of an address they hold but never verified;
//   - an account that holds an invited verified address is that invited person, as on every hosted copy.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { atGitHub, atGoogle, atMicrosoft, LIST_COUNTS_AFTER_MS, noteOf, resetInvited, signIn, signInApi, standIn, whoAmI, writeInvited } from './helpers';
import { baseURL, githubOpen, INVITED, issuers, PEOPLE } from './settings';
import { githubHomeOf } from '../server/github';
import { githubUserIdOf, userIdOf } from '../server/session';

const { asha, ben, mallory, noor } = PEOPLE;
/** The id of a person who is not invited, from the number of their account at the stand-in's GitHub. */
const idOf = (account: number) => githubUserIdOf(githubHomeOf(issuers.github), String(account));
/** The numbers of the accounts of the tests. */
const MALLORY = 5150;
const NOOR = 6160;

test.skip(!githubOpen, 'GitHub is for invited people in this run. Run with HOSTED_E2E_GITHUB_OPEN=1 for the copy where it is open to anyone.');

test.beforeEach(async () => {
  await standIn.clear();
});

const statusOf = async (ctx: APIRequestContext, id: string) => {
  const r = await ctx.get(`/api/companies/${id}`);
  expect(r.status(), id).toBe(200);
  return (await r.json()).company.status;
};

test('GitHub open to anyone: a person who is not invited signs in with GitHub, lands on Companies, and the account menu names them', async ({ page }) => {
  await signIn(page, 'github', atGitHub(mallory, { id: MALLORY, login: 'mallory-v' }));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.locator('.account-button')).toContainText('Mallory Vance');
  await page.locator('.account-button').click();
  const menu = page.getByRole('group', { name: 'Account' });
  await expect(menu.getByText('Mallory Vance')).toBeVisible();
  await expect(menu.getByText(mallory.email)).toBeVisible();
  // She is her GitHub account: the id is made from its number, not from her address.
  expect(await whoAmI(page.request)).toEqual({ id: idOf(MALLORY), name: 'Mallory Vance', email: mallory.email });
  expect(idOf(MALLORY)).toMatch(/^g-[0-9a-f]{32}$/);
  expect(idOf(MALLORY)).not.toBe(userIdOf(mallory.email));
  // The app opens for her as for anybody: the starting companies, none of them started.
  const { companies } = await (await page.request.get('/api/companies')).json();
  expect(companies.length).toBeGreaterThan(0);
  // GitHub was asked for the addresses of the account and nothing else, and the token is deleted there.
  const { authorize, api, forgotten } = await standIn.seen();
  expect(authorize[0].query.scope).toBe('user:email');
  expect(api.map((a) => `${a.method} ${a.path} ${a.status}`)).toEqual(['GET /user 200', 'GET /user/emails 200', 'DELETE /applications/:id/token 204']);
  expect(forgotten).toHaveLength(1);

  // Log out, and she is out; a page asked for while signed out is where she lands after signing in again.
  expect((await page.request.delete('/api/session')).status()).toBe(204);
  expect(await whoAmI(page.request)).toBeNull();
  expect((await page.request.get('/api/companies')).status()).toBe(401);
  await standIn.plan('github', atGitHub(mallory, { id: MALLORY, login: 'mallory-v' }));
  await page.goto('/runs?kind=own');
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await page.getByRole('link', { name: 'Sign in with GitHub' }).click();
  await expect(page).toHaveURL(/\/runs\?kind=own$/);
  await expect(page.locator('.account-button')).toContainText('Mallory Vance');
});

test('GitHub open to anyone: Microsoft and Google stay for invited people', async ({ page, playwright }) => {
  // The page says who each button is for, and what an invited person has to know about GitHub.
  await page.goto('/sign-in');
  await expect(page.getByText('Anyone with a GitHub account can sign in to this preview. Microsoft and Google are for invited people: use the account your invitation was sent to.')).toBeVisible();
  await expect(page.getByText('If you were invited, that has to be the address of your invitation, or you start with new data.')).toBeVisible();
  // Through the page: Microsoft refuses her by name, and the note names the way that is open to her.
  await signIn(page, 'microsoft', atMicrosoft(mallory));
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('alert')).toHaveText(`${mallory.email} is not on the invitation list. Sign in with the account your invitation was sent to, or with GitHub.`);
  expect(await whoAmI(page.request)).toBeNull();
  expect((await page.request.get('/api/companies')).status()).toBe(401);

  const ctx = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(ctx, 'microsoft', atMicrosoft(mallory))).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(ctx)).toEqual({ kind: 'not-invited', via: 'microsoft', address: mallory.email });
    expect(await whoAmI(ctx)).toBeNull();
    expect((await signInApi(ctx, 'google', atGoogle(mallory))).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(ctx)).toEqual({ kind: 'not-invited', via: 'google', address: mallory.email });
    expect(await whoAmI(ctx)).toBeNull();
    expect((await ctx.get('/api/companies')).status()).toBe(401);
    // An answer of GitHub carried to the address of another service signs nobody in: the open door is GitHub's alone.
    await standIn.plan('github', atGitHub(mallory, { id: MALLORY }));
    const start = await ctx.get('/api/session/start/github', { maxRedirects: 0 });
    const atGitHubNow = await ctx.get(start.headers()['location'], { maxRedirects: 0 });
    const back = atGitHubNow.headers()['location'];
    expect(back).toContain(`${baseURL}/api/session/callback/github?code=`);
    expect((await ctx.get(back.replace('/callback/github', '/callback/microsoft'))).url()).toBe(`${baseURL}/sign-in`);
    expect(await whoAmI(ctx)).toBeNull();
    // And invited people come in with Microsoft as ever.
    expect((await signInApi(ctx, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(ctx)).toEqual({ id: userIdOf(asha.email), name: 'Asha Rao', email: asha.email });
  } finally {
    await ctx.dispose();
  }
});

test('GitHub open to anyone: a person who is not invited has data of their own, apart from every other person', async ({ playwright }) => {
  const m = await playwright.request.newContext({ baseURL });
  const n = await playwright.request.newContext({ baseURL });
  const a = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(m, 'github', atGitHub(mallory, { id: MALLORY }))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(n, 'github', atGitHub(noor, { id: NOOR }))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(m))?.id).toBe(idOf(MALLORY));
    expect((await whoAmI(n))?.id).toBe(idOf(NOOR));
    expect((await whoAmI(a))?.id).toBe(userIdOf(asha.email));
    for (const ctx of [m, n, a]) expect((await ctx.post('/api/reset')).status()).toBe(204);

    // What she starts and makes is hers alone: not another newcomer's, not an invited person's.
    expect((await m.post('/api/companies/tarnwell/start')).status()).toBe(200);
    expect(await statusOf(m, 'tarnwell')).toBe('running');
    expect(await statusOf(n, 'tarnwell')).toBe('not-started');
    expect(await statusOf(a, 'tarnwell')).toBe('not-started');
    const made = await m.post('/api/companies', { data: { name: 'Only Mallory Insurance', startsFrom: 'thornmere' } });
    expect(made.status()).toBe(201);
    const { id: hers } = await made.json();
    expect((await m.get(`/api/companies/${hers}`)).status()).toBe(200);
    expect((await n.get(`/api/companies/${hers}`)).status()).toBe(404);
    expect((await a.get(`/api/companies/${hers}`)).status()).toBe(404);
    // And the other way round: what an invited person makes she cannot reach.
    const ofAsha = await a.post('/api/companies', { data: { name: 'Only Asha Insurance', startsFrom: 'thornmere' } });
    expect(ofAsha.status()).toBe(201);
    const { id: ashas } = await ofAsha.json();
    expect((await m.get(`/api/companies/${ashas}`)).status()).toBe(404);
    expect((await n.get(`/api/companies/${ashas}`)).status()).toBe(404);
    // A reset is of her own data only.
    expect((await n.post('/api/reset')).status()).toBe(204);
    expect(await statusOf(m, 'tarnwell')).toBe('running');
    expect((await m.post('/api/reset')).status()).toBe(204);
    expect((await a.get(`/api/companies/${ashas}`)).status()).toBe(200);
  } finally {
    for (const ctx of [m, n, a]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});

test('GitHub open to anyone: the person is the account, not the address', async ({ playwright }) => {
  const first = await playwright.request.newContext({ baseURL });
  const again = await playwright.request.newContext({ baseURL });
  const other = await playwright.request.newContext({ baseURL });
  try {
    await signInApi(first, 'github', atGitHub(mallory, { id: MALLORY }));
    expect((await first.post('/api/reset')).status()).toBe(204);
    expect((await first.post('/api/companies/tarnwell/start')).status()).toBe(200);

    // The same account another day, with another first address: the same person, the same data, the new address shown.
    const moved = atGitHub(mallory, { id: MALLORY, emails: [{ email: 'mallory@new-home.example', primary: true, verified: true }] });
    expect((await signInApi(again, 'github', moved)).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(again)).toEqual({ id: idOf(MALLORY), name: 'Mallory Vance', email: 'mallory@new-home.example' });
    expect(await statusOf(again, 'tarnwell')).toBe('running');

    // Another account that holds her address as a verified one is another person, with nothing of hers.
    expect((await signInApi(other, 'github', atGitHub(mallory, { id: 7000, name: 'Somebody Else' }))).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(other)).toEqual({ id: idOf(7000), name: 'Somebody Else', email: mallory.email });
    expect(await statusOf(other, 'tarnwell')).toBe('not-started');
  } finally {
    for (const ctx of [first, again, other]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});

test('GitHub open to anyone: an invited address is reached only by an account that holds it verified', async ({ playwright }) => {
  const a = await playwright.request.newContext({ baseURL });
  const m = await playwright.request.newContext({ baseURL });
  const g = await playwright.request.newContext({ baseURL });
  try {
    await signInApi(a, 'microsoft', atMicrosoft(asha));
    expect((await a.post('/api/reset')).status()).toBe(204);
    expect((await a.post('/api/companies/tarnwell/start')).status()).toBe(200);

    // Anyone can add any address to a GitHub account. Asha's address, added and never verified, makes Mallory nobody
    // but herself: her own account, her own data, her own address shown.
    const claims = atGitHub(mallory, {
      id: MALLORY,
      emails: [
        { email: asha.email, primary: true, verified: false },
        { email: mallory.email, primary: false, verified: true },
      ],
    });
    expect((await signInApi(m, 'github', claims)).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(m)).toEqual({ id: idOf(MALLORY), name: 'Mallory Vance', email: mallory.email });
    expect((await m.post('/api/reset')).status()).toBe(204);
    expect(await statusOf(m, 'tarnwell')).toBe('not-started');
    expect(await statusOf(a, 'tarnwell')).toBe('running');

    // An account that holds the invited address verified is the invited person, as on every hosted copy, and finds
    // what she has through Microsoft.
    const hers = atGitHub(asha, {
      id: 9090,
      emails: [
        { email: 'asha@home.example', primary: true, verified: true },
        { email: asha.email, primary: false, verified: true },
      ],
    });
    expect((await signInApi(g, 'github', hers)).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(g)).toEqual({ id: userIdOf(asha.email), name: 'Asha Rao', email: asha.email });
    expect(await statusOf(g, 'tarnwell')).toBe('running');

    // The other side of an open door: the invited person herself, with a GitHub account that does not hold the
    // invited address, is let in as that account and starts with new data. (On a copy where GitHub is for invited
    // people she is refused and told why.) The sign-in page says so before she chooses.
    const p = await playwright.request.newContext({ baseURL });
    try {
      const privateOnly = atGitHub(asha, { id: 9191, emails: [{ email: 'asha@home.example', primary: true, verified: true }] });
      expect((await signInApi(p, 'github', privateOnly)).url()).toBe(`${baseURL}/companies`);
      expect(await whoAmI(p)).toEqual({ id: idOf(9191), name: 'Asha Rao', email: 'asha@home.example' });
      expect(await statusOf(p, 'tarnwell')).toBe('not-started');
      expect(await statusOf(a, 'tarnwell')).toBe('running');
    } finally {
      await p.post('/api/reset').catch(() => undefined);
      await p.dispose();
    }
  } finally {
    for (const ctx of [a, m, g]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});

test('GitHub open to anyone: an address taken off the invitation list still gets in through GitHub, as a newcomer with new data', async ({ playwright }) => {
  const b = await playwright.request.newContext({ baseURL });
  const later = await playwright.request.newContext({ baseURL });
  const back = await playwright.request.newContext({ baseURL });
  const BEN = 8080;
  try {
    // Invited, through GitHub: Ben is his address.
    expect((await signInApi(b, 'github', atGitHub(ben, { id: BEN }))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(b))?.id).toBe(userIdOf(ben.email));
    expect((await b.post('/api/reset')).status()).toBe(204);
    expect((await b.post('/api/companies/tarnwell/start')).status()).toBe(200);

    // Off the list: the session of the invited address ends at his next request.
    writeInvited(INVITED.filter((address) => address !== ben.email));
    await new Promise((resolve) => setTimeout(resolve, LIST_COUNTS_AFTER_MS));
    expect(await whoAmI(b)).toBeNull();
    expect((await b.get('/api/companies')).status()).toBe(401);
    // Microsoft keeps him out. GitHub does not: he comes in as anyone does, as his account, and finds the starting
    // data, not what was saved for the invited address.
    expect((await signInApi(later, 'microsoft', atMicrosoft(ben))).url()).toBe(`${baseURL}/sign-in`);
    expect(await whoAmI(later)).toBeNull();
    expect((await signInApi(later, 'github', atGitHub(ben, { id: BEN }))).url()).toBe(`${baseURL}/companies`);
    expect(await whoAmI(later)).toEqual({ id: idOf(BEN), name: 'Ben Okafor', email: ben.email });
    expect(await statusOf(later, 'tarnwell')).toBe('not-started');

    // Back on the list: the next sign-in is the invited address again, with what it had. The session he got as a
    // newcomer stays what it was.
    resetInvited();
    await new Promise((resolve) => setTimeout(resolve, LIST_COUNTS_AFTER_MS));
    expect((await signInApi(back, 'github', atGitHub(ben, { id: BEN }))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(back))?.id).toBe(userIdOf(ben.email));
    expect(await statusOf(back, 'tarnwell')).toBe('running');
    expect((await whoAmI(later))?.id).toBe(idOf(BEN));
  } finally {
    resetInvited();
    await new Promise((resolve) => setTimeout(resolve, LIST_COUNTS_AFTER_MS));
    for (const ctx of [b, later, back]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});

test('GitHub open to anyone: an account GitHub vouches no address for, or names no number for, is still not signed in', async ({ playwright }) => {
  const ctx = await playwright.request.newContext({ baseURL });
  try {
    const cases: [string, Parameters<typeof standIn.plan>[1], string][] = [
      ['no address at all', atGitHub(mallory, { id: MALLORY, emails: [] }), 'no-address'],
      ['an address that was never verified', atGitHub(mallory, { id: MALLORY, emails: [{ email: mallory.email, primary: true, verified: false }] }), 'no-address'],
      ['only the address GitHub makes up to hide the real one', atGitHub(mallory, { id: MALLORY, emails: [{ email: '5150+mallory-v@users.noreply.github.com', primary: true, verified: true }] }), 'no-address'],
      ['the person did not let the app read the addresses', atGitHub(mallory, { id: MALLORY, scope: '' }), 'no-address'],
      ['an account with no number', atGitHub(mallory, { id: null }), 'token'],
      ['a number that is text', atGitHub(mallory, { id: '5150' }), 'token'],
      ['the number 0', atGitHub(mallory, { id: 0 }), 'token'],
      ['a number that is not whole', atGitHub(mallory, { id: 51.5 }), 'token'],
      ['the person does not go on at GitHub', { refuse: 'access_denied' }, 'cancelled'],
    ];
    for (const [what, plan, kind] of cases) {
      expect((await signInApi(ctx, 'github', plan)).url(), what).toBe(`${baseURL}/sign-in`);
      expect(await noteOf(ctx), what).toEqual({ kind, via: 'github' });
      expect(await whoAmI(ctx), what).toBeNull();
      expect((await ctx.get('/api/companies')).status(), what).toBe(401);
    }
    // Every token GitHub gave was deleted there, also where nobody was signed in.
    const { token, forgotten } = await standIn.seen();
    expect(forgotten).toHaveLength(token.filter((t) => t.status === 200 && t.why === undefined).length);
  } finally {
    await ctx.dispose();
  }
});
