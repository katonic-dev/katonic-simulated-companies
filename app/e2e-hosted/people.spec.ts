// The People screen of a hosted copy (server/people.ts, server/routes/people.ts, src/pages/people/PeoplePage.tsx): the
// owners, named in the settings of the copy, invite, remove and block people in the app. First the part on its own,
// without a page; then the routes; then the screen.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { atMicrosoft, noteOf, resetInvited, signIn, signInApi, standIn, whoAmI, writeBlocked } from './helpers';
import { baseURL, PEOPLE } from './settings';
import { NOBODY_BLOCKED } from '../server/blocked';
import { hostedOf } from '../server/hosted';
import { createPeople, type PeopleOptions } from '../server/people';
import { userIdOf } from '../server/session';
import type { PeopleAnswer } from '../shared/types';

const { asha, ben, olga, mallory, noor, pia } = PEOPLE;

test.beforeEach(async () => {
  await standIn.clear();
  resetInvited();
  writeBlocked([]);
});

// ------------------------------------------------------------------------------------------------ the part itself

const DAY = 24 * 60 * 60 * 1000;
/** The people of a copy whose invitation list names asha and ben, and whose one owner is olga. */
function made(more: Partial<PeopleOptions> = {}) {
  const list = new Set<string>([asha.email, ben.email]);
  const forgotten: string[] = [];
  let clock = Date.parse('2027-01-02T09:00:00Z');
  const people = createPeople({
    invited: { has: (a) => list.has(a), count: () => list.size, addresses: () => [...list] },
    blocked: NOBODY_BLOCKED,
    owners: [olga.email],
    keepDays: 30,
    forgetData: (id) => {
      forgotten.push(id);
      return true;
    },
    file: null,
    now: () => clock,
    log: () => {},
    ...more,
  });
  return { people, list, forgotten, pass: (ms: number) => (clock += ms) };
}
const statusOf = (rows: PeopleAnswer['people'], address: string) => rows.find((p) => p.address === address)?.status;

test('the settings name the owners, and how long the data of a removed person is kept', () => {
  const GOOD = {
    SICAYA_HOSTED: '1',
    SICAYA_PUBLIC_URL: 'https://app.example.com',
    SICAYA_SESSION_SECRET: 'a-secret-of-this-test-only-0123456789abcdef',
    SICAYA_INVITED_FILE: '/etc/sicaya/invited.txt',
    SICAYA_GITHUB_CLIENT_ID: 'id',
    SICAYA_GITHUB_CLIENT_SECRET: 'secret',
  };
  expect(hostedOf(GOOD)?.owners).toEqual([]);
  expect(hostedOf(GOOD)?.removedKeepDays).toBe(30);
  const set = hostedOf({ ...GOOD, SICAYA_OWNERS: ' Olga.Petrov@northwind.example, asha.rao@northwind.example olga.petrov@northwind.example ', SICAYA_REMOVED_KEEP_DAYS: '7' });
  expect(set?.owners).toEqual([olga.email, asha.email]);
  expect(set?.removedKeepDays).toBe(7);
  expect(() => hostedOf({ ...GOOD, SICAYA_OWNERS: 'olga' })).toThrow('SICAYA_OWNERS holds "olga", which is not a plain email address.');
  for (const days of ['0', '366', '1.5', 'a month']) {
    expect(() => hostedOf({ ...GOOD, SICAYA_REMOVED_KEEP_DAYS: days }), days).toThrow('SICAYA_REMOVED_KEEP_DAYS is');
  }
  // Without the switch the settings of a hosted copy stop the app, and these two are among them.
  expect(() => hostedOf({ SICAYA_OWNERS: olga.email })).toThrow('SICAYA_OWNERS');
});

