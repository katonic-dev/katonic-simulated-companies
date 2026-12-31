// The limits for one person and the block list, on the running hosted copy (server/limits.ts, server/blocked.ts).
// The copy of the tests has small limits (settings.ts, LIMITS), so each is reached in a few steps. The parts are
// tried on their own in guards.spec.ts; the data limit, a save that fails, the room for people who are not invited
// and each person's share of the app's time need a copy that saves and keeps its limits, and are tried by
// tools/check-hosted.mjs. What a page shows when the app answers with one of those sentences is tried here, with the
// answer put in the app's place.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { atGitHub, atGoogle, atMicrosoft, LIST_COUNTS_AFTER_MS, noteOf, signIn, signInApi, standIn, whoAmI, writeBlocked } from './helpers';
import { baseURL, githubOpen, LIMITS, PEOPLE } from './settings';

const { asha, ben, cara, mallory, noor } = PEOPLE;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test.beforeEach(async () => {
  await standIn.clear();
});

const ownOf = async (ctx: APIRequestContext): Promise<string[]> => {
  const { companies } = await (await ctx.get('/api/companies')).json();
  // The list does not say which companies are the person's own; one of their own says what it was started from.
  return (companies as { whatItIs: string; name: string }[]).filter((c) => c.whatItIs.startsWith('Started from ')).map((c) => c.name);
};

test('one person keeps so many companies of their own; the page says so before the form, and another person has room of their own', async ({ page, playwright }) => {
  // The first page of the run: the dev app builds it on the first request, which can take most of a minute.
  test.setTimeout(120_000);
  const b = await playwright.request.newContext({ baseURL });
  try {
    await signIn(page, 'microsoft', atMicrosoft(asha));
    await expect(page).toHaveURL(/\/companies$/);
    const a = page.request;
    expect((await a.post('/api/reset')).status()).toBe(204);
    const options = await (await a.get('/api/new-company')).json();
    expect(options.room).toBe(LIMITS.companies);
    expect(options.most).toBe(LIMITS.companies);
    for (let i = 1; i <= LIMITS.companies; i++) {
      expect((await a.post('/api/companies', { data: { name: `Asha Insurance ${i}`, startsFrom: 'thornmere' } })).status(), `company ${i}`).toBe(201);
    }
    // One more is refused, in words the form shows as they are; nothing is made.
    const refused = await a.post('/api/companies', { data: { name: 'One too many', startsFrom: 'thornmere' } });
    expect(refused.status()).toBe(409);
    expect((await refused.json()).error).toBe(`You have ${LIMITS.companies} companies of your own, the most one person keeps in this preview.`);
    expect(await ownOf(a)).toEqual(['Asha Insurance 2', 'Asha Insurance 1']);
    expect((await (await a.get('/api/new-company')).json()).room).toBe(0);

    // The page says it first: no form to fill in for nothing.
    await page.goto('/companies/new');
    await expect(page.getByRole('status')).toContainText(`You have ${LIMITS.companies} companies of your own, the most one person keeps in this preview.`);
    await expect(page.getByRole('button', { name: 'Make the company' })).toHaveCount(0);
    await page.getByRole('status').getByRole('link', { name: 'Back to Companies' }).click();
    await expect(page).toHaveURL(/\/companies$/);

    // The limit is for each person: Ben has all his room.
    expect((await signInApi(b, 'microsoft', atMicrosoft(ben))).url()).toBe(`${baseURL}/companies`);
    expect((await b.post('/api/reset')).status()).toBe(204);
    expect((await (await b.get('/api/new-company')).json()).room).toBe(LIMITS.companies);
    expect((await b.post('/api/companies', { data: { name: 'Ben Insurance', startsFrom: 'thornmere' } })).status()).toBe(201);

    // With room again, the form is back.
    expect((await a.post('/api/reset')).status()).toBe(204);
    await page.goto('/companies/new');
    await expect(page.getByRole('heading', { name: 'A company of your own' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'the most one person keeps' })).toHaveCount(0);
  } finally {
    await page.request.post('/api/reset').catch(() => undefined);
    await b.post('/api/reset').catch(() => undefined);
    await b.dispose();
  }
});

