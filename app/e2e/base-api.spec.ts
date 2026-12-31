// The repaired base, back end: sessions, body errors, run checks, templates, the product filter, the run engine.
import { expect, test } from '@playwright/test';
import { resetData } from './helpers';
import { listRuns, startRun, stopRun, viewRun, type StoredRun } from '../server/runs/engine';
import { deepMerge, type Store } from '../server/store';
import { toRow } from '../server/routes/companies';
import type { Company, Template } from '../shared/types';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('a cookie with broken percent-encoding counts as signed out, and signing in still works', async ({ playwright, baseURL }) => {
  const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { cookie: 'sicaya_session=%zz' } });
  expect((await ctx.get('/api/companies')).status()).toBe(401);
  expect((await ctx.post('/api/session/demo')).status()).toBe(200);
  await ctx.dispose();
});

test('a body too large answers 413, an unknown charset 415, each with a sentence', async ({ request }) => {
  const big = await request.post('/api/session', { data: JSON.stringify({ email: 'x'.repeat(1_100_000) }), headers: { 'content-type': 'application/json' } });
  expect(big.status()).toBe(413);
  expect(await big.json()).toEqual({ error: 'The request is too large.' });
  const charset = await request.post('/api/session', { data: '{}', headers: { 'content-type': 'application/json; charset=latin-9' } });
  expect(charset.status()).toBe(415);
  expect(await charset.json()).toEqual({ error: 'The request is not in a form the server reads.' });
});

test('POST /api/runs refuses bad input with 400', async ({ request }) => {
  const post = (data?: unknown) => request.post('/api/runs', data === undefined ? {} : { data });
  const err = async (data: unknown, status: number, error: string) => {
    const r = await post(data);
    expect(r.status(), JSON.stringify(data)).toBe(status);
    expect((await r.json()).error).toBe(error);
  };
  expect((await request.post('/api/runs')).status()).toBe(400);
  await err({ companyId: 5 }, 400, 'Choose a company.');
  await err([1, 2], 400, 'Choose a company.');
  await err({ companyId: 'no-such' }, 404, 'There is no such company.');
  const own = { companyId: 'thornmere', agent: { kind: 'own' } };
  await err({ ...own, caseIds: ['c1', 'c1'] }, 400, 'Choose each case only once.');
  await err({ ...own, caseIds: ['c1'], runsPerCase: 2.5 }, 400, 'Each case runs once in this demo build.');
  await err({ ...own, caseIds: ['c1'], agent: { kind: 'template', templateId: 'no-such' } }, 400, 'There is no such template.');
});

test('templates: the list, one template, and 404', async ({ request }) => {
  const list = await (await request.get('/api/templates')).json();
  expect(list.templates.length).toBe(31);
  const one = await (await request.get('/api/templates/broker-query')).json();
  expect(one.template).toMatchObject({ name: 'Broker Query', pack: 'Insurance', kind: 'Chat', cases: 11, companyId: 'thornmere' });
  expect((await request.get('/api/templates/no-such')).status()).toBe(404);
});

test('GET /api/companies?product= keeps only the companies that carry the product', async ({ request }) => {
  const all = await (await request.get('/api/companies')).json();
  expect(all.companies.length).toBe(19);
  const none = await (await request.get('/api/companies?product=no-such-product')).json();
  expect(none.companies).toEqual([]);
});

test('a company that is not started can be started', async ({ request }) => {
  const r = await (await request.post('/api/companies/meridian/start')).json();
  expect(r.company.status).toBe('running');
});

