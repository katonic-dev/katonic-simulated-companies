// Each visitor has data of their own (server/stores.ts): what one visitor does, no other visitor sees, and no other
// visitor can undo. The second visitor is made with POST /api/session/test-visitor, a route that is there only under
// the tests (SICAYA_TEST_VISITORS=1, playwright.config.ts). The last tests check the saved files and the memory limit,
// without a server.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { resetData, signInDemo } from './helpers';
import { OWNER_ID_RULE, PERSIST, stateFile } from '../server/persist';
import { createStores } from '../server/stores';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 120_000 });

const BROKER = '/api/companies/thornmere/records/servicing/sv_brokers/BRK-7503';
const OWN_NAME = 'Only Mine Insurance';

/** Sign a request context in as another visitor, starting from the starting data. */
async function asVisitor(ctx: APIRequestContext, id: string) {
  const r = await ctx.post('/api/session/test-visitor', { data: { id } });
  expect(r.status()).toBe(200);
  expect((await r.json()).user).toEqual({ id, name: `Visitor ${id}`, email: `${id}@example.com` });
  expect((await ctx.post('/api/reset')).status()).toBe(204);
}

const json = async (ctx: APIRequestContext, url: string) => {
  const r = await ctx.get(url);
  expect(r.status(), url).toBe(200);
  return r.json();
};

const statusOf = async (ctx: APIRequestContext, id: string) => (await json(ctx, `/api/companies/${id}`)).company.status;
const runIds = async (ctx: APIRequestContext) => ((await json(ctx, '/api/runs')).runs as { id: string }[]).map((r) => r.id).sort();
const companyIds = async (ctx: APIRequestContext) => ((await json(ctx, '/api/companies')).companies as { id: string }[]).map((c) => c.id);