test('a company of your own is not a place to keep text: settings beyond what the form sends are refused', async ({ playwright }) => {
  const a = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect((await a.post('/api/reset')).status()).toBe(204);
    const make = (settings: Record<string, string>) => a.post('/api/companies', { data: { name: 'Asha Settings', startsFrom: 'thornmere', settings } });
    const many = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`key_${i}`, 'x']));
    for (const [what, settings] of [
      ['41 settings', many],
      ['a value of 401 characters', { note: 'x'.repeat(401) }],
      ['a name of 65 characters', { ['k'.repeat(65)]: 'x' }],
    ] as [string, Record<string, string>][]) {
      const r = await make(settings);
      expect(r.status(), what).toBe(400);
      expect((await r.json()).error, what).toBe('The settings are not valid.');
    }
    expect(await ownOf(a)).toEqual([]);
    // What the form sends is taken as before.
    expect((await make({ country: 'x'.repeat(400), complaint_final_days: '8' })).status()).toBe(201);
  } finally {
    await a.post('/api/reset').catch(() => undefined);
    await a.dispose();
  }
});

test('runs: so many cases a run and a minute for one person, and only the newest runs are kept', async ({ playwright }) => {
  test.setTimeout(60_000);
  const b = await playwright.request.newContext({ baseURL });
  const a = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(b, 'microsoft', atMicrosoft(ben))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    for (const ctx of [a, b]) {
      expect((await ctx.post('/api/reset')).status()).toBe(204);
      expect((await ctx.post('/api/companies/thornmere/start')).status()).toBe(200);
    }
    const { company } = await (await b.get('/api/companies/thornmere')).json();
    const set = company.cases[0].set as string;
    const cases = (company.cases as { id: string; set: string }[]).filter((c) => c.set === set).map((c) => c.id);
    expect(cases.length).toBeGreaterThan(LIMITS.casesARun);
    const start = (ctx: APIRequestContext, n: number) => ctx.post('/api/runs', { data: { companyId: 'thornmere', caseIds: cases.slice(0, n), agent: { kind: 'own' } } });
    const mine = async (ctx: APIRequestContext): Promise<string[]> => ((await (await ctx.get('/api/runs?companyId=thornmere')).json()).runs as { id: string; seeded: boolean }[]).filter((r) => !r.seeded).map((r) => r.id);
    const done = async (ctx: APIRequestContext, id: string) => {
      await expect.poll(async () => (await (await ctx.get(`/api/runs/${id}`)).json()).run?.status, { timeout: 15_000 }).toBe('done');
    };
    const seededBefore = ((await (await b.get('/api/runs')).json()).runs as { seeded: boolean }[]).filter((r) => r.seeded).length;

    // A run holds so many cases: one more is refused, and no run is made.
    const tooMany = await start(b, LIMITS.casesARun + 1);
    expect(tooMany.status()).toBe(400);
    expect((await tooMany.json()).error).toBe(`A run holds at most ${LIMITS.casesARun} cases in this preview. Choose fewer cases, or run one case set at a time.`);
    expect(await mine(b)).toEqual([]);

    // Four runs of one case: the person keeps three, the oldest is dropped once it has ended.
    const ids: string[] = [];
    for (let i = 0; i < LIMITS.runs + 1; i++) {
      const r = await start(b, 1);
      expect(r.status(), `run ${i + 1}`).toBe(201);
      ids.push((await r.json()).id);
      await done(b, ids[i]);
    }
    // No run has the id of another, the dropped one included.
    expect(new Set(ids).size).toBe(ids.length);
    expect((await mine(b)).sort()).toEqual(ids.slice(1).sort());
    expect((await b.get(`/api/runs/${ids[0]}`)).status()).toBe(404);
    // The runs that ship with the app are all still there.
    expect(((await (await b.get('/api/runs')).json()).runs as { seeded: boolean }[]).filter((r) => r.seeded).length).toBe(seededBefore);

    // Cases within a minute: 4 so far, two runs of 4 more make 12, and then one case more is refused.
    expect(LIMITS.casesAMinute).toBe(LIMITS.runs + 1 + 2 * LIMITS.casesARun);
    for (let i = 0; i < 2; i++) expect((await start(b, LIMITS.casesARun)).status(), `full run ${i + 1}`).toBe(201);
    const over = await start(b, 1);
    expect(over.status()).toBe(429);
    expect((await over.json()).error).toBe(`You started ${LIMITS.casesAMinute} cases within a minute, and this preview takes ${LIMITS.casesAMinute}. Wait a minute, then start the run again.`);
    // Putting his data back does not start the minute again.
    expect((await b.post('/api/reset')).status()).toBe(204);
    expect((await b.post('/api/companies/thornmere/start')).status()).toBe(200);
    expect((await start(b, 1)).status()).toBe(429);
    // The limit is for each person: Asha starts a run in the same minute.
    expect((await start(a, LIMITS.casesARun)).status()).toBe(201);
  } finally {
    for (const ctx of [a, b]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});

test('what the app says when it cannot keep a change, or is asked to wait, reaches the person as it was written', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await expect(page).toHaveURL(/\/companies$/);
  expect((await page.request.post('/api/reset')).status()).toBe(204);
  const main = page.locator('main');
  const startAnswers = async (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) => {
    await page.unroute('**/api/companies/larkstone/start');
    await page.route('**/api/companies/larkstone/start', (route) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) }));
  };
  await page.goto('/companies/larkstone');
  const startButton = main.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeVisible({ timeout: 30_000 });

  // 507, a change that was not kept: the sentence the app wrote for the person, not the one for a server that fails.
  const tooLarge = 'Your data here would be larger than this preview keeps for one person (24 MB), so the change was not kept.';
  await startAnswers(507, { error: tooLarge, told: true });
  await startButton.click();
  await expect(main.getByRole('alert')).toHaveText(tooLarge);
  const notSaved = 'Your change could not be saved, so it was not kept. Try again in a moment.';
  await startAnswers(507, { error: notSaved, told: true });
  await startButton.click();
  await expect(main.getByRole('alert')).toHaveText(notSaved);
  // 503 from the app: busy, or full.
  await startAnswers(503, { error: 'Sicaya is busy just now. Try again in a moment.', told: true }, { 'Retry-After': '5' });
  await startButton.click();
  await expect(main.getByRole('alert')).toHaveText('Sicaya is busy just now. Try again in a moment.');
  // 429, the person's share of the app's time: a refusal, shown as it is.
  const wait = 'You are using this preview faster than it serves one person. Wait a moment, then try again.';
  await startAnswers(429, { error: wait }, { 'Retry-After': '20' });
  await startButton.click();
  await expect(main.getByRole('alert')).toHaveText(wait);

  // A 5xx that the app did not write for the person (the server failing, or something in front of it) keeps its one
  // plain sentence, whatever its body says.
  const plain = 'Sicaya cannot reach its service right now. Try again in a moment.';
  for (const [status, body] of [
    [503, { error: 'upstream connect error or disconnect/reset before headers' }],
    [507, { error: 'no space left on device', told: 'true' }],
    [500, { error: 'Something went wrong on the server.', told: false }],
    [502, {}],
  ] as [number, Record<string, unknown>][]) {
    await startAnswers(status, body);
    await startButton.click();
    await expect(main.getByRole('alert'), `${status} ${JSON.stringify(body)}`).toHaveText(plain);
  }
  // The company was never started: every answer above stood in for the app's.
  await page.unroute('**/api/companies/larkstone/start');
  expect((await (await page.request.get('/api/companies/larkstone')).json()).company.status).toBe('not-started');

  // A page that cannot load because the person is asked to wait says so too, with a way to try again.
  await page.route('**/api/companies-page', (route) => route.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '20' }, body: JSON.stringify({ error: wait }) }));
  await page.goto('/companies');
  await expect(main.getByRole('alert')).toContainText(wait);
  await page.unroute('**/api/companies-page');
});