// The engine alone, on a store of its own.
function memorySlot(): Store['slot'] {
  const slots = new Map<string, unknown>();
  return <T,>(key: string, init: () => T) => ({
    get: () => (slots.has(key) ? (slots.get(key) as T) : (slots.set(key, init()), slots.get(key) as T)),
    set: (v: T) => void slots.set(key, v),
  });
}
function fakeStore(runs: StoredRun[] = []): Store {
  const company = {
    id: 'co', name: 'Co', whatItIs: '', systems: 0, operations: 0, packs: [], status: 'running', industry: null, simulated: true, catalogFolder: null,
    cases: [{ id: 'c1', ref: null, checks: 'one' }, { id: 'c2', ref: null, checks: 'two' }],
  } as Company;
  return {
    users: [], companies: new Map([['co', company]]), runs: new Map(runs.map((r) => [r.id, r])),
    templates: new Map<string, Template>(), slot: memorySlot(), reset() {},
  };
}

test('engine: a seeded run frozen part way can be stopped', () => {
  const seeded: StoredRun = {
    id: 'frozen', companyId: 'co', companyName: 'Co', agent: { kind: 'own' }, title: 't', agentLabel: 'a', ranOn: 'r', model: 'm', runsPerCase: 1,
    createdAt: '2026-11-26T10:00:00.000Z', seeded: true,
    cases: [
      { caseId: 'c1', no: 1, ref: null, checks: 'one', status: 'pass', outcome: { verdict: 'pass', calls: 1, modelCalls: 1, tookSeconds: 1 } },
      { caseId: 'c2', no: 2, ref: null, checks: 'two', status: 'running' },
    ],
  };
  const store = fakeStore([seeded]);
  expect(viewRun(store.runs.get('frozen')!).status).toBe('running');
  const stopped = viewRun(stopRun(store, 'frozen'));
  expect(stopped.status).toBe('stopped');
  expect(stopped.cases.map((c) => c.status)).toEqual(['pass', 'stopped']);
});

test('engine: runs started in the same millisecond list newest first', () => {
  const store = fakeStore();
  const now = Date.parse('2026-12-01T00:00:00Z');
  const a = startRun(store, { companyId: 'co', caseIds: ['c1'], agent: { kind: 'own' } }, now);
  const b = startRun(store, { companyId: 'co', caseIds: ['c2'], agent: { kind: 'own' } }, now);
  expect(listRuns(store, now).map((r) => r.id)).toEqual([b.id, a.id]);
});

test('deepMerge: objects merge, arrays and values are replaced', () => {
  expect(deepMerge({ a: { x: 1, y: [1] }, b: 1 }, { a: { y: [2], z: 3 } })).toEqual({ a: { x: 1, y: [2], z: 3 }, b: 1 });
});

test('thornmere holds the 11 Broker Query cases of screen 3 under the id scheme, and a run of them starts', async ({ request }) => {
  const { company } = await (await request.get('/api/companies/thornmere')).json();
  const bq = company.cases.filter((c: { set: string }) => c.set === 'broker-query');
  expect(bq.map((c: { id: string }) => c.id)).toEqual([
    'broker-query-1', 'bq-7601', 'bq-7602', 'bq-7603', 'bq-7608', 'bq-7604', 'bq-7605', 'bq-7606', 'bq-7607', 'broker-query-10', 'broker-query-11',
  ]);
  expect(bq.map((c: { ref: string | null }) => c.ref)).toEqual([
    null, 'BQ-7601', 'BQ-7602', 'BQ-7603', 'BQ-7608', 'BQ-7604', 'BQ-7605', 'BQ-7606', 'BQ-7607', null, null,
  ]);
  const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'template', templateId: 'broker-query' } } });
  expect(r.status()).toBe(201);
  expect((await r.json()).id).toMatch(/^run-\d{4}-\d{2}-\d{2}-\d+$/);
});