async function waitUntilDone(ctx: APIRequestContext, id: string) {
  for (let i = 0; i < 200; i++) {
    const { run } = await json(ctx, `/api/runs/${id}`);
    if (run.status === 'done') return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Run ${id} did not end.`);
}

test('two visitors: what one does, the other never sees, and a reset by one leaves the other as they were', async ({ request, playwright, baseURL }) => {
  const a = request;
  await resetData(a);
  const b = await playwright.request.newContext({ baseURL });
  try {
    await asVisitor(b, 'visitor-b');
    expect((await json(a, '/api/session')).user.id).toBe('demo');
    expect((await json(b, '/api/session')).user.id).toBe('visitor-b');
    const seeded = Object.values(SEEDED_RUNS).slice().sort();
    expect(await runIds(a)).toEqual(seeded);
    expect(await runIds(b)).toEqual(seeded);

    // 1. A starts a company.
    expect(await statusOf(a, 'tarnwell')).toBe('not-started');
    expect((await a.post('/api/companies/tarnwell/start')).status()).toBe(200);
    expect(await statusOf(a, 'tarnwell')).toBe('running');
    expect(await statusOf(b, 'tarnwell')).toBe('not-started');

    // 2. A makes a company of their own. B has no such company, and can take the same name.
    const made = await a.post('/api/companies', { data: { name: OWN_NAME, startsFrom: 'thornmere' } });
    expect(made.status()).toBe(201);
    const { id: ownId } = await made.json();
    expect(await companyIds(a)).toContain(ownId);
    expect(await companyIds(b)).not.toContain(ownId);
    expect((await b.get(`/api/companies/${ownId}`)).status()).toBe(404);
    expect((await b.get(`/api/companies/${ownId}/records`)).status()).toBe(404);
    const madeByB = await b.post('/api/companies', { data: { name: OWN_NAME, startsFrom: 'thornmere' } });
    expect(madeByB.status()).toBe(201);

    // 3. A puts Thornmere back to its starting data and runs a case: the reset, the run and the record it changes
    //    are A's alone. (A run marks a record only when it changes it, so the seeded change has to go first.)
    expect((await a.post('/api/companies/thornmere/reset')).status()).toBe(200);
    expect((await json(a, '/api/companies/thornmere/records')).changed).toBe(0);
    expect((await json(b, '/api/companies/thornmere/records')).changed).toBe(1);
    const started =await a.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'template', templateId: 'broker-query' } } });
    expect(started.status()).toBe(201);
    const { id: runId } = await started.json();
    expect((await b.get(`/api/runs/${runId}`)).status()).toBe(404);
    expect((await b.get(`/api/runs/${runId}/cases/bq-7606`)).status()).toBe(404);
    expect((await b.post(`/api/runs/${runId}/stop`)).status()).toBe(404);
    await waitUntilDone(a, runId);
    expect((await json(a, BROKER)).change).toMatchObject({ runId, caseId: 'bq-7606' });
    expect((await json(b, BROKER)).change.runId).toBe(SEEDED_RUNS.template);
    expect(await runIds(a)).toEqual([...seeded, runId].sort());
    expect(await runIds(b)).toEqual(seeded);

    // 4. A changes which systems the agent connects to.
    const before = await json(a, '/api/companies/thornmere/connection');
    const next = before.chosen.length > 0 ? [] : [before.systems[0].id];
    expect((await a.put('/api/companies/thornmere/connection', { data: { systems: next } })).status()).toBe(200);
    expect((await json(a, '/api/companies/thornmere/connection')).chosen).toEqual(next);
    expect((await json(b, '/api/companies/thornmere/connection')).chosen).toEqual(before.chosen);

    // 5. B puts their data back to the start: A keeps everything.
    expect((await b.post('/api/reset')).status()).toBe(204);
    expect(await companyIds(b)).not.toContain(ownId);
    expect(await statusOf(a, 'tarnwell')).toBe('running');
    expect(await companyIds(a)).toContain(ownId);
    expect(await runIds(a)).toEqual([...seeded, runId].sort());
    expect((await json(a, BROKER)).change).toMatchObject({ runId, caseId: 'bq-7606' });
    expect((await json(a, '/api/companies/thornmere/connection')).chosen).toEqual(next);

    // 6. And the other way round: B makes a company, A resets, B still has it.
    const again = await b.post('/api/companies', { data: { name: OWN_NAME, startsFrom: 'thornmere' } });
    expect(again.status()).toBe(201);
    await resetData(a);
    expect(await companyIds(a)).not.toContain(ownId);
    expect(await statusOf(a, 'tarnwell')).toBe('not-started');
    expect(await companyIds(b)).toContain((await again.json()).id);
  } finally {
    await b.post('/api/reset');
    await b.dispose();
    await resetData(a);
  }
});

test('two visitors in two browsers: a company one of them starts is still "Not started" for the other', async ({ page, browser, baseURL, request }) => {
  await resetData(request);
  const other = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const otherPage = await other.newPage();
    await asVisitor(otherPage.request, 'visitor-ui');

    await signInDemo(page);
    const mine = page.getByRole('main').locator('table tbody tr').filter({ hasText: 'Larkstone Telecom' });
    await expect(mine).toContainText('Not started');
    await mine.getByRole('button', { name: 'Start Larkstone Telecom' }).click();
    await expect(mine).toContainText('Running');

    await otherPage.goto('/companies');
    await expect(otherPage.getByRole('button', { name: 'Visitor visitor-ui' })).toBeVisible();
    const theirs = otherPage.getByRole('main').locator('table tbody tr').filter({ hasText: 'Larkstone Telecom' });
    await expect(otherPage.getByRole('main').locator('table tbody tr')).toHaveCount(20);
    await expect(theirs).toContainText('Not started');
    await expect(theirs.getByRole('button', { name: 'Start Larkstone Telecom' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('main').locator('table tbody tr').filter({ hasText: 'Larkstone Telecom' })).toContainText('Running');
  } finally {
    await other.close();
    await resetData(request);
  }
});

test('the route that makes a test visitor takes only an id of small letters, digits, "-" and "_"', async ({ playwright, baseURL }) => {
  const fresh = await playwright.request.newContext({ baseURL });
  try {
    for (const id of ['', 'Visitor', 'a b', '../demo', 'a/b', '-a', 'a'.repeat(65), 7, null]) {
      const r = await fresh.post('/api/session/test-visitor', { data: { id } });
      expect(r.status(), String(id)).toBe(400);
      expect(await r.json()).toEqual({ error: OWNER_ID_RULE });
    }
    expect(await (await fresh.get('/api/session')).json()).toEqual({ user: null });
    expect((await fresh.get('/api/companies')).status()).toBe(401);
  } finally {
    await fresh.dispose();
  }
});

test('a visitor who has no password cannot be signed in with one, not with an empty one either', async ({ playwright, baseURL }) => {
  const first = await playwright.request.newContext({ baseURL });
  const fresh = await playwright.request.newContext({ baseURL });
  try {
    await asVisitor(first, 'visitor-nopass');
    for (const password of ['', 'visitor-nopass', 'undefined']) {
      const r = await fresh.post('/api/session', { data: { email: 'visitor-nopass@example.com', password } });
      expect(r.status(), JSON.stringify(password)).toBe(401);
    }
    expect((await fresh.post('/api/session', { data: { email: 'visitor-nopass@example.com' } })).status()).toBe(401);
    expect(await (await fresh.get('/api/session')).json()).toEqual({ user: null });
  } finally {
    await first.dispose();
    await fresh.dispose();
  }
});

test.describe('without a server', () => {
  // The files go under a name of their own in .sicaya-state, and are deleted at the end.
  const port = `visitors-test-${process.pid}`;
  const dir = path.join(process.cwd(), '.sicaya-state');
  let portBefore: string | undefined;

  test.beforeEach(() => {
    test.skip(!PERSIST, 'SICAYA_PERSIST=0 is set in this shell, so nothing is saved.');
    portBefore = process.env.SICAYA_PORT;
    process.env.SICAYA_PORT = port;
  });
  test.afterEach(() => {
    if (portBefore === undefined) delete process.env.SICAYA_PORT;
    else process.env.SICAYA_PORT = portBefore;
    fs.rmSync(path.join(dir, port), { recursive: true, force: true });
    fs.rmSync(path.join(dir, `${port}.json`), { force: true });
  });

  const start = (store: { companies: Map<string, unknown> }, id: string) => ((store.companies.get(id) as { status: string }).status = 'running');
  const status = (store: { companies: Map<string, unknown> }, id: string) => (store.companies.get(id) as { status: string }).status;

  test('each visitor has a file of their own; the demo user keeps <port>.json', () => {
    expect(stateFile()).toBe(path.join(dir, `${port}.json`));
    expect(stateFile('demo')).toBe(path.join(dir, `${port}.json`));
    expect(stateFile('visitor-b')).toBe(path.join(dir, port, 'visitor-b.json'));
    for (const bad of ['', 'Visitor', '../demo', 'a/b', 'a b', 'a.b', 'a'.repeat(65)]) expect(() => stateFile(bad), bad).toThrow(OWNER_ID_RULE);

    const stores = createStores();
    expect(() => stores.of('../demo')).toThrow(OWNER_ID_RULE);
    const demo = stores.of('demo');
    const other = stores.of('visitor-b');
    expect(stores.of('demo')).toBe(demo);
    expect(other).not.toBe(demo);
    expect(other.companies.get('tarnwell')).not.toBe(demo.companies.get('tarnwell'));
    // The people and the templates are one list for everyone; the companies and the runs are not.
    expect(other.users).toBe(demo.users);
    expect(other.templates).toBe(demo.templates);
    expect(other.runs).not.toBe(demo.runs);

    start(demo, 'tarnwell');
    expect(demo.save!()).toBe(true);
    start(other, 'larkstone');
    expect(other.save!()).toBe(true);
    expect(fs.existsSync(stateFile('demo'))).toBe(true);
    expect(fs.existsSync(stateFile('visitor-b'))).toBe(true);
    // The lobby (nobody signed in) is never saved.
    expect(stores.lobby.save!()).toBe(false);

    // A new start of the app: each visitor gets their own data back.
    const later = createStores();
    expect(status(later.of('demo'), 'tarnwell')).toBe('running');
    expect(status(later.of('demo'), 'larkstone')).toBe('not-started');
    expect(status(later.of('visitor-b'), 'larkstone')).toBe('running');
    expect(status(later.of('visitor-b'), 'tarnwell')).toBe('not-started');

    // A reset deletes the file of the visitor who asked, and of nobody else.
    later.of('visitor-b').reset();
    expect(fs.existsSync(stateFile('visitor-b'))).toBe(false);
    expect(fs.existsSync(stateFile('demo'))).toBe(true);
    expect(status(later.of('visitor-b'), 'larkstone')).toBe('not-started');
    expect(status(later.of('demo'), 'tarnwell')).toBe('running');
    // Adding a visitor twice keeps the first.
    const added = later.addUser({ id: 'visitor-b', name: 'B', email: 'b@example.com' });
    expect(later.addUser({ id: 'visitor-b', name: 'Someone else', email: 'x@example.com' })).toBe(added);
    expect(later.users.filter((u) => u.id === 'visitor-b')).toHaveLength(1);
  });

  test('memory: an unused store leaves memory once it is on disk, and comes back with its data', () => {
    let clock = 1_000_000;
    const stores = createStores({ maxInMemory: 2, idleMs: 1_000, realMode: false, now: () => clock });
    const a = stores.of('visitor-a');
    start(a, 'tarnwell'); // not saved yet: leaving memory has to save it
    const b = stores.of('visitor-b');
    start(b, 'larkstone');
    expect(stores.count()).toBe(2);

    // A third visitor while the first two were used a moment ago: nobody leaves, the limit gives way.
    clock += 500;
    stores.of('visitor-c');
    expect(stores.count()).toBe(3);
    expect(stores.of('visitor-a')).toBe(a);
    expect(fs.existsSync(stateFile('visitor-a'))).toBe(false);

    // Later, with C still in use, a fourth comes: A and B, unused for long enough, are saved and leave memory.
    clock += 5_000;
    const c = stores.of('visitor-c');
    stores.of('visitor-d');
    expect(stores.count()).toBe(2);
    expect(stores.of('visitor-c')).toBe(c);
    expect(fs.existsSync(stateFile('visitor-a'))).toBe(true);
    expect(fs.existsSync(stateFile('visitor-b'))).toBe(true);

    // A comes back: another object, the same data.
    clock += 5_000;
    const a2 = stores.of('visitor-a');
    expect(a2).not.toBe(a);
    expect(status(a2, 'tarnwell')).toBe('running');
    expect(status(a2, 'larkstone')).toBe('not-started');
    expect(status(stores.of('visitor-b'), 'larkstone')).toBe('running');
    expect(stores.count()).toBeLessThanOrEqual(2);
  });

  /** Run `fn` with console.error caught, and give back what was logged (the first argument of each call). */
  function logged(fn: () => void): string[] {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => void lines.push(String(args[0]));
    try {
      fn();
    } finally {
      console.error = original;
    }
    return lines;
  }
  const asideFiles = (id: string) => fs.readdirSync(path.join(dir, port)).filter((f) => f.startsWith(`${id}.json.unreadable-`));

  test('a saved file that is not valid is moved aside and kept, never written over', () => {
    for (const [id, text] of [
      ['visitor-broken', '{"version":1,"companies":[["tarnwell",'],
      ['visitor-other-version', JSON.stringify({ version: 2, companies: [], runs: [], slots: {} })],
      ['visitor-not-entries', JSON.stringify({ version: 1, companies: [1, 2], runs: [], slots: {} })],
    ] as const) {
      fs.mkdirSync(path.join(dir, port), { recursive: true });
      fs.writeFileSync(stateFile(id), text);
      const stores = createStores();
      let store!: ReturnType<typeof stores.of>;
      const lines = logged(() => (store = stores.of(id)));
      expect(lines.some((l) => l.includes('is not valid. It was moved to')), id).toBe(true);
      // The visitor starts from the starting data, and what the file held is still there for a person to read.
      expect(status(store, 'tarnwell'), id).toBe('not-started');
      expect(store.companies.size, id).toBe(20);
      expect(fs.existsSync(stateFile(id)), id).toBe(false);
      expect(asideFiles(id), id).toHaveLength(1);
      expect(fs.readFileSync(path.join(dir, port, asideFiles(id)[0]), 'utf8'), id).toBe(text);
      // Their next change is saved to a new file; the one moved aside is not touched.
      start(store, 'tarnwell');
      expect(store.save!(), id).toBe(true);
      expect(fs.readFileSync(path.join(dir, port, asideFiles(id)[0]), 'utf8'), id).toBe(text);
      expect(status(createStores().of(id), 'tarnwell'), id).toBe('running');
    }
  });

  test('a saved file that cannot be read stops the request, and is never replaced by the starting data', () => {
    // A good file first.
    const first = createStores();
    start(first.of('visitor-a'), 'tarnwell');
    expect(first.of('visitor-a').save!()).toBe(true);
    const file = stateFile('visitor-a');
    const good = fs.readFileSync(file, 'utf8');

    // The read fails: a folder stands where the file was (as a failing disk or a lock would make the read fail).
    fs.renameSync(file, `${file}.kept`);
    fs.mkdirSync(file);
    const stores = createStores({ maxInMemory: 1, idleMs: 0, realMode: false });
    expect(() => stores.of('visitor-a')).toThrow();
    expect(() => stores.use('visitor-a')).toThrow();
    expect(stores.count()).toBe(0);
    // Another visitor is not held up by it.
    expect(status(stores.of('visitor-b'), 'tarnwell')).toBe('not-started');

    // The read works again: the visitor has their data, as it was.
    fs.rmdirSync(file);
    fs.renameSync(`${file}.kept`, file);
    expect(status(stores.of('visitor-a'), 'tarnwell')).toBe('running');
    expect(fs.readFileSync(file, 'utf8')).toBe(good);
  });

  test('a store that cannot be saved stays in memory, and leaves no half-made file', () => {
    const stores = createStores({ maxInMemory: 1, idleMs: 0, realMode: false });
    const a = stores.of('visitor-a');
    start(a, 'tarnwell');
    // Saving A fails: a folder stands where its file should go.
    fs.mkdirSync(stateFile('visitor-a'), { recursive: true });
    const lines = logged(() => stores.of('visitor-b'));
    expect(lines.some((l) => l.startsWith('The data could not be saved to'))).toBe(true);
    expect(stores.count()).toBe(2);
    expect(stores.of('visitor-a')).toBe(a);
    expect(status(stores.of('visitor-a'), 'tarnwell')).toBe('running');
    expect(fs.readdirSync(path.join(dir, port)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    // Once it can be saved it leaves memory as usual.
    fs.rmdirSync(stateFile('visitor-a'));
    stores.of('visitor-c');
    expect(stores.count()).toBe(1);
    expect(status(stores.of('visitor-a'), 'tarnwell')).toBe('running');
  });

  test('a store with a request still being answered never leaves memory', () => {
    const stores = createStores({ maxInMemory: 1, idleMs: 0, realMode: false });
    const held = stores.use('visitor-a');
    start(held.store, 'tarnwell');
    stores.of('visitor-b');
    stores.of('visitor-c');
    // B left to make room for C; A is in the middle of a request and stayed, the same object.
    expect(stores.count()).toBe(2);
    expect(stores.of('visitor-a')).toBe(held.store);
    expect(fs.existsSync(stateFile('visitor-a'))).toBe(false);

    // The answer is out (done twice counts once): now A can leave, and is saved on the way.
    held.done();
    held.done();
    stores.of('visitor-d');
    expect(stores.count()).toBe(1);
    expect(fs.existsSync(stateFile('visitor-a'))).toBe(true);
    const back = stores.use('visitor-a');
    expect(back.store).not.toBe(held.store);
    expect(status(back.store, 'tarnwell')).toBe('running');
    // A second request of A while the first is still open: both have to end before A can leave.
    const second = stores.use('visitor-a');
    back.done();
    stores.of('visitor-e');
    expect(stores.of('visitor-a')).toBe(back.store);
    second.done();
    stores.of('visitor-f');
    stores.of('visitor-g');
    expect(stores.use('visitor-a').store).not.toBe(back.store);
  });

  test('in real mode no store leaves memory', () => {
    const stores = createStores({ maxInMemory: 1, idleMs: 0, realMode: true });
    const a = stores.of('visitor-a');
    stores.of('visitor-b');
    stores.of('visitor-c');
    expect(stores.count()).toBe(3);
    expect(stores.of('visitor-a')).toBe(a);
    expect(fs.existsSync(path.join(dir, port))).toBe(false);
  });
});