test('the block list: an invited address on it is signed out and cannot sign in, and nobody else is touched', async ({ page, playwright }) => {
  test.setTimeout(60_000);
  const c = await playwright.request.newContext({ baseURL });
  const a = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(c, 'google', atGoogle(cara))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(a, 'microsoft', atMicrosoft(asha))).url()).toBe(`${baseURL}/companies`);
    expect((await whoAmI(c))?.email).toBe(cara.email);

    writeBlocked([cara.email]);
    await sleep(LIST_COUNTS_AFTER_MS);
    // Out at her next request, with the cookie she holds.
    expect(await whoAmI(c)).toBeNull();
    expect((await c.get('/api/companies')).status()).toBe(401);
    expect((await whoAmI(a))?.email).toBe(asha.email);
    // She cannot sign in again, at either service that vouches for her address; the page says so and names no list.
    expect((await signInApi(c, 'microsoft', atMicrosoft(cara))).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(c)).toEqual({ kind: 'blocked', via: 'microsoft' });
    await signIn(page, 'google', atGoogle(cara));
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole('alert')).toHaveText('This account cannot sign in to this preview.');
    await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible();

    // Taken off the block list: the cookie she held counts again.
    writeBlocked([]);
    await sleep(LIST_COUNTS_AFTER_MS);
    expect((await whoAmI(c))?.email).toBe(cara.email);
    expect((await c.get('/api/companies')).status()).toBe(200);
  } finally {
    writeBlocked([]);
    await sleep(LIST_COUNTS_AFTER_MS);
    await c.dispose();
    await a.dispose();
  }
});

