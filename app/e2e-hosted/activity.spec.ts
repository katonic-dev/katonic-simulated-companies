// The Activity screen of a hosted copy (server/activity.ts, server/routes/activity.ts, src/pages/people/ActivityPage.tsx):
// how much each person uses the copy, for its owners. The figures are worked out from what each person keeps.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { atMicrosoft, resetInvited, signIn, signInApi, standIn, writeBlocked } from './helpers';
import { baseURL, LIMITS, PEOPLE } from './settings';
import { createActivity, figuresOf } from '../server/activity';
import { NOBODY_BLOCKED } from '../server/blocked';
import type { Limits } from '../server/limits';
import { createPeople } from '../server/people';
import { PERSIST, stateFile } from '../server/persist';
import { startRun, type StoredRun } from '../server/runs/engine';
import { userIdOf } from '../server/session';
import { createStores } from '../server/stores';
import type { ActivityAnswer, Company } from '../shared/types';

const { asha, ben, olga } = PEOPLE;

test.beforeEach(async () => {
  await standIn.clear();
  resetInvited();
  writeBlocked([]);
});

const asPerson = async (browser: Browser, who: { email: string; name: string }) => {
  const context = await browser.newContext({ baseURL });
  await signInApi(context.request, 'microsoft', atMicrosoft(who));
  return context;
};
const activity = async (ctx: APIRequestContext): Promise<ActivityAnswer> => {
  const r = await ctx.get('/api/activity');
  expect(r.status()).toBe(200);
  return r.json();
};
/** Two cases of Thornmere's first case set, run with the person's own agent, and waited for. */
async function runTwoCases(ctx: APIRequestContext): Promise<void> {
  expect((await ctx.post('/api/reset')).status()).toBe(204);
  expect((await ctx.post('/api/companies/thornmere/start')).status()).toBe(200);
  const { company } = await (await ctx.get('/api/companies/thornmere')).json();
  const set = company.cases[0].set as string;
  const cases = (company.cases as { id: string; set: string }[]).filter((c) => c.set === set).map((c) => c.id).slice(0, 2);
  expect(cases).toHaveLength(2);
  const started = await ctx.post('/api/runs', { data: { companyId: 'thornmere', caseIds: cases, agent: { kind: 'own' } } });
  expect(started.status(), await started.text()).toBeLessThan(300);
  const id = (await started.json()).id as string;
  await expect.poll(async () => (await (await ctx.get(`/api/runs/${id}`)).json()).run?.status, { timeout: 20_000 }).toBe('done');
}

test('the figures of a person count what they started, not what came with the app', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  const company = (more: Partial<Company>) => ({ id: 'c', name: 'C', status: 'not-started', ...more }) as Company;
  const run = (more: Partial<StoredRun>, statuses: string[]) =>
    ({ id: 'r', companyId: 'thornmere', companyName: 'Thornmere Mutual Insurance', agent: { kind: 'own' }, agentLabel: 'Your agent', createdAt: '2027-01-01T23:30:00Z', cases: statuses.map((status, i) => ({ id: `k${i}`, status })), ...more }) as unknown as StoredRun;
  const f = figuresOf(
    [
      // Runs from the start: nobody started it. The second one the person started.
      company({ id: 'thornmere', name: 'Thornmere Mutual Insurance', status: 'running' }),
      company({ id: 'wrenmoor', name: 'Wrenmoor Airways', status: 'running' }),
      company({ id: 'tarnwell', name: 'Tarnwell' }),
      // Two of their own, under names they typed; one of them is running.
      company({ id: 'own-1', name: 'Project Nightjar, do not share', own: true, startsFrom: 'wrenmoor', status: 'running' }),
      company({ id: 'own-2', name: 'Another secret name', own: true }),
    ],
    [
      run({ seeded: true }, ['pass', 'pass', 'fail']),
      run({}, ['pass', 'fail', 'none']),
      run({ createdAt: '2027-01-02T08:00:00Z', agent: { kind: 'template', templateId: 'broker-query' }, agentLabel: 'Broker Query, a template' } as Partial<StoredRun>, ['pass', 'pass']),
      run({ createdAt: '2027-01-02T09:00:00Z', companyId: 'own-1', companyName: 'Project Nightjar, do not share', agentLabel: 'The name of my agent' }, ['none']),
      run({ createdAt: '2027-01-02T09:30:00Z', companyId: 'own-2', companyName: 'Another secret name' }, ['pass']),
      run({ createdAt: '2027-01-02T09:40:00Z', companyId: 'gone', companyName: 'A name of a company they deleted' }, ['fail']),
    ],
    now,
    new Set(['thornmere']),
  );
  expect({ ...f, byDay: [...f.byDay], byCompany: [...f.byCompany], byAgent: [...f.byAgent] }).toEqual({
    ownCompanies: 2,
    started: 2,
    runs: 5,
    passed: 4,
    failed: 2,
    noResult: 2,
    lastRunAt: '2027-01-02T09:40:00.000Z',
    byDay: [['2027-01-01', 1], ['2027-01-02', 4]],
    // Never a name the person typed: a company of their own counts under the one it was started from.
    byCompany: [['Thornmere Mutual Insurance', 2], ['A company of their own, from Wrenmoor Airways', 1], ['A company of their own', 1], ['A company that is no longer there', 1]],
    byAgent: [['Their own agent', 4], ['Broker Query, a template', 1]],
  });
  expect(JSON.stringify([...f.byCompany, ...f.byAgent])).not.toMatch(/Nightjar|secret|deleted|name of my agent/);
  // Without the starting data to compare with, every running company counts as started.
  expect(figuresOf([company({ id: 'thornmere', status: 'running' })], [], now).started).toBe(1);
});