test('what the owners do is laid over the two lists: invite, remove, invite again, block, unblock', () => {
  const { people } = made();
  const { invited, blocked } = people;
  // As it starts: the list, and the owner, who is on no list.
  expect([asha.email, ben.email, olga.email, noor.email].map((a) => invited.has(a))).toEqual([true, true, true, false]);
  expect(people.isOwner(olga.email)).toBe(true);
  expect(people.isOwnerUser({ id: userIdOf(olga.email), name: 'Olga', email: olga.email })).toBe(true);
  // An owner's address in a session that is not the invited one of that address is not an owner.
  expect(people.isOwnerUser({ id: 'g-0123456789abcdef0123456789abcdef', name: 'Olga', email: olga.email })).toBe(false);
  expect(people.isOwnerUser({ id: userIdOf(asha.email), name: 'Asha', email: asha.email })).toBe(false);

  // Invite: a person the list does not name.
  expect(people.invite(` ${noor.email.toUpperCase()} `, olga.email)).toBe(`${noor.email} is invited.`);
  expect(invited.has(noor.email)).toBe(true);
  expect(invited.addresses().sort()).toEqual([asha.email, ben.email, noor.email, olga.email].sort());
  expect(() => people.invite(noor.email, olga.email)).toThrow('is invited already');
  expect(() => people.invite(asha.email, olga.email)).toThrow('is invited already');
  expect(() => people.invite(olga.email, olga.email)).toThrow('is an owner of this copy and can sign in already');
  for (const bad of ['', 'noor', 'a b@example.com', 'n\u00f6or@example.com', 42, null, undefined]) {
    expect(() => people.invite(bad, olga.email), String(bad)).toThrow('That is not an email address the app can take.');
  }

  // Remove: a person invited here, and a person the list names.
  people.remove(noor.email, olga.email);
  people.remove(ben.email, olga.email);
  expect([noor.email, ben.email].map((a) => invited.has(a))).toEqual([false, false]);
  expect(() => people.remove(ben.email, olga.email)).toThrow('is not invited');
  expect(() => people.remove(olga.email, olga.email)).toThrow('is an owner of this copy and cannot be removed here');
  expect(statusOf(people.list(olga.email), ben.email)).toBe('removed');
  // Invite again: both are back.
  expect(people.invite(ben.email, olga.email)).toBe(`${ben.email} is invited again, with the data they had.`);
  people.invite(noor.email, olga.email);
  expect([noor.email, ben.email].map((a) => invited.has(a))).toEqual([true, true]);

  // Block, which the whole app reads as its block list; and unblock.
  people.block(mallory.email, olga.email);
  people.block(asha.email, olga.email);
  expect([mallory.email, asha.email, ben.email].map((a) => blocked.address(a))).toEqual([true, true, false]);
  expect(() => people.block(asha.email, olga.email)).toThrow('is blocked already');
  expect(() => people.block(olga.email, olga.email)).toThrow('cannot be blocked here');
  expect(() => people.invite(mallory.email, olga.email)).toThrow('is blocked. Unblock it first.');
  people.unblock(asha.email, olga.email);
  expect(blocked.address(asha.email)).toBe(false);
  expect(() => people.unblock(asha.email, olga.email)).toThrow('is not blocked');

  // The screen: owners first, then by address; what can be done with each.
  const rows = people.list(olga.email);
  expect(rows.map((p) => [p.address, p.role, p.status, p.can.join(' ')])).toEqual([
    [olga.email, 'owner', 'invited', ''],
    [asha.email, 'member', 'invited', 'remove block'],
    [ben.email, 'member', 'invited', 'remove block'],
    [mallory.email, 'member', 'blocked', 'unblock'],
    [noor.email, 'member', 'invited', 'remove block'],
  ]);
  expect(rows[0].you).toBe(true);
  expect(rows.find((p) => p.address === noor.email)).toMatchObject({ from: 'app', by: olga.email });
  expect(rows.find((p) => p.address === asha.email)?.from).toBe('list');

  // A sign-in is kept: first and last, and the name the service gave.
  people.signedIn(asha.email, 'Asha Rao');
  expect(people.list(olga.email).find((p) => p.address === asha.email)).toMatchObject({ status: 'signed-in', name: 'Asha Rao', firstSeen: '2027-01-02T09:00:00.000Z' });
});