test('the block list, where GitHub is open to anyone: one GitHub account is stopped by its number, and GitHub stays open for everybody else', async ({ playwright }) => {
  test.skip(!githubOpen, 'GitHub is for invited people in this run. Run with HOSTED_E2E_GITHUB_OPEN=1 for the copy where it is open to anyone.');
  test.setTimeout(60_000);
  const MALLORY = 5150;
  const NOOR = 6160;
  const m = await playwright.request.newContext({ baseURL });
  const n = await playwright.request.newContext({ baseURL });
  try {
    expect((await signInApi(m, 'github', atGitHub(mallory, { id: MALLORY, login: 'mallory-v' }))).url()).toBe(`${baseURL}/companies`);
    expect((await signInApi(n, 'github', atGitHub(noor, { id: NOOR, login: 'noor-h' }))).url()).toBe(`${baseURL}/companies`);
    expect((await m.post('/api/companies/tarnwell/start')).status()).toBe(200);

    writeBlocked([`github:${MALLORY}`]);
    await sleep(LIST_COUNTS_AFTER_MS);
    expect(await whoAmI(m)).toBeNull();
    expect((await m.get('/api/companies')).status()).toBe(401);
    // The number of the account stays when she changes its addresses: another address does not let her in.
    const other = { email: 'someone.new@elsewhere.example', name: 'Mallory Vance' };
    expect((await signInApi(m, 'github', atGitHub(other, { id: MALLORY, login: 'mallory-v' }))).url()).toBe(`${baseURL}/sign-in`);
    expect(await noteOf(m)).toEqual({ kind: 'blocked', via: 'github' });
    expect(await whoAmI(m)).toBeNull();
    // Noor is not touched, and another person who is not invited still signs in.
    expect((await whoAmI(n))?.email).toBe(noor.email);

    writeBlocked([]);
    await sleep(LIST_COUNTS_AFTER_MS);
    expect((await signInApi(m, 'github', atGitHub(mallory, { id: MALLORY, login: 'mallory-v' }))).url()).toBe(`${baseURL}/companies`);
    // Her data was kept all along.
    expect((await (await m.get('/api/companies/tarnwell')).json()).company.status).toBe('running');
  } finally {
    writeBlocked([]);
    await sleep(LIST_COUNTS_AFTER_MS);
    for (const ctx of [m, n]) {
      await ctx.post('/api/reset').catch(() => undefined);
      await ctx.dispose();
    }
  }
});