test.describe('where the figures come from', () => {
  // The saved files of this test, in a folder of their own beside the app's (server/persist.ts names it by the port).
  const PORT = 'activity-figures';
  const stateDir = path.resolve('.sicaya-state', PORT);
  let portBefore: string | undefined;
  test.beforeAll(() => {
    portBefore = process.env.SICAYA_PORT;
    process.env.SICAYA_PORT = PORT;
  });
  test.beforeEach(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  test.afterAll(() => {
    fs.rmSync(stateDir, { recursive: true, force: true });
    if (portBefore === undefined) delete process.env.SICAYA_PORT;
    else process.env.SICAYA_PORT = portBefore;
  });

  test('from the saved file of a person who is not at work, read again only when it changed; from memory when they are', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const id = userIdOf(asha.email);
    const list = new Set<string>([asha.email, ben.email]);
    const people = createPeople({ invited: { has: (a) => list.has(a), count: () => list.size, addresses: () => [...list] }, blocked: NOBODY_BLOCKED, owners: [olga.email], keepDays: 30, forgetData: () => true, file: null, log: () => {} });
    const limits = { companies: 2, runs: 3, dataMb: 20 } as Limits;
    // An hour on, so every case of a run started now has ended.
    const later = () => Date.now() + 60 * 60 * 1000;
    const twoCases = (store: { companies: Map<string, Company> }) => store.companies.get('thornmere')!.cases!.slice(0, 2).map((c) => c.id);

    // The person works, and what they did is written.
    const atWork = createStores({ realMode: false });
    let held = atWork.use(id);
    held.store.companies.get('wrenmoor')!.status = 'running';
    startRun(held.store, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: twoCases(held.store) });
    expect(held.keep()).toBe('saved');
    held.done();

    // The copy as it is after a restart: nobody's data is in memory.
    const fresh = createStores({ realMode: false });
    let reads = 0;
    const read = fs.readFileSync;
    const activity = createActivity({ people, limits, peek: (userId) => fresh.peek(userId), runningAtStart: () => new Set(['thornmere']), uninvited: () => 3, now: later });
    const counting = <T>(fn: () => T): T => {
      // Counts how often the person's file is read whole.
      fs.readFileSync = ((...args: Parameters<typeof read>) => {
        if (String(args[0]) === stateFile(id)) reads++;
        return read(...args);
      }) as typeof read;
      try {
        return fn();
      } finally {
        fs.readFileSync = read;
      }
    };
    const first = counting(() => activity.answer(olga.email));
    const person = first.people.find((p) => p.address === asha.email)!;
    // No sign-in of theirs was recorded, but they keep data here: they have been in.
    expect(person).toMatchObject({ runs: 1, started: 1, ownCompanies: 0, status: 'signed-in', signIns: 0 });
    expect(person.passed + person.failed + person.noResult).toBe(2);
    expect(person.dataMb).toBeGreaterThan(0);
    expect(person.dataMb).toBeLessThan(20);
    expect(person.lastActive).toBeTruthy();
    expect(first.totals).toMatchObject({ mayIn: 3, active: 1, runs: 1, runsLately: 1 });
    expect(first.topCompanies).toEqual([{ name: 'Thornmere Mutual Insurance', runs: 1 }]);
    expect(first.uninvited).toBe(3);
    // A person who keeps nothing here: nothing, and no size.
    expect(first.people.find((p) => p.address === ben.email)).toMatchObject({ runs: 0, started: 0 });
    expect(first.people.find((p) => p.address === ben.email)?.dataMb).toBeUndefined();
    expect(reads).toBe(1);
    // Looking at the figures brought nobody's data into memory.
    expect(fresh.count()).toBe(0);
    // Asked again, the file was not read again.
    counting(() => activity.answer(olga.email));
    expect(reads).toBe(1);

    // The person works on: the file changes, and the figures follow.
    held = atWork.use(id);
    startRun(held.store, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: twoCases(held.store) });
    expect(held.keep()).toBe('saved');
    held.done();
    const second = counting(() => activity.answer(olga.email));
    expect(second.people.find((p) => p.address === asha.email)?.runs).toBe(2);
    expect(reads).toBe(2);

    // At work on this copy: the figures are those of memory, with a run that is not written yet.
    held = fresh.use(id);
    startRun(held.store, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: twoCases(held.store) });
    const third = counting(() => activity.answer(olga.email));
    held.done();
    expect(third.people.find((p) => p.address === asha.email)?.runs).toBe(3);
    expect(reads).toBe(2);

    // A file that is not valid saved data gives no figures, and is left as it is.
    fs.writeFileSync(stateFile(userIdOf(ben.email)), '{ not json');
    const fourth = activity.answer(olga.email);
    expect(fourth.people.find((p) => p.address === ben.email)).toMatchObject({ runs: 0 });
    expect(fs.readFileSync(stateFile(userIdOf(ben.email)), 'utf8')).toBe('{ not json');
  });

  test('while a run of a person is still going their file is read at every look, so the counts follow the clock', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const id = userIdOf(asha.email);
    const list = new Set<string>([asha.email]);
    const people = createPeople({ invited: { has: (a) => list.has(a), count: () => list.size, addresses: () => [...list] }, blocked: NOBODY_BLOCKED, owners: [olga.email], keepDays: 30, forgetData: () => true, file: null, log: () => {} });
    let clock = Date.now();
    const atWork = createStores({ realMode: false });
    const held = atWork.use(id);
    const cases = held.store.companies.get('thornmere')!.cases!.slice(0, 2).map((c) => c.id);
    startRun(held.store, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: cases }, clock);
    expect(held.keep()).toBe('saved');
    held.done();

    // A copy that does not have the person in memory, as after they were away for a minute.
    const fresh = createStores({ realMode: false });
    const activity = createActivity({ people, limits: { companies: 2, runs: 3, dataMb: 20 } as Limits, peek: (userId) => fresh.peek(userId), now: () => clock });
    let reads = 0;
    const read = fs.readFileSync;
    fs.readFileSync = ((...args: Parameters<typeof read>) => {
      if (String(args[0]) === stateFile(id)) reads++;
      return read(...args);
    }) as typeof read;
    try {
      const ended = () => {
        const person = activity.answer(olga.email).people.find((p) => p.address === asha.email)!;
        expect(person.runs).toBe(1);
        return person.passed + person.failed + person.noResult;
      };
      // Just started: no case has ended.
      expect(ended()).toBe(0);
      expect(reads).toBe(1);
      // An hour on, the same file: both cases ended.
      clock += 60 * 60 * 1000;
      expect(ended()).toBe(2);
      expect(reads).toBe(2);
      // Nothing moves any more: the file is not read again.
      expect(ended()).toBe(2);
      expect(reads).toBe(2);
    } finally {
      fs.readFileSync = read;
    }
  });
});