test('the block list in the settings of the copy still counts, and is not changed from the screen', () => {
  const { people } = made({ blocked: { address: (a) => a === ben.email, account: (n) => n === '4242', count: () => 2 } });
  expect(people.blocked.address(ben.email)).toBe(true);
  expect(people.blocked.account('4242')).toBe(true);
  expect(people.list(olga.email).find((p) => p.address === ben.email)).toMatchObject({ status: 'blocked', locked: true, can: [] });
  expect(() => people.unblock(ben.email, olga.email)).toThrow('is on the block list in the settings of this copy');
  expect(() => people.invite(ben.email, olga.email)).toThrow('is on the block list in the settings of this copy');
});

test('the data of a removed person is deleted once it was kept for the set time, and not before', () => {
  const { people, forgotten, pass } = made();
  people.invite(noor.email, olga.email);
  people.remove(noor.email, olga.email);
  pass(29 * DAY);
  expect(people.list(olga.email).find((p) => p.address === noor.email)).toMatchObject({ status: 'removed', dataUntil: '2027-02-01T09:00:00.000Z' });
  expect(forgotten).toEqual([]);
  // Invited again inside the time: nothing is ever deleted.
  people.invite(noor.email, olga.email);
  pass(40 * DAY);
  people.list(olga.email);
  expect(forgotten).toEqual([]);

  // Removed, and the time passes: the data goes, once, whoever asks the app for something.
  people.remove(noor.email, olga.email);
  pass(30 * DAY + 2 * 60 * 60 * 1000);
  expect(people.invited.has(asha.email)).toBe(true);
  expect(forgotten).toEqual([userIdOf(noor.email)]);
  const row = people.list(olga.email).find((p) => p.address === noor.email);
  expect(row?.dataGone).toBeTruthy();
  expect(row?.dataUntil).toBeUndefined();
  pass(5 * DAY);
  people.list(olga.email);
  expect(forgotten).toHaveLength(1);
  expect(people.invite(noor.email, olga.email)).toBe(`${noor.email} is invited again. Their earlier data was deleted, so they start anew.`);

  // Data that is in use at that moment is left, and tried again.
  let busy = true;
  const second = made({ forgetData: () => !busy });
  second.people.remove(ben.email, olga.email);
  second.pass(31 * DAY);
  expect(second.people.list(olga.email).find((p) => p.address === ben.email)?.dataGone).toBeUndefined();
  busy = false;
  expect(second.people.list(olga.email).find((p) => p.address === ben.email)?.dataGone).toBeTruthy();
});