test('runs: a template must be built for the company, and an own agent drops any templateId', () => {
  const store = fakeStore();
  store.templates.set('t-other', { id: 't-other', name: 'T', pack: 'P', packId: 'p', area: '', whatItDoes: '', kind: 'Chat', cases: 1, companyId: 'elsewhere' });
  store.templates.set('t-co', { id: 't-co', name: 'T', pack: 'P', packId: 'p', area: '', whatItDoes: '', kind: 'Chat', cases: 1, companyId: 'co' });
  expect(() => startRun(store, { companyId: 'co', caseIds: ['c1'], agent: { kind: 'template', templateId: 't-other' } })).toThrow(
    'This template is not built for this company.',
  );
  expect(startRun(store, { companyId: 'co', caseIds: ['c1'], agent: { kind: 'template', templateId: 't-co' } }).agent).toEqual({ kind: 'template', templateId: 't-co' });
  expect(startRun(store, { companyId: 'co', caseIds: ['c1'], agent: { kind: 'own', templateId: 't-co' } }).agent).toEqual({ kind: 'own' });
});

test('the companies list passes products and namedSystems when a company has them', () => {
  const base = { id: 'co', name: 'Co', whatItIs: '', systems: 0, operations: 0, packs: [], status: 'running', industry: null, simulated: true, catalogFolder: null } as Company;
  expect(toRow(base)).not.toHaveProperty('products');
  const namedSystems = [{ systems: ['support'], products: ['zendesk'] }];
  const row = toRow({ ...base, products: ['zendesk'], namedSystems, secret: 1 });
  expect(row).toMatchObject({ products: ['zendesk'], namedSystems });
  expect(row).not.toHaveProperty('secret');
});

test('a quiet read answers an expected miss as 200 with the real status in a header; a plain read keeps the status', async ({ request }) => {
  expect((await request.get('/api/companies/nope')).status()).toBe(404);
  const quiet = await request.get('/api/companies/nope', { headers: { 'X-Sicaya-Quiet': '1' } });
  expect(quiet.status()).toBe(200);
  expect(quiet.headers()['x-sicaya-status']).toBe('404');
  expect((await quiet.json()).error).toBeTruthy();
  const bad = await request.get('/api/compare?a=&case=', { headers: { 'X-Sicaya-Quiet': '1' } });
  expect([bad.status(), bad.headers()['x-sicaya-status']]).toEqual([200, '400']);
  const found = await request.get('/api/companies/thornmere', { headers: { 'X-Sicaya-Quiet': '1' } });
  expect([found.status(), found.headers()['x-sicaya-status']]).toEqual([200, undefined]);
  // A change is quiet only for the expected refusals the server lists: a company name already taken (400)...
  const taken = { name: 'Thornmere Mutual Insurance' };
  const loud = await request.post('/api/companies', { data: taken });
  expect(loud.status()).toBe(400);
  const soft = await request.post('/api/companies', { data: taken, headers: { 'X-Sicaya-Quiet': '1' } });
  expect([soft.status(), soft.headers()['x-sicaya-status']]).toEqual([200, '400']);
  expect((await soft.json()).error).toBe('There is already a company with this name. Give it another name.');
  // ...and a wrong password at sign in (401), which leaves the session as it was.
  const wrong = { email: 'nobody@example.com', password: 'wrong' };
  expect((await request.post('/api/session', { data: wrong })).status()).toBe(401);
  const softWrong = await request.post('/api/session', { data: wrong, headers: { 'X-Sicaya-Quiet': '1' } });
  expect([softWrong.status(), softWrong.headers()['x-sicaya-status']]).toEqual([200, '401']);
  expect((await softWrong.json()).error).toBe('The email or the password is not right.');
  expect(((await (await request.get('/api/session')).json()) as { user: unknown }).user).toBeTruthy();
  // Any other change is never quiet, and signed out stays 401.
  expect((await request.post('/api/companies/nope/reset', { headers: { 'X-Sicaya-Quiet': '1' } })).status()).toBe(404);
  const out = await request.delete('/api/session');
  expect(out.status()).toBe(204);
  expect((await request.get('/api/companies/nope', { headers: { 'X-Sicaya-Quiet': '1' } })).status()).toBe(401);
});