test('sign-ins are counted, and a person seen before they were counted has signed in once at the least', () => {
  let clock = Date.parse('2027-01-02T09:00:00Z');
  const list = new Set<string>([asha.email]);
  const people = createPeople({ invited: { has: (a) => list.has(a), count: () => list.size, addresses: () => [...list] }, blocked: NOBODY_BLOCKED, owners: [olga.email], keepDays: 30, forgetData: () => true, file: null, now: () => clock, log: () => {} });
  const row = () => people.list(olga.email).find((p) => p.address === asha.email);
  expect(row()?.signIns).toBeUndefined();
  people.signedIn(asha.email, 'Asha Rao');
  clock += 60_000;
  people.signedIn(asha.email, 'Asha Rao');
  expect(row()).toMatchObject({ signIns: 2, firstSeen: '2027-01-02T09:00:00.000Z', lastSeen: '2027-01-02T09:01:00.000Z' });
});

test('the activity is for owners: to a member, and to nobody, it is not there', async ({ browser, request }) => {
  expect((await request.get('/api/activity')).status()).toBe(401);
  const member = await asPerson(browser, asha);
  expect((await member.request.get('/api/activity')).status()).toBe(404);
  await member.close();
});

test('an owner sees what each person keeps: their runs, how the cases ended, and how close they are to the limits', async ({ browser }) => {
  const owner = await asPerson(browser, olga);
  const member = await asPerson(browser, asha);
  try {
    await runTwoCases(member.request);
    // Thornmere runs from the start; Wrenmoor the person starts.
    expect((await member.request.post('/api/companies/wrenmoor/start')).status()).toBe(200);
    const seen = await activity(owner.request);
    expect(seen.limits).toMatchObject({ companies: LIMITS.companies, runs: LIMITS.runs });
    expect(seen.activeDays).toBe(7);
    expect(seen.days).toHaveLength(14);
    const today = new Date().toISOString().slice(0, 10);
    expect(seen.days[13].day).toBe(today);

    const person = seen.people.find((p) => p.address === asha.email);
    expect(person).toMatchObject({ role: 'member', status: 'signed-in', name: asha.name, runs: 1, ownCompanies: 0 });
    expect(person!.passed + person!.failed + person!.noResult).toBe(2);
    expect(person!.signIns).toBeGreaterThanOrEqual(1);
    expect(person!.started).toBe(1);
    expect(seen.people.find((p) => p.address === olga.email)?.started).toBe(0);
    expect(person!.lastActive!.slice(0, 10)).toBe(today);
    // The busiest person comes first; the owner, who ran nothing, keeps no run.
    expect(seen.people[0].runs).toBeGreaterThanOrEqual(1);
    expect(seen.people.find((p) => p.address === olga.email)).toMatchObject({ role: 'owner', you: true, runs: 0 });
    // A person who never came: nothing, and never active.
    const away = seen.people.find((p) => p.address === ben.email);
    if (away && away.signIns === 0) expect(away).toMatchObject({ runs: 0, passed: 0, failed: 0, noResult: 0 });

    // The whole copy: the runs of everybody, none of those that came with the app.
    const all = seen.people.reduce((n, p) => n + p.runs, 0);
    expect(seen.totals.runs).toBe(all);
    expect(seen.totals.runsLately).toBeGreaterThanOrEqual(1);
    expect(seen.totals.active).toBeGreaterThanOrEqual(2);
    expect(seen.days[13].runs).toBeGreaterThanOrEqual(1);
    expect(seen.topCompanies[0]).toMatchObject({ name: 'Thornmere Mutual Insurance' });
    expect(seen.topAgents.map((a) => a.name)).toContain('Their own agent');

    // "Start again" takes the person's runs away, and the figures follow.
    expect((await member.request.post('/api/reset')).status()).toBe(204);
    expect((await activity(owner.request)).people.find((p) => p.address === asha.email)?.runs).toBe(0);
  } finally {
    await member.request.post('/api/reset').catch(() => undefined);
    await member.close();
    await owner.close();
  }
});