test('a copy that stopped between marking a person and deleting their data deletes it at the first look after the next start', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-people-'));
  const file = path.join(dir, 'state', '_people.json');
  try {
    // The copy stops at the worst moment: the person is marked in the file, and their data is still there.
    const first = made({
      file,
      forgetData: () => {
        throw new Error('the copy stops here');
      },
    });
    first.people.remove(ben.email, olga.email);
    first.pass(31 * DAY);
    expect(() => first.people.list(olga.email)).toThrow('the copy stops here');
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).removed[ben.email].dataGone).toBeTruthy();

    // The next start: the data goes at the first look, whoever asks the app for something, and once.
    const second = made({ file });
    expect(second.forgotten).toEqual([]);
    expect(second.people.invited.has(asha.email)).toBe(true);
    expect(second.forgotten).toEqual([userIdOf(ben.email)]);
    second.pass(2 * 60 * 60 * 1000);
    second.people.list(olga.email);
    expect(second.forgotten).toHaveLength(1);

    // It cannot be deleted at that look (in use, or the record of the copy could not be rewritten): the mark comes
    // off, and the person is due again at the next look.
    let stuck = true;
    const third = made({ file, forgetData: () => !stuck });
    third.pass(31 * DAY);
    expect(third.people.list(olga.email).find((p) => p.address === ben.email)?.dataGone).toBeUndefined();
    stuck = false;
    expect(third.people.list(olga.email).find((p) => p.address === ben.email)?.dataGone).toBeTruthy();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('what the owners did is kept in a file, and a file that is not right stops the copy', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-people-'));
  const file = path.join(dir, 'state', '_people.json');
  try {
    const first = made({ file });
    first.people.invite(noor.email, olga.email);
    first.people.remove(ben.email, olga.email);
    first.people.block(mallory.email, olga.email);
    first.people.signedIn(asha.email, 'Asha Rao');
    expect(fs.readdirSync(path.dirname(file))).toEqual(['_people.json']);

    // Another start of the copy reads it.
    const again = made({ file }).people;
    expect([noor.email, ben.email, asha.email].map((a) => again.invited.has(a))).toEqual([true, false, true]);
    expect(again.blocked.address(mallory.email)).toBe(true);
    expect(again.list(olga.email).find((p) => p.address === asha.email)?.name).toBe('Asha Rao');

    // A change that cannot be written is not made, and the owner is told.
    fs.rmSync(file);
    fs.mkdirSync(file);
    expect(() => again.remove(asha.email, olga.email)).toThrow('The change could not be saved, so it was not made.');
    expect(again.invited.has(asha.email)).toBe(true);
    // A sign-in is never stopped by it.
    again.signedIn(noor.email, 'Noor Haddad');
    fs.rmdirSync(file);

    for (const text of ['{', '[]', '{"version":2}', '{"version":1,"added":{},"removed":[],"blocked":{}}', '{"version":1,"added":{"not an address":{"by":"x","at":"y"}},"removed":{},"blocked":{}}']) {
      fs.writeFileSync(file, text);
      expect(() => made({ file }), text).toThrow(`The people file ${file} cannot be used:`);
      // The file is left as it is.
      expect(fs.readFileSync(file, 'utf8')).toBe(text);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------------------------------------------------ the routes

const people = async (ctx: APIRequestContext): Promise<PeopleAnswer> => {
  const r = await ctx.get('/api/people');
  expect(r.status()).toBe(200);
  return r.json();
};
const post = (ctx: APIRequestContext, what: '' | '/remove' | '/block' | '/unblock', address: unknown) => ctx.post(`/api/people${what}`, { data: { address } });
const asPerson = async (browser: Browser, who: { email: string; name: string }) => {
  const context = await browser.newContext({ baseURL });
  await signInApi(context.request, 'microsoft', atMicrosoft(who));
  return context;
};
/**
 * Put the copy back as the tests found it: nobody blocked in the app, everybody on the invitation list in, and nobody
 * else. (A person who was invited here and removed stays on the screen as removed, which to the rest of the app is
 * the same as never invited.)
 */
async function tidy(owner: APIRequestContext) {
  for (const p of (await people(owner)).people) {
    if (p.can.includes('unblock')) await post(owner, '/unblock', p.address);
  }
  for (const p of (await people(owner)).people) {
    if (p.status === 'removed' && p.from === 'list') await post(owner, '', p.address);
    else if (p.status !== 'removed' && p.from === 'app') await post(owner, '/remove', p.address);
  }
}

test('the people routes are for owners: to a member, and to nobody, they are not there', async ({ browser, request }) => {
  for (const [method, url] of [['GET', '/api/people'], ['POST', '/api/people'], ['POST', '/api/people/remove'], ['POST', '/api/people/block'], ['POST', '/api/people/unblock']] as const) {
    const r = await request.fetch(url, { method, data: method === 'POST' ? { address: noor.email } : undefined });
    expect(r.status(), `${method} ${url}, signed out`).toBe(401);
  }
  const member = await asPerson(browser, asha);
  expect(await whoAmI(member.request)).toEqual({ id: userIdOf(asha.email), name: asha.name, email: asha.email });
  for (const [method, url] of [['GET', '/api/people'], ['POST', '/api/people'], ['POST', '/api/people/remove'], ['POST', '/api/people/block'], ['POST', '/api/people/unblock']] as const) {
    const r = await member.request.fetch(url, { method, data: method === 'POST' ? { address: noor.email } : undefined });
    expect(r.status(), `${method} ${url}, a member`).toBe(404);
  }
  // Nothing a member sent counted.
  await standIn.clear();
  const stranger = await browser.newContext({ baseURL });
  await signInApi(stranger.request, 'microsoft', atMicrosoft(noor));
  expect(await whoAmI(stranger.request)).toBeNull();
  await member.close();
  await stranger.close();
});

test('an owner invites, removes, invites again and blocks, and each counts at the person\'s next step', async ({ browser }) => {
  const owner = await asPerson(browser, olga);
  try {
    // The owner is on no invitation list, signs in all the same, and is told they are an owner.
    expect(await (await owner.request.get('/api/session')).json()).toEqual({ user: { id: userIdOf(olga.email), name: olga.name, email: olga.email, owner: true } });
    const start = await people(owner.request);
    expect(start.keepDays).toBe(30);
    expect(start.ways).toEqual(['Microsoft', 'Google', 'GitHub']);
    expect(start.people[0]).toMatchObject({ address: olga.email, role: 'owner', status: 'signed-in', you: true, can: [] });
    expect(statusOf(start.people, noor.email)).toBeUndefined();

    // Invite: the person signs in, with an account of that address.
    const invitedNow = await post(owner.request, '', noor.email);
    expect(invitedNow.status()).toBe(200);
    expect((await invitedNow.json()).said).toBe(`${noor.email} is invited.`);
    const person = await asPerson(browser, noor);
    expect((await whoAmI(person.request))?.email).toBe(noor.email);
    expect((await people(owner.request)).people.find((p) => p.address === noor.email)).toMatchObject({ status: 'signed-in', name: noor.name, from: 'app', by: olga.email });

    // Remove: signed out at the next request, and not let in again.
    expect((await post(owner.request, '/remove', noor.email)).status()).toBe(200);
    expect(await whoAmI(person.request)).toBeNull();
    await signInApi(person.request, 'microsoft', atMicrosoft(noor));
    expect(await whoAmI(person.request)).toBeNull();
    expect((await noteOf(person.request))?.kind).toBe('not-invited');
    // Invite again: in, as the same person.
    expect((await (await post(owner.request, '', noor.email)).json()).said).toBe(`${noor.email} is invited again, with the data they had.`);
    await signInApi(person.request, 'microsoft', atMicrosoft(noor));
    expect((await whoAmI(person.request))?.id).toBe(userIdOf(noor.email));

    // A person the invitation list of the copy names is removed here too.
    const listed = await asPerson(browser, ben);
    expect((await whoAmI(listed.request))?.email).toBe(ben.email);
    await post(owner.request, '/remove', ben.email);
    expect(await whoAmI(listed.request)).toBeNull();
    await post(owner.request, '', ben.email);
    await signInApi(listed.request, 'microsoft', atMicrosoft(ben));
    expect((await whoAmI(listed.request))?.email).toBe(ben.email);

    // Block: signed out, and refused as blocked; unblock: in again.
    expect((await post(owner.request, '/block', noor.email)).status()).toBe(200);
    expect(await whoAmI(person.request)).toBeNull();
    await signInApi(person.request, 'microsoft', atMicrosoft(noor));
    expect((await noteOf(person.request))?.kind).toBe('blocked');
    await post(owner.request, '/unblock', noor.email);
    await signInApi(person.request, 'microsoft', atMicrosoft(noor));
    expect((await whoAmI(person.request))?.email).toBe(noor.email);

    // What is refused, in the app's own words.
    const refused = async (what: '' | '/remove' | '/block' | '/unblock', address: unknown, status: number, words: string) => {
      const r = await post(owner.request, what, address);
      expect(r.status(), `${what} ${String(address)}`).toBe(status);
      expect((await r.json()).error).toContain(words);
    };
    await refused('', 'not an address', 400, 'That is not an email address the app can take.');
    await refused('', undefined, 400, 'That is not an email address the app can take.');
    await refused('', noor.email, 409, 'is invited already');
    await refused('/remove', olga.email, 409, 'is an owner of this copy');
    await refused('/block', olga.email, 409, 'is an owner of this copy');
    await refused('/remove', mallory.email, 409, 'is not invited');
    await refused('/unblock', mallory.email, 409, 'is not blocked');
    await person.close();
    await listed.close();
  } finally {
    await tidy(owner.request);
    await owner.close();
  }
});

// ------------------------------------------------------------------------------------------------------ the screen

test('a member has no People in the menu, and the page says there is nothing there', async ({ page }) => {
  await signIn(page, 'microsoft', atMicrosoft(asha));
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Companies', 'Agent templates', 'Runs']);
  await page.goto('/people');
  await expect(page.getByRole('heading', { level: 1, name: 'There is no page here' })).toBeVisible();
});

test('the People screen: an owner invites a person, removes them after a second look, and invites them again', async ({ page, browser }) => {
  const problems: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && problems.push(m.text())));
  await signIn(page, 'microsoft', atMicrosoft(olga));
  await expect(page).toHaveURL(/\/companies$/);
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu.getByRole('link')).toHaveText(['Companies', 'Agent templates', 'Runs', 'People', 'Activity']);
  await menu.getByRole('link', { name: 'People' }).click();
  try {
    await expect(page).toHaveURL(/\/people$/);
    await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('They sign in with Microsoft, Google or GitHub, using the account of this address. Sicaya sends no email, so tell them the address of this copy yourself.')).toBeVisible();
    const rowOf = (address: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: address }) });
    await expect(rowOf(olga.email)).toContainText('Owner');
    await expect(rowOf(olga.email)).toContainText('You');
    await expect(rowOf(olga.email).getByRole('button')).toHaveCount(0);
    await expect(rowOf(asha.email)).toContainText('On the invitation list in the settings of this copy.');

    // An address that is not one: said under the field, and nothing in the browser's log.
    const field = page.getByLabel('Email address');
    const invite = page.getByRole('button', { name: 'Invite', exact: true });
    await expect(invite).toBeDisabled();
    await field.fill('pia at elsewhere');
    await invite.click();
    await expect(page.getByRole('alert')).toHaveText('That is not an email address the app can take. Use a plain one, such as name@example.com.');

    await field.fill(pia.email);
    await invite.click();
    await expect(page.getByRole('status')).toHaveText(`${pia.email} is invited.`);
    await expect(field).toHaveValue('');
    await expect(rowOf(pia.email)).toContainText('Not signed in yet');
    await expect(rowOf(pia.email)).toContainText(`Invited by ${olga.email} on `);
    await expect(rowOf(pia.email)).toContainText('Never');

    // The person signs in; the screen, opened again, says so.
    const person = await browser.newContext({ baseURL });
    await signInApi(person.request, 'microsoft', atMicrosoft(pia));
    expect((await whoAmI(person.request))?.email).toBe(pia.email);
    await page.reload();
    await expect(rowOf(pia.email)).toContainText('Signed in');
    await expect(rowOf(pia.email)).toContainText(pia.name);

    // Remove asks once more, and says what happens to the data.
    await rowOf(pia.email).getByRole('button', { name: `Remove ${pia.email}` }).click();
    await expect(rowOf(pia.email)).toContainText('They are signed out, and their data is deleted after 30 days.');
    await rowOf(pia.email).getByRole('button', { name: 'Cancel' }).click();
    await expect(rowOf(pia.email)).toContainText('Signed in');
    await rowOf(pia.email).getByRole('button', { name: `Remove ${pia.email}` }).click();
    await rowOf(pia.email).getByRole('button', { name: 'Yes, remove' }).click();
    await expect(page.getByRole('status')).toHaveText(`${pia.email} is removed and is signed out at their next step.`);
    await expect(rowOf(pia.email)).toContainText('Removed');
    await expect(rowOf(pia.email)).toContainText('Their data is kept until ');
    expect(await whoAmI(person.request)).toBeNull();

    await rowOf(pia.email).getByRole('button', { name: `Invite ${pia.email} again` }).click();
    await expect(page.getByRole('status')).toHaveText(`${pia.email} is invited again, with the data they had.`);

    // Block, and unblock.
    await rowOf(pia.email).getByRole('button', { name: `Block ${pia.email}` }).click();
    await rowOf(pia.email).getByRole('button', { name: 'Yes, block' }).click();
    await expect(rowOf(pia.email)).toContainText(`Blocked by ${olga.email} on `);
    await rowOf(pia.email).getByRole('button', { name: `Unblock ${pia.email}` }).click();
    await expect(page.getByRole('status')).toHaveText(`${pia.email} is no longer blocked.`);
    await person.close();
    expect(problems).toEqual([]);
  } finally {
    await tidy(page.request);
  }
});