test('the Activity screen: the copy in numbers, the runs of the last days, and each person', async ({ page, browser }) => {
  const problems: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && problems.push(m.text())));
  const member = await asPerson(browser, asha);
  try {
    await runTwoCases(member.request);
    // The sign-in page of a copy with owners says what they can see, before a person signs in.
    await page.goto('/sign-in');
    await expect(page.getByText('The owners of this copy can see when you sign in and what you do here. They do not see what your companies or runs hold.')).toBeVisible();

    await signIn(page, 'microsoft', atMicrosoft(olga));
    await expect(page).toHaveURL(/\/companies$/);
    const menu = page.getByRole('navigation', { name: 'Main' });
    await expect(menu.getByRole('link')).toHaveText(['Companies', 'Agent templates', 'Runs', 'People', 'Activity']);
    await menu.getByRole('link', { name: 'Activity' }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Activity' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Activity' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('The figures are counts: nothing of what a person\'s companies or runs hold is shown here.')).toBeVisible();
    for (const label of ['May sign in', 'Signed up', 'Active in the last 7 days', 'Runs in the last 7 days']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { level: 2, name: /Runs started each day/ })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Runs started on each of the last 14 days' }).getByRole('listitem')).toHaveCount(14);

    const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: asha.email }) });
    await expect(row).toContainText(asha.name);
    await expect(row).toContainText(`1 of ${LIMITS.runs}`);
    await expect(row).toContainText(`0 of ${LIMITS.companies} of their own`);
    // Thornmere runs from the start, so nobody "started" it.
    await expect(row).not.toContainText('they started');
    await expect(row).toContainText('no result');
    await expect(page.getByRole('heading', { level: 2, name: 'Most used companies' })).toBeVisible();
    await expect(page.getByText('Thornmere Mutual Insurance').first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Most used agents' })).toBeVisible();
    await expect(page.getByText('Their own agent', { exact: true })).toBeVisible();
    expect(problems).toEqual([]);
  } finally {
    await member.request.post('/api/reset').catch(() => undefined);
    await member.close();
  }
});

test('a member has no Activity in the menu, and the page says there is nothing there', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Activity' })).toHaveCount(0);
  await page.goto('/activity');
  await expect(page.getByRole('heading', { level: 1, name: 'There is no page here' })).toBeVisible();
});
