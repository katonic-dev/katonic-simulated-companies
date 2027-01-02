// The parts of the hosted sign-in, each on its own, without a page: the settings a hosted copy starts with, the
// signed values, the invitation list, where a person may be sent, the session cookie, and what is believed of an
// answer from Microsoft, Google or GitHub. The services are played by the stand-in (stand-in.ts) or, where a test needs the
// real addresses of a service, by a few lines here that answer in its place. No real service is asked anything.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { expect, test } from '@playwright/test';
import type { Request, Response } from 'express';
import { atGitHub, atGoogle, atMicrosoft, standIn } from './helpers';
import { clients, issuers, labels, PEOPLE } from './settings';
import { makeKey, MICROSOFT_PERSONAL, signedToken, TENANT, type Plan, type Service } from './stand-in';
import { createBlocked, NOBODY_BLOCKED, readBlockList } from '../server/blocked';
import { createGitHubWay, githubApiOf, githubHomeOf, githubOpenOf } from '../server/github';
import { GITHUB_URL, GOOGLE_ISSUER, hostedOf, MICROSOFT_AUTHORITY } from '../server/hosted';
import { createInvited, plainAddress, readList } from '../server/invited';
import { challengeOf, createWay, SignInProblem, type Person } from '../server/oidc';
import { afterRunStart, checkCompanyRoom, checkRunRoom, companiesFullText, companyRoomLeft, createShare, KEPT_CASES_A_RUN, LIMIT_SETTINGS, memoryOf, OWN_CASE_BYTES, PERSON_BYTES, RECORD_BYTES, RUN_BYTES, runBytes, RUN_TEXT_SHARE, ANSWERS_AT_ONCE, createAnswers, SHARE_TEXT, Unavailable, type Limits } from '../server/limits';
import { readSeed, readSeedIfExists } from '../server/data';
import { companyRecords } from '../server/records';
import { startRun } from '../server/runs/engine';
import { OWNER_ID, PERSIST, stateFile, sweepTemps } from '../server/persist';
import { ALSO_LETTERS, ALSO_MOST, alsoOf, COOKIE, cookieName, createSessions, GITHUB_ACCOUNT, githubUserIdOf, isNewcomerId, userIdOf } from '../server/session';
import { createSigner } from '../server/signed';
import { safeNext, signInPath } from '../server/signin';
import { createStore, type Store, type StoredUser } from '../server/store';
import { createStores, heapBytes, MEMORY_SHARE, type StoreLimits } from '../server/stores';

const { asha, cara, dev, eve } = PEOPLE;
const random = () => crypto.randomBytes(24).toString('base64url');
const SECRET = 'a-secret-of-this-test-only-0123456789abcdef';

// ------------------------------------------------------------------------------------------ the settings (hostedOf)

const GOOD = {
  SICAYA_HOSTED: '1',
  SICAYA_PUBLIC_URL: 'https://app.example.com',
  SICAYA_SESSION_SECRET: SECRET,
  SICAYA_INVITED_FILE: '/etc/sicaya/invited.txt',
  SICAYA_MICROSOFT_CLIENT_ID: 'an-id',
  SICAYA_MICROSOFT_CLIENT_SECRET: 'a-secret',
};
const problemsOf = (env: Record<string, string | undefined>): string => {
  try {
    hostedOf(env);
    return '';
  } catch (err) {
    return (err as Error).message;
  }
};

test('a hosted copy is on only with SICAYA_HOSTED=1, and off changes nothing', () => {
  expect(hostedOf({})).toBeNull();
  expect(hostedOf({ SICAYA_HOSTED: '' })).toBeNull();
  expect(hostedOf({ SICAYA_HOSTED: '0' })).toBeNull();
  expect(hostedOf({ SICAYA_HOSTED: ' 0 ' })).toBeNull();
  // Settings that are named and left empty are no settings.
  expect(hostedOf({ SICAYA_HOSTED: '', SICAYA_PUBLIC_URL: ' ', SICAYA_SESSION_DAYS: '', SICAYA_GOOGLE_CLIENT_ID: '' })).toBeNull();
  // Anything else than 1 or 0 is a mistake, never "off": a copy meant to be hosted must not come up as the open demo.
  for (const value of ['true', 'yes', 'on', '2', 'TRUE']) {
    expect(problemsOf({ ...GOOD, SICAYA_HOSTED: value }), value).toContain(`SICAYA_HOSTED is "${value}". It can only be 1`);
  }
});

test('settings of a hosted copy without the switch do not start the open demo', () => {
  const forgotten: Record<string, string | undefined> = { ...GOOD, SICAYA_HOSTED: undefined };
  const cases: [string, Record<string, string | undefined>, string][] = [
    ['the switch forgotten', forgotten, 'SICAYA_HOSTED is not set, but'],
    ['the switch left empty', { ...GOOD, SICAYA_HOSTED: '' }, 'SICAYA_HOSTED is not set, but'],
    ['the switch turned off', { ...GOOD, SICAYA_HOSTED: '0' }, 'SICAYA_HOSTED is 0, but'],
  ];
  for (const [what, env, says] of cases) {
    const message = problemsOf(env);
    expect(message, what).toContain('The hosted copy (SICAYA_HOSTED) cannot start:');
    expect(message, what).toContain(says);
    expect(message, what).toContain('SICAYA_PUBLIC_URL, SICAYA_SESSION_SECRET, SICAYA_INVITED_FILE, SICAYA_MICROSOFT_CLIENT_ID, SICAYA_MICROSOFT_CLIENT_SECRET are set.');
    expect(message, what).toContain('the app does not come up as the open demo by mistake');
    // The names of the settings, never what they hold.
    expect(message, what).not.toContain(SECRET);
    expect(message, what).not.toContain('a-secret');
  }
  // One setting is enough, whichever it is.
  for (const name of [
    'SICAYA_PUBLIC_URL',
    'SICAYA_SESSION_SECRET',
    'SICAYA_SESSION_DAYS',
    'SICAYA_INVITED_FILE',
    'SICAYA_MICROSOFT_CLIENT_ID',
    'SICAYA_MICROSOFT_CLIENT_SECRET',
    'SICAYA_MICROSOFT_AUTHORITY',
    'SICAYA_GOOGLE_CLIENT_ID',
    'SICAYA_GOOGLE_CLIENT_SECRET',
    'SICAYA_GOOGLE_ISSUER',
    'SICAYA_GITHUB_CLIENT_ID',
    'SICAYA_GITHUB_CLIENT_SECRET',
    'SICAYA_GITHUB_URL',
    'SICAYA_GITHUB_OPEN',
    'SICAYA_BLOCKED_FILE',
    'SICAYA_LIMIT_COMPANIES',
    'SICAYA_LIMIT_RUNS',
    'SICAYA_LIMIT_CASES_A_RUN',
    'SICAYA_LIMIT_CASES_A_MINUTE',
    'SICAYA_LIMIT_DATA_MB',
    'SICAYA_LIMIT_OPEN_PEOPLE',
  ]) {
    expect(problemsOf({ [name]: 'x' }), name).toContain(`SICAYA_HOSTED is not set, but ${name} is set. Set SICAYA_HOSTED=1 for a hosted copy, or take that setting away`);
  }
});

test('a client secret is taken without the line break a file leaves at its end', () => {
  expect(hostedOf({ ...GOOD, SICAYA_MICROSOFT_CLIENT_SECRET: ' a-secret\r\n' })!.ways[0].clientSecret).toBe('a-secret');
  // Blanks alone are no secret: the id then stands without one.
  expect(problemsOf({ ...GOOD, SICAYA_MICROSOFT_CLIENT_SECRET: ' \n' })).toContain('SICAYA_MICROSOFT_CLIENT_ID and SICAYA_MICROSOFT_CLIENT_SECRET go together');
});

test('a hosted copy with everything set: the settings as the app uses them', () => {
  const one = hostedOf(GOOD)!;
  expect(one.publicUrl.origin).toBe('https://app.example.com');
  expect(one.secure).toBe(true);
  expect(one.sessionDays).toBe(7);
  expect(one.invitedFile).toBe('/etc/sicaya/invited.txt');
  expect(one.ways).toEqual([{ id: 'microsoft', label: 'Microsoft', issuer: MICROSOFT_AUTHORITY, clientId: 'an-id', clientSecret: 'a-secret' }]);
  expect(MICROSOFT_AUTHORITY).toBe('https://login.microsoftonline.com/organizations/v2.0');
  expect(GOOGLE_ISSUER).toBe('https://accounts.google.com');

  const both = hostedOf({ ...GOOD, SICAYA_GOOGLE_CLIENT_ID: 'g-id', SICAYA_GOOGLE_CLIENT_SECRET: 'g-secret', SICAYA_SESSION_DAYS: '30', SICAYA_PUBLIC_URL: 'https://app.example.com/' })!;
  expect(both.ways.map((w) => w.id)).toEqual(['microsoft', 'google']);
  expect(both.ways[1].issuer).toBe(GOOGLE_ISSUER);
  expect(both.sessionDays).toBe(30);

  const googleOnly = hostedOf({ ...GOOD, SICAYA_MICROSOFT_CLIENT_ID: '', SICAYA_MICROSOFT_CLIENT_SECRET: '', SICAYA_GOOGLE_CLIENT_ID: 'g-id', SICAYA_GOOGLE_CLIENT_SECRET: 'g-secret' })!;
  expect(googleOnly.ways.map((w) => w.id)).toEqual(['google']);

  // GitHub is the third way, after the two others, and enough on its own.
  const three = hostedOf({ ...GOOD, SICAYA_GOOGLE_CLIENT_ID: 'g-id', SICAYA_GOOGLE_CLIENT_SECRET: 'g-secret', SICAYA_GITHUB_CLIENT_ID: 'gh-id', SICAYA_GITHUB_CLIENT_SECRET: 'gh-secret\n' })!;
  expect(three.ways.map((w) => w.id)).toEqual(['microsoft', 'google', 'github']);
  expect(three.ways[2]).toEqual({ id: 'github', label: 'GitHub', issuer: 'https://github.com', clientId: 'gh-id', clientSecret: 'gh-secret' });
  const githubOnly = hostedOf({ ...GOOD, SICAYA_MICROSOFT_CLIENT_ID: '', SICAYA_MICROSOFT_CLIENT_SECRET: '', SICAYA_GITHUB_CLIENT_ID: 'gh-id', SICAYA_GITHUB_CLIENT_SECRET: 'gh-secret' })!;
  expect(githubOnly.ways.map((w) => w.id)).toEqual(['github']);
  // A GitHub Enterprise Server: another https address, without its last "/".
  expect(hostedOf({ ...GOOD, SICAYA_GITHUB_CLIENT_ID: 'gh-id', SICAYA_GITHUB_CLIENT_SECRET: 'gh-secret', SICAYA_GITHUB_URL: 'https://github.contoso.example/' })!.ways[1].issuer).toBe('https://github.contoso.example');

  // GitHub is for invited people unless the copy says, with the one word 1, that it is open to anyone.
  const withGitHub = { ...GOOD, SICAYA_GITHUB_CLIENT_ID: 'gh-id', SICAYA_GITHUB_CLIENT_SECRET: 'gh-secret' };
  expect(one.githubOpen).toBe(false);
  expect(three.githubOpen).toBe(false);
  expect(githubOpenOf(three)).toBeNull();
  for (const off of [undefined, '', ' ', '0', ' 0 ']) expect(hostedOf({ ...withGitHub, SICAYA_GITHUB_OPEN: off })!.githubOpen, String(off)).toBe(false);
  const open = hostedOf({ ...withGitHub, SICAYA_GITHUB_OPEN: ' 1 ' })!;
  expect(open.githubOpen).toBe(true);
  expect(githubOpenOf(open)).toBe('https://github.com');
  // It opens GitHub and nothing else: the ways are what they were.
  expect(open.ways).toEqual(hostedOf(withGitHub)!.ways);
  expect(githubOpenOf(hostedOf({ ...withGitHub, SICAYA_GITHUB_OPEN: '1', SICAYA_GITHUB_URL: 'https://github.contoso.example/' })!)).toBe('https://github.contoso.example');

  // One tenant only, or a national cloud of Microsoft: another https address is taken, without its last "/".
  const oneTenant = hostedOf({ ...GOOD, SICAYA_MICROSOFT_AUTHORITY: `https://login.microsoftonline.com/${TENANT}/v2.0/` })!;
  expect(oneTenant.ways[0].issuer).toBe(`https://login.microsoftonline.com/${TENANT}/v2.0`);

  // On this computer plain http is taken, and the cookies are then not marked Secure.
  const local = hostedOf({ ...GOOD, SICAYA_PUBLIC_URL: 'http://localhost:8872', SICAYA_MICROSOFT_AUTHORITY: 'http://127.0.0.1:8873/microsoft/organizations/v2.0' })!;
  expect(local.secure).toBe(false);
  expect(local.ways[0].issuer).toBe('http://127.0.0.1:8873/microsoft/organizations/v2.0');
});

test('a hosted copy that is not set up right does not start, and says everything that is wrong', () => {
  const cases: [string, Record<string, string | undefined>, string][] = [
    ['no public address', { SICAYA_PUBLIC_URL: undefined }, 'SICAYA_PUBLIC_URL is missing.'],
    ['a public address that is not one', { SICAYA_PUBLIC_URL: 'app.example.com' }, 'SICAYA_PUBLIC_URL "app.example.com" is not an address.'],
    ['a public address with a path', { SICAYA_PUBLIC_URL: 'https://example.com/app' }, 'must be the address alone'],
    ['a public address with a name and password', { SICAYA_PUBLIC_URL: 'https://a:b@example.com' }, 'must be the address alone'],
    ['a public address on plain http', { SICAYA_PUBLIC_URL: 'http://app.example.com' }, 'must start with https://. Plain http is taken only for an address on this computer.'],
    ['a public address that only looks local', { SICAYA_PUBLIC_URL: 'http://localhost.example.com' }, 'must start with https://'],
    ['another scheme', { SICAYA_PUBLIC_URL: 'ftp://app.example.com' }, 'is not an address'],
    ['no session secret', { SICAYA_SESSION_SECRET: undefined }, 'SICAYA_SESSION_SECRET is missing or shorter than 32 characters.'],
    ['a short session secret', { SICAYA_SESSION_SECRET: 'x'.repeat(31) }, 'SICAYA_SESSION_SECRET is missing or shorter than 32 characters.'],
    ['a session secret that is one letter many times', { SICAYA_SESSION_SECRET: 'x'.repeat(64) }, 'SICAYA_SESSION_SECRET repeats a few characters, so it is not random.'],
    ['a session secret that is one word many times', { SICAYA_SESSION_SECRET: 'changeme'.repeat(8) }, 'SICAYA_SESSION_SECRET repeats a few characters, so it is not random.'],
    ['no invitation list', { SICAYA_INVITED_FILE: ' ' }, 'SICAYA_INVITED_FILE is missing.'],
    ['days that are not a number', { SICAYA_SESSION_DAYS: 'a week' }, 'SICAYA_SESSION_DAYS is "a week".'],
    ['no days', { SICAYA_SESSION_DAYS: '0' }, 'SICAYA_SESSION_DAYS is "0".'],
    ['too many days', { SICAYA_SESSION_DAYS: '31' }, 'SICAYA_SESSION_DAYS is "31".'],
    ['half a day', { SICAYA_SESSION_DAYS: '1.5' }, 'SICAYA_SESSION_DAYS is "1.5".'],
    ['an id without its secret', { SICAYA_MICROSOFT_CLIENT_SECRET: '' }, 'SICAYA_MICROSOFT_CLIENT_ID and SICAYA_MICROSOFT_CLIENT_SECRET go together'],
    ['a secret without its id', { SICAYA_GOOGLE_CLIENT_SECRET: 'g-secret' }, 'SICAYA_GOOGLE_CLIENT_ID and SICAYA_GOOGLE_CLIENT_SECRET go together'],
    ['a GitHub id without its secret', { SICAYA_GITHUB_CLIENT_ID: 'gh-id' }, 'SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET go together'],
    ['no way to sign in', { SICAYA_MICROSOFT_CLIENT_ID: '', SICAYA_MICROSOFT_CLIENT_SECRET: '' }, 'No way to sign in is set.'],
    ['no way to sign in, and GitHub is named among the ways', { SICAYA_MICROSOFT_CLIENT_ID: '', SICAYA_MICROSOFT_CLIENT_SECRET: '' }, 'or SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET'],
    ['GitHub on plain http', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_URL: 'http://github.contoso.example' }, 'SICAYA_GITHUB_URL "http://github.contoso.example" must start with https://.'],
    ['a stand-in for GitHub with a public address', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_URL: 'http://127.0.0.1:8873/github' }, 'SICAYA_GITHUB_URL "http://127.0.0.1:8873/github" must start with https://.'],
    // The app's secret goes to the host of this address: "https://github.com@elsewhere" is elsewhere.
    ['GitHub with a name before the @', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_URL: 'https://github.com@elsewhere.example' }, 'SICAYA_GITHUB_URL holds a name or a password.'],
    ['Microsoft with a name and a password', { SICAYA_MICROSOFT_AUTHORITY: 'https://someone:a-pass-word@login.example.com/organizations/v2.0' }, 'SICAYA_MICROSOFT_AUTHORITY holds a name or a password.'],
    ['GitHub with an empty question mark', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_URL: 'https://github.com?' }, 'SICAYA_GITHUB_URL "https://github.com?" is not an address.'],
    ['a public address with an empty question mark', { SICAYA_PUBLIC_URL: 'https://app.example.com?' }, 'must be the address alone'],
    ['a sign-in service on plain http', { SICAYA_MICROSOFT_AUTHORITY: 'http://login.example.com/organizations/v2.0' }, 'SICAYA_MICROSOFT_AUTHORITY "http://login.example.com/organizations/v2.0" must start with https://.'],
    // The stand-in of the tests is taken only when the app itself is on this computer.
    ['a stand-in with a public address', { SICAYA_MICROSOFT_AUTHORITY: 'http://127.0.0.1:8873/microsoft/organizations/v2.0' }, 'must start with https://.'],
    ['a stand-in for Google with a public address', { SICAYA_GOOGLE_CLIENT_ID: 'g', SICAYA_GOOGLE_CLIENT_SECRET: 's', SICAYA_GOOGLE_ISSUER: 'http://localhost:8873/google' }, 'SICAYA_GOOGLE_ISSUER "http://localhost:8873/google" must start with https://.'],
    ['a sign-in service that is not an address', { SICAYA_MICROSOFT_AUTHORITY: 'login.microsoftonline.com' }, 'SICAYA_MICROSOFT_AUTHORITY "login.microsoftonline.com" is not an address.'],
    ['the test sign-in', { SICAYA_TEST_VISITORS: '1' }, 'SICAYA_TEST_VISITORS=1 is set. It is for the tests only: it signs anyone in as anyone.'],
    ['the test holds', { SICAYA_TEST_HOLDS: '1' }, 'SICAYA_TEST_HOLDS=1 is set.'],
    ['real mode', { SICAYA_REAL: 'thornmere' }, 'SICAYA_REAL is set. Real mode is for one person on their own computer.'],
    // GitHub open to anyone is said with 1 and nothing else, and only where "Sign in with GitHub" is set up.
    ['GitHub open to anyone, with no GitHub', { SICAYA_GITHUB_OPEN: '1' }, 'SICAYA_GITHUB_OPEN=1 is set, but "Sign in with GitHub" is not'],
    ['GitHub open to anyone, written as a word', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_OPEN: 'true' }, 'SICAYA_GITHUB_OPEN is "true". It can only be 1 (anyone with a GitHub account may sign in) or 0 (invited people only).'],
    ['GitHub open to anyone, written as yes', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_CLIENT_SECRET: 's', SICAYA_GITHUB_OPEN: 'yes' }, 'SICAYA_GITHUB_OPEN is "yes".'],
    ['GitHub open to anyone, with half a GitHub', { SICAYA_GITHUB_CLIENT_ID: 'gh', SICAYA_GITHUB_OPEN: '1' }, 'SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET go together'],
  ];
  for (const [what, change, says] of cases) {
    const message = problemsOf({ ...GOOD, ...change });
    expect(message, what).toContain('The hosted copy (SICAYA_HOSTED) cannot start:');
    expect(message, what).toContain(says);
  }
  // Everything that is wrong is said at once, one line each.
  const all = problemsOf({ SICAYA_HOSTED: '1', SICAYA_TEST_VISITORS: '1', SICAYA_REAL: 'thornmere' });
  expect(all.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(6);
  for (const name of ['SICAYA_TEST_VISITORS', 'SICAYA_REAL', 'SICAYA_PUBLIC_URL', 'SICAYA_SESSION_SECRET', 'SICAYA_INVITED_FILE', 'No way to sign in']) expect(all).toContain(name);
  // A password written into an address is not repeated either.
  expect(problemsOf({ ...GOOD, SICAYA_MICROSOFT_AUTHORITY: 'https://someone:a-pass-word@login.example.com/organizations/v2.0' })).not.toContain('a-pass-word');
  expect(problemsOf({ ...GOOD, SICAYA_PUBLIC_URL: 'https://someone:a-pass-word@app.example.com' })).not.toContain('a-pass-word');
  // No message repeats a secret.
  expect(problemsOf({ ...GOOD, SICAYA_SESSION_SECRET: 'short-secret-value', SICAYA_GOOGLE_CLIENT_SECRET: 'google-secret-value' })).not.toMatch(/short-secret-value|google-secret-value/);
});

// ---------------------------------------------------------------------------------------------- signed values

test('a signed value comes back only as it was made: same secret, same purpose, in time', () => {
  let clock = 1_800_000_000_000;
  const signer = createSigner(SECRET, () => clock);
  const value = signer.seal('session', { id: 'u-1', email: 'a@b.example' }, 60);
  expect(value).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);
  expect(signer.open('session', value)).toEqual({ id: 'u-1', email: 'a@b.example', exp: 1_800_000_060 });

  const [body, hash] = value.split('.');
  const other = Buffer.from(JSON.stringify({ id: 'u-2', email: 'a@b.example', exp: 1_800_000_060 }), 'utf8').toString('base64url');
  expect(signer.open('session', `${other}.${hash}`), 'another body').toBeNull();
  expect(signer.open('session', `${body}.${hash.slice(0, -1)}${hash.endsWith('A') ? 'B' : 'A'}`), 'another hash').toBeNull();
  expect(signer.open('session', `${body}.${hash}=`), 'a hash with padding').toBeNull();
  expect(signer.open('session', `${body}.${hash}.${hash}`), 'two dots').toBeNull();
  expect(signer.open('session', body), 'no dot').toBeNull();
  expect(signer.open('session', `.${hash}`), 'no body').toBeNull();
  expect(signer.open('session', ''), 'empty').toBeNull();
  expect(signer.open('session', undefined), 'missing').toBeNull();
  expect(signer.open('session', `${'A'.repeat(5000)}.${hash}`), 'too long').toBeNull();
  // Made for one purpose, never taken for another: a sign-in on its way is not a session.
  expect(signer.open('sign-in', value)).toBeNull();
  expect(signer.open('sign-in', signer.seal('sign-in', { way: 'google' }, 60))).toMatchObject({ way: 'google' });
  // Another secret.
  expect(createSigner(`${SECRET}!`, () => clock).open('session', value)).toBeNull();
  // Another copy that was given the same secret: the address of a copy is part of its key.
  const here = createSigner(SECRET, () => clock, 'https://app.example.com');
  const there = createSigner(SECRET, () => clock, 'https://test.example.com');
  const madeHere = here.seal('session', { id: 'u-1' }, 60);
  expect(here.open('session', madeHere)).toMatchObject({ id: 'u-1' });
  expect(there.open('session', madeHere), 'taken by another copy').toBeNull();
  expect(signer.open('session', madeHere), 'taken where no copy is named').toBeNull();
  expect(here.open('session', value), 'made where no copy is named').toBeNull();
  // Its end time: good until the last second, then not.
  clock += 59_999;
  expect(signer.open('session', value)).not.toBeNull();
  clock += 1;
  expect(signer.open('session', value)).toBeNull();
  // A value that is signed but is not an object with an end time.
  const sealRaw = (raw: string) => {
    const b = Buffer.from(raw, 'utf8').toString('base64url');
    const key = crypto.createHmac('sha256', SECRET).update('sicaya:session').digest();
    return `${b}.${crypto.createHmac('sha256', key).update(b).digest('base64url')}`;
  };
  expect(signer.open('session', sealRaw(JSON.stringify({ id: 'u-1', exp: 1_900_000_000 }))), 'the hash is worked out as the test thinks').toMatchObject({ id: 'u-1' });
  for (const raw of ['[1,2]', '"text"', 'null', '{"id":"u-1"}', '{"id":"u-1","exp":"1900000000"}', '{"id":"u-1","exp":null}', 'not json']) {
    expect(signer.open('session', sealRaw(raw)), raw).toBeNull();
  }
  expect(() => createSigner('too short')).toThrow('at least 32 characters');
});

// ---------------------------------------------------------------------------------------- the invitation list

test('an address on the list is plain, in small letters, and nothing else is taken for one', () => {
  expect(plainAddress('Asha.Rao@Northwind.Example')).toBe('asha.rao@northwind.example');
  expect(plainAddress('  a+tag@b.example  ')).toBe('a+tag@b.example');
  expect(plainAddress("o'brien@b.example")).toBe("o'brien@b.example");
  for (const not of [
    '',
    'a@b',
    'a b@c.example',
    'a@b@c.example',
    '@b.example',
    'a@',
    'a@.example',
    'a@b..example',
    'Asha Rao <asha@b.example>',
    'asha@b.example, ben@b.example',
    'аsha@b.example', // the first letter is Cyrillic
    'asha@b.exаmple',
    'asha@b.example\u200b',
    `${'a'.repeat(250)}@b.example`,
    undefined,
    null,
    42,
    ['asha@b.example'],
  ]) {
    expect(plainAddress(not), String(not)).toBeNull();
  }

  const list = readList(
    ['\uFEFF# People of the preview', '', 'Asha.Rao@northwind.example', '  ben@northwind.example   # asked on 3 Jan', 'asha.rao@NORTHWIND.example', '#cara@fabrikam.example', 'not an address', 'two@b.example three@b.example', 'dev@b.example#no-space-so-not-a-note'].join('\r\n'),
  );
  expect([...list.addresses]).toEqual(['asha.rao@northwind.example', 'ben@northwind.example']);
  // A "#" glued to an address starts no note, and the line is then no address: it is left out, and said.
  expect(list.skipped).toEqual([7, 8, 9]);
  expect(readList('').addresses.size).toBe(0);
});

test('the invitation list is read again when the file changes, and a file that cannot be read keeps the last list', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-invited-test-'));
  const file = path.join(dir, 'invited.txt');
  try {
    expect(() => createInvited(file)).toThrow(`The invitation list ${file} cannot be read`);

    let clock = 1000;
    const log: string[] = [];
    fs.writeFileSync(file, 'asha@b.example\nnot an address\n');
    const invited = createInvited(file, { now: () => clock, log: (line) => log.push(line) });
    expect(log).toEqual(['Invitation list: 1 address may sign in. Line 2 is not a plain address and was left out.']);
    expect(invited.has('asha@b.example')).toBe(true);
    expect(invited.has('ASHA@b.example')).toBe(true);
    expect(invited.has('ben@b.example')).toBe(false);
    expect(invited.has('')).toBe(false);
    expect(invited.count()).toBe(1);

    // A change counts when the file is next looked at: two seconds after the last look.
    fs.writeFileSync(file, 'asha@b.example\nben@b.example\ncara@b.example\n');
    clock += 1999;
    expect(invited.has('ben@b.example')).toBe(false);
    clock += 1;
    expect(invited.has('ben@b.example')).toBe(true);
    expect(invited.count()).toBe(3);
    expect(log[1]).toBe('Invitation list: 3 addresses may sign in.');

    // Nothing changed: the file is not read again, and nothing is logged.
    clock += 5000;
    expect(invited.has('asha@b.example')).toBe(true);
    expect(log).toHaveLength(2);

    // The file is gone (a list being replaced, a volume that hiccups): the last list stays, and that is said once.
    fs.rmSync(file);
    clock += 5000;
    expect(invited.has('asha@b.example')).toBe(true);
    clock += 5000;
    expect(invited.has('ben@b.example')).toBe(true);
    expect(log).toHaveLength(3);
    expect(log[2]).toContain('cannot be read');
    expect(log[2]).toContain('The list as it was last read stays in use.');

    // It comes back with one address taken off: that person is out.
    fs.writeFileSync(file, 'asha@b.example\ncara@b.example\n');
    clock += 5000;
    expect(invited.has('ben@b.example')).toBe(false);
    expect(invited.has('asha@b.example')).toBe(true);
    expect(log[3]).toBe('Invitation list: 2 addresses may sign in.');

    // An empty list lets nobody in.
    fs.writeFileSync(file, '# nobody yet\n');
    clock += 5000;
    expect(invited.has('asha@b.example')).toBe(false);
    expect(invited.count()).toBe(0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------------------------- where a person may be sent

test('after signing in a person goes to a page of this app, or to Companies', () => {
  const origin = 'https://app.example.com';
  for (const good of ['/', '/runs', '/companies/thornmere?tab=cases#top', '/templates/broker-query', '/runs/run-1/cases/bq-7606', '/apiary', '/sign-ups']) {
    expect(safeNext(good, origin), good).toBe(good);
  }
  expect(safeNext('/a b/ü', origin)).toBe('/a%20b/%C3%BC');
  for (const bad of [
    '',
    'runs',
    'https://elsewhere.example/',
    'https://app.example.com/runs',
    '//elsewhere.example',
    '///elsewhere.example',
    '/\\elsewhere.example',
    '\\/elsewhere.example',
    '/runs\\..\\x',
    '/runs\nSet-Cookie: x=1',
    '/runs\u0000',
    '/api',
    '/api/reset',
    '/api/session/start/google',
    '/sign-in',
    '/sign-in?next=/runs',
    '/./sign-in',
    '/x/../api/reset',
    // Read as an address these lose their dots and become "//elsewhere.example": another site.
    '/.//elsewhere.example',
    '/x/..//elsewhere.example',
    '/%2e//elsewhere.example',
    // Short as typed, too long once written into an address.
    `/${'\u00fc'.repeat(200)}`,
    `/${'a'.repeat(512)}`,
    'javascript:alert(1)',
    undefined,
    null,
    7,
    ['/runs'],
  ]) {
    expect(safeNext(bad, origin), String(bad)).toBe('');
  }
  expect(signInPath('')).toBe('/sign-in');
  expect(signInPath('/companies')).toBe('/sign-in');
  expect(signInPath('/runs?kind=own')).toBe('/sign-in?next=%2Fruns%3Fkind%3Down');
});

// --------------------------------------------------------------------------------------------- the session cookie

function people() {
  const users: StoredUser[] = [];
  return {
    users,
    addUser(user: StoredUser) {
      const known = users.find((u) => u.id === user.id);
      if (known) return known;
      users.push(user);
      return user;
    },
  };
}
const answer = () => {
  const cookies: string[] = [];
  const res = { append: (_name: string, value: string) => void cookies.push(value) } as unknown as Response;
  return { cookies, res };
};
/** Who a request with this cookie is, to these sessions. */
function readAs(sessions: ReturnType<typeof createSessions>, cookie: string | undefined) {
  const req = { headers: cookie === undefined ? {} : { cookie } } as unknown as Request;
  let went = false;
  sessions.read(req, {} as Response, () => {
    went = true;
  });
  expect(went).toBe(true);
  return req.user ?? null;
}

test('a user id is made from the address, names a saved file, and does not show the address', () => {
  const id = userIdOf('asha.rao@northwind.example');
  expect(id).toMatch(/^u-[0-9a-f]{32}$/);
  expect(OWNER_ID.test(id)).toBe(true);
  expect(userIdOf('asha.rao@northwind.example')).toBe(id);
  expect(userIdOf('asha.rao@northwind.example ')).not.toBe(id);
  expect(userIdOf('ben.okafor@northwind.example')).not.toBe(id);
  expect(id).not.toContain('asha');
});

test('at an https address the cookies carry the marks that keep them to this address, over https only', () => {
  expect(cookieName(COOKIE, true)).toBe('__Host-sicaya_session');
  expect(cookieName(COOKIE, false)).toBe('sicaya_session');

  const list = ['asha.rao@northwind.example'];
  const invited = { has: (a: string) => list.includes(a), count: () => list.length, addresses: () => [...list] };
  const signer = createSigner(SECRET);
  const secure = createSessions(people(), { signer, invited, blocked: NOBODY_BLOCKED, days: 7, secure: true, githubOpen: null });
  const made = answer();
  const user = { id: userIdOf(list[0]), name: 'Asha Rao', email: list[0] };
  secure.create(made.res, user);
  expect(made.cookies).toHaveLength(1);
  expect(made.cookies[0]).toMatch(/^__Host-sicaya_session=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}; HttpOnly; Path=\/; SameSite=Lax; Secure; Max-Age=604800$/);
  // What makes a "__Host-" cookie one: Secure, Path=/, and no Domain.
  expect(made.cookies[0]).not.toMatch(/Domain=/i);
  const pair = made.cookies[0].split(';')[0];
  expect(readAs(secure, pair)).toEqual(user);
  // The same value under the plain name is not looked at: an address beside this one could have set that.
  expect(readAs(secure, pair.replace('__Host-', ''))).toBeNull();
  const out = answer();
  secure.destroy({ headers: {} } as unknown as Request, out.res);
  expect(out.cookies).toEqual(['__Host-sicaya_session=; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=0']);

  // One day, on this computer: no Secure, the plain name.
  const local = createSessions(people(), { signer, invited, blocked: NOBODY_BLOCKED, days: 1, secure: false, githubOpen: null });
  const madeLocal = answer();
  local.create(madeLocal.res, user);
  expect(madeLocal.cookies[0]).toMatch(/^sicaya_session=[^;]+; HttpOnly; Path=\/; SameSite=Lax; Max-Age=86400$/);
});

test('a session of a hosted copy names an invited address, and is believed only while every part of it holds', () => {
  let clock = 1_800_000_000_000;
  const list = new Set(['asha.rao@northwind.example', 'ben.okafor@northwind.example']);
  const invited = { has: (a: string) => list.has(a), count: () => list.size, addresses: () => [...list] };
  const signer = createSigner(SECRET, () => clock);
  const known = people();
  const sessions = createSessions(known, { signer, invited, blocked: NOBODY_BLOCKED, days: 7, secure: false, githubOpen: null });
  const asCookie = (data: Record<string, unknown>, purpose = 'session', by = signer) => `sicaya_session=${by.seal(purpose, data, 3600)}`;
  const ashaUser = { id: userIdOf('asha.rao@northwind.example'), name: 'Asha Rao', email: 'asha.rao@northwind.example' };
  const good = { v: 1, ...ashaUser };

  expect(readAs(sessions, asCookie(good))).toEqual(ashaUser);
  expect(known.users).toEqual([ashaUser]); // a person is known again after a restart, from their cookie alone
  expect(readAs(sessions, `other=1; ${asCookie(good)}; more=2`)).toEqual(ashaUser);
  expect(readAs(sessions, undefined)).toBeNull();

  const not: [string, string][] = [
    ['another version', asCookie({ ...good, v: 2 })],
    ['no version', asCookie({ id: good.id, name: good.name, email: good.email })],
    ['an id that is not this address\'s', asCookie({ ...good, id: userIdOf('ben.okafor@northwind.example') })],
    ['the demo user', asCookie({ v: 1, id: 'demo', name: 'Demo', email: 'asha.rao@northwind.example' })],
    ['an id that could name a file elsewhere', asCookie({ ...good, id: '../demo' })],
    ['an address that is not plain', asCookie({ ...good, email: 'Asha.Rao@northwind.example', id: userIdOf('Asha.Rao@northwind.example') })],
    ['an address that is not invited', asCookie({ v: 1, id: userIdOf('mallory@elsewhere.example'), name: 'Mallory', email: 'mallory@elsewhere.example' })],
    ['no name', asCookie({ v: 1, id: good.id, email: good.email })],
    ['a name that is not text', asCookie({ ...good, name: { first: 'Asha' } })],
    ['signed for a sign-in on its way, not as a session', asCookie(good, 'sign-in')],
    ['signed with another secret', asCookie(good, 'session', createSigner(`${SECRET}-other`, () => clock))],
    ['a session id of a laptop install', 'sicaya_session=0b2f6d4e-6f0f-4b83-9a55-0d2d7f1c9e11'],
    ['broken percent signs', 'sicaya_session=%E0%A4%A'],
    ['empty', 'sicaya_session='],
  ];
  for (const [what, cookie] of not) expect(readAs(sessions, cookie), what).toBeNull();

  // Taken off the list: out at the next request. Put back: the same cookie counts again until its end time.
  const cookie = asCookie(good);
  list.delete('asha.rao@northwind.example');
  expect(readAs(sessions, cookie)).toBeNull();
  list.add('asha.rao@northwind.example');
  expect(readAs(sessions, cookie)).toEqual(ashaUser);
  clock += 3600_000;
  expect(readAs(sessions, cookie)).toBeNull();
});

test('GitHub open to anyone: a person who is not invited is their GitHub account, never an address', () => {
  // The id is made from which GitHub it is and the number of the account. It names a saved file and starts with "g-".
  const id = githubUserIdOf('https://github.com', '4242');
  expect(id).toMatch(/^g-[0-9a-f]{32}$/);
  expect(OWNER_ID.test(id)).toBe(true);
  expect(githubUserIdOf('https://github.com', '4242')).toBe(id);
  expect(githubUserIdOf('https://github.com', '4243')).not.toBe(id);
  // The same number at another GitHub is another person.
  expect(githubUserIdOf('https://github.contoso.example', '4242')).not.toBe(id);
  // Never the id of an address, whatever the address: the two kinds of id do not start alike.
  for (const address of ['asha.rao@northwind.example', '4242', 'https://github.com 4242']) expect(userIdOf(address).startsWith('u-')).toBe(true);
  expect(id).not.toContain('4242');
  // GitHub itself is one place however its address is written; a server of one's own is its address without the last "/".
  for (const spelling of ['https://github.com', 'https://github.com/', 'https://GitHub.com', 'https://github.com:443']) expect(githubHomeOf(spelling), spelling).toBe('https://github.com');
  expect(githubHomeOf('https://github.contoso.example/')).toBe('https://github.contoso.example');
  expect(githubHomeOf('http://127.0.0.1:8873/github')).toBe('http://127.0.0.1:8873/github');
  expect(githubHomeOf('https://github.com.elsewhere.example')).toBe('https://github.com.elsewhere.example');
  // The number of an account: digits, as GitHub gives them.
  for (const good of ['1', '4242', '9007199254740991']) expect(GITHUB_ACCOUNT.test(good), good).toBe(true);
  for (const bad of ['', '0', '042', '-1', '1.5', '1e3', ' 1', '4242 eve-t', '12345678901234567', 'abc']) expect(GITHUB_ACCOUNT.test(bad), bad).toBe(false);
});

test('GitHub open to anyone: the session of a person who is not invited is believed only as what it is, and only while GitHub is open', () => {
  let clock = 1_800_000_000_000;
  const list = new Set(['asha.rao@northwind.example']);
  const invited = { has: (a: string) => list.has(a), count: () => list.size, addresses: () => [...list] };
  const signer = createSigner(SECRET, () => clock);
  const home = 'https://github.com';
  const open = createSessions(people(), { signer, invited, blocked: NOBODY_BLOCKED, days: 7, secure: false, githubOpen: home });
  const closed = createSessions(people(), { signer, invited, blocked: NOBODY_BLOCKED, days: 7, secure: false, githubOpen: null });
  const elsewhere = createSessions(people(), { signer, invited, blocked: NOBODY_BLOCKED, days: 7, secure: false, githubOpen: 'https://github.contoso.example' });
  const asCookie = (data: Record<string, unknown>) => `sicaya_session=${signer.seal('session', data, 3600)}`;
  const mallory = { id: githubUserIdOf(home, '777'), name: 'Mallory Vance', email: 'mallory.vance@elsewhere.example' };
  const good = { v: 1, ...mallory, via: 'github', account: '777' };
  const ashaUser = { id: userIdOf('asha.rao@northwind.example'), name: 'Asha Rao', email: 'asha.rao@northwind.example' };

  // What the app itself makes for her is what it reads back, and an invited person's cookie is what it always was.
  const made = answer();
  open.create(made.res, mallory, { via: 'github', account: '777' });
  expect(readAs(open, made.cookies[0].split(';')[0])).toEqual(mallory);
  expect(readAs(open, asCookie(good))).toEqual(mallory);
  const madeInvited = answer();
  open.create(madeInvited.res, ashaUser);
  expect(readAs(open, madeInvited.cookies[0].split(';')[0])).toEqual(ashaUser);
  expect(readAs(closed, madeInvited.cookies[0].split(';')[0])).toEqual(ashaUser);

  // GitHub for invited people only, or another GitHub than the one she came from: her cookie signs nobody in.
  expect(readAs(closed, asCookie(good))).toBeNull();
  expect(readAs(elsewhere, asCookie(good))).toBeNull();

  const not: [string, Record<string, unknown>][] = [
    ['her address, without the word of the service', { v: 1, ...mallory }],
    ['her address under the id of an address', { v: 1, id: userIdOf(mallory.email), name: mallory.name, email: mallory.email }],
    ['her address under the id of an address, with the word of the service', { ...good, id: userIdOf(mallory.email) }],
    ['the id of another account', { ...good, id: githubUserIdOf(home, '778') }],
    ['the number of another account', { ...good, account: '778' }],
    ['no number', { v: 1, ...mallory, via: 'github' }],
    ['a number that is not text', { ...good, account: 777 }],
    ['a number with a name behind it', { ...good, account: '777 mallory-v', id: githubUserIdOf(home, '777 mallory-v') }],
    ['another service', { ...good, via: 'google' }],
    ['a service that is not text', { ...good, via: true }],
    ['the id of an invited address', { ...good, id: ashaUser.id }],
    ['the id and the address of an invited person', { ...good, id: ashaUser.id, email: ashaUser.email }],
    ['the demo user', { ...good, id: 'demo' }],
    ['an address that is not plain', { ...good, email: 'Mallory Vance <mallory.vance@elsewhere.example>' }],
    ['another version', { ...good, v: 2 }],
  ];
  for (const [what, data] of not) expect(readAs(open, asCookie(data)), what).toBeNull();
  // An invited person's cookie with the word of a service added is neither kind: it signs nobody in.
  expect(readAs(open, asCookie({ v: 1, ...ashaUser, via: 'github' }))).toBeNull();
  expect(readAs(open, asCookie({ v: 1, ...ashaUser, account: '777' }))).toBeNull();
  expect(readAs(open, asCookie({ v: 1, ...ashaUser, via: 'github', account: '777' }))).toBeNull();

  // The list says nothing about her: on it or off it, her session is the same person. It ends when its time is up.
  list.add(mallory.email);
  expect(readAs(open, asCookie(good))).toEqual(mallory);
  list.clear();
  const cookie = asCookie(good);
  expect(readAs(open, cookie)).toEqual(mallory);
  clock += 3600_000;
  expect(readAs(open, cookie)).toBeNull();
});

test('without the hosted switch a session is what it always was: a random id kept in memory', () => {
  const known = people();
  const user = known.addUser({ id: 'demo', name: 'Demo User', email: 'demo@example.com', demo: true } as StoredUser);
  const sessions = createSessions(known);
  const made = answer();
  sessions.create(made.res, user);
  expect(made.cookies).toHaveLength(1);
  expect(made.cookies[0]).toMatch(/^sicaya_session=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}; HttpOnly; Path=\/; SameSite=Lax$/);
  const pair = made.cookies[0].split(';')[0];
  expect(readAs(sessions, pair)).toEqual({ id: 'demo', name: 'Demo User', email: 'demo@example.com' });
  // A signed cookie of a hosted copy means nothing here.
  const signed = createSigner(SECRET).seal('session', { v: 1, id: 'demo', name: 'Demo User', email: 'demo@example.com' }, 3600);
  expect(readAs(sessions, `sicaya_session=${signed}`)).toBeNull();
  const out = answer();
  sessions.destroy({ headers: { cookie: pair } } as unknown as Request, out.res);
  expect(out.cookies).toEqual(['sicaya_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0']);
  expect(readAs(sessions, pair)).toBeNull();
});

// ------------------------------------------------------- what is believed of an answer (server/oidc.ts), by stand-in

/** One answer of a sign-in service as the app hands it on, for the tests that play GitHub at its own addresses. */
const GITHUB_REDEEM = { redirectUri: 'https://app.example.com/api/session/callback/github', code: 'a-code', verifier: 'a-verifier', nonce: 'a-nonce' };

/** One sign-in at the stand-in, as the app does it, and what the app would believe at its end. */
async function signInAt(service: Service, plan: Plan, change: { verifier?: string; nonce?: string; secret?: string; redirectUri?: string; log?: (line: string) => void } = {}): Promise<Person> {
  await standIn.plan(service, plan);
  const config = { id: service, label: labels[service], issuer: issuers[service], clientId: clients[service].id, clientSecret: change.secret ?? clients[service].secret };
  const way = service === 'github' ? createGitHubWay(config, { log: change.log }) : createWay(config);
  const verifier = random();
  const nonce = random();
  const url = await way.authorizeUrl({ redirectUri: clients[service].redirectUri, state: random(), nonce, challenge: challengeOf(verifier) });
  const res = await fetch(url, { redirect: 'manual' });
  expect(res.status, await res.text()).toBe(302);
  const code = new URL(res.headers.get('location')!).searchParams.get('code')!;
  return way.redeem({ redirectUri: change.redirectUri ?? clients[service].redirectUri, code, verifier: change.verifier ?? verifier, nonce: change.nonce ?? nonce });
}
/** How a sign-in ends: the kind of the problem, or "signed in". */
async function endOf(run: Promise<Person>): Promise<string> {
  try {
    await run;
    return 'signed in';
  } catch (err) {
    return err instanceof SignInProblem ? err.kind : `an error that is not a sign-in problem: ${String(err)}`;
  }
}
const seconds = () => Math.floor(Date.now() / 1000);

test('Microsoft: who is believed', async () => {
  const person = await signInAt('microsoft', atMicrosoft({ email: 'Asha.Rao@Northwind.example', name: '  Asha\n Rao\u0007 ' }));
  expect(person.address).toBe('asha.rao@northwind.example');
  expect(person.name).toBe('Asha Rao');
  expect(person.subject).toMatch(new RegExp(`^${TENANT}/[0-9a-f-]{36}$`));
  // No name from the service: the part of the address before the @.
  expect((await signInAt('microsoft', { ...atMicrosoft(asha), without: ['name'] })).name).toBe('asha.rao');
  // A very long name is cut.
  expect((await signInAt('microsoft', atMicrosoft({ ...asha, name: 'N'.repeat(300) }))).name).toHaveLength(80);
  // Microsoft writes the flag as true; the word "true" counts too.
  expect((await signInAt('microsoft', atMicrosoft(asha, { xms_edov: 'true' }))).address).toBe(asha.email);
  // At times Microsoft writes it as the text "1". A member of the tenant is 0, as a number or as text.
  expect((await signInAt('microsoft', atMicrosoft(asha, { xms_edov: '1' }))).address).toBe(asha.email);
  expect((await signInAt('microsoft', atMicrosoft(asha, { acct: '0' }))).address).toBe(asha.email);
});

test('Microsoft: an answer that is not believed, and why', async () => {
  const other = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
  const cases: [string, Plan, string][] = [
    // The address
    ['the tenant does not own the domain of the address', atMicrosoft(asha, { xms_edov: false }), 'no-address'],
    ['the flag is the word "false"', atMicrosoft(asha, { xms_edov: 'false' }), 'no-address'],
    ['the flag is 1', atMicrosoft(asha, { xms_edov: 1 }), 'no-address'],
    ['no flag at all (the claim was not added to the registration)', { ...atMicrosoft(asha), without: ['xms_edov'] }, 'no-address'],
    ['no address', { ...atMicrosoft(asha), without: ['email'] }, 'no-address'],
    ['the sign-in name is an address, but there is no "email"', { claims: { preferred_username: asha.email, upn: asha.email, unique_name: asha.email }, without: ['email'] }, 'no-address'],
    ['an address with a letter that only looks like "a"', atMicrosoft({ ...asha, email: 'аsha.rao@northwind.example' }), 'no-address'],
    ['an address that is a list', atMicrosoft(asha, { email: [asha.email] }), 'no-address'],
    // The account
    ['a personal account', atMicrosoft(asha, { tid: MICROSOFT_PERSONAL }), 'personal'],
    ['a guest in the tenant, with an invited address the tenant says is verified', atMicrosoft(asha, { acct: 1, xms_edov: true }), 'guest'],
    ['a guest, written as text', atMicrosoft(asha, { acct: '1' }), 'guest'],
    ['member or guest written as a word', atMicrosoft(asha, { acct: 'member' }), 'guest'],
    ['no word on member or guest (the claim was not added to the registration)', { ...atMicrosoft(asha), without: ['acct'] }, 'token'],
    ['no tenant', { ...atMicrosoft(asha), without: ['tid'] }, 'token'],
    ['a tenant that is not an id', atMicrosoft(asha, { tid: 'organizations', iss: `${issuers.microsoft.replace('/organizations/v2.0', '')}/organizations/v2.0` }), 'token'],
    // Who made it, for whom, and when
    ['made by another tenant than the one it names', atMicrosoft(asha, { iss: `${issuers.microsoft.replace('/organizations/v2.0', '')}/${other}/v2.0` }), 'token'],
    ['made by somebody else', atMicrosoft(asha, { iss: 'https://login.elsewhere.example/v2.0' }), 'token'],
    ['the issuer with the place for the tenant left in', atMicrosoft(asha, { iss: `${issuers.microsoft.replace('/organizations/v2.0', '')}/{tenantid}/v2.0` }), 'token'],
    ['made for another app', atMicrosoft(asha, { aud: 'another-app' }), 'token'],
    ['made for this app and another, with no word on which', atMicrosoft(asha, { aud: [clients.microsoft.id, 'another-app'] }), 'token'],
    ['made for this app, on behalf of another', atMicrosoft(asha, { azp: 'another-app' }), 'token'],
    ['past its end', atMicrosoft(asha, { exp: seconds() - 120 }), 'token'],
    ['made twenty minutes ago', atMicrosoft(asha, { iat: seconds() - 1200 }), 'token'],
    ['made in ten minutes from now', atMicrosoft(asha, { iat: seconds() + 600, nbf: seconds() }), 'token'],
    ['not yet good', atMicrosoft(asha, { nbf: seconds() + 600 }), 'token'],
    ['no end', { ...atMicrosoft(asha), without: ['exp'] }, 'token'],
    ['no time of making', { ...atMicrosoft(asha), without: ['iat'] }, 'token'],
    ['nobody named in it', { ...atMicrosoft(asha), without: ['sub'] }, 'token'],
    ['no issuer', { ...atMicrosoft(asha), without: ['iss'] }, 'token'],
    ['for another sign-in', atMicrosoft(asha, { nonce: 'the-nonce-of-another-sign-in' }), 'token'],
    ['for no sign-in in particular', { ...atMicrosoft(asha), without: ['nonce'] }, 'token'],
    // How it is signed
    ['signed with a key Microsoft does not publish, under a published name', { ...atMicrosoft(asha), sign: 'other-key' }, 'token'],
    ['signed with a key of an unknown name', { ...atMicrosoft(asha), sign: 'unknown-kid' }, 'token'],
    ['not signed', { ...atMicrosoft(asha), sign: 'none' }, 'token'],
    ['signed with the published key used as a password', { ...atMicrosoft(asha), sign: 'hs256' }, 'token'],
    ['signed with a key Microsoft publishes for personal accounts only', { ...atMicrosoft(asha), sign: 'foreign-key' }, 'token'],
    // The exchange
    ['the service is down', { ...atMicrosoft(asha), tokenAnswer: { status: 503, body: 'Service Unavailable' } }, 'service'],
    ['the service says no', { ...atMicrosoft(asha), tokenAnswer: { status: 400, body: { error: 'invalid_grant', error_description: 'AADSTS70008: The code has expired.' } } }, 'service'],
    ['an answer with no identity token', { ...atMicrosoft(asha), tokenAnswer: { status: 200, body: { token_type: 'Bearer', access_token: 'x' } } }, 'service'],
    ['an identity token that is not one', { ...atMicrosoft(asha), tokenAnswer: { status: 200, body: { id_token: 'not.a.token' } } }, 'token'],
    ['an identity token in one piece', { ...atMicrosoft(asha), tokenAnswer: { status: 200, body: { id_token: 'nonsense' } } }, 'token'],
  ];
  for (const [what, plan, kind] of cases) expect(await endOf(signInAt('microsoft', plan)), what).toBe(kind);

  // The same checks let the right answer through (so the table above fails for its reasons, not for a broken set-up).
  expect(await endOf(signInAt('microsoft', atMicrosoft(asha)))).toBe('signed in');
  // What only this browser's sign-in holds, and what only the app holds.
  expect(await endOf(signInAt('microsoft', atMicrosoft(asha), { verifier: random() })), 'another PKCE verifier').toBe('service');
  expect(await endOf(signInAt('microsoft', atMicrosoft(asha), { nonce: random() })), 'another nonce').toBe('token');
  expect(await endOf(signInAt('microsoft', atMicrosoft(asha), { secret: 'not-the-secret-of-the-app' })), "another app's secret").toBe('service');
  expect(await endOf(signInAt('microsoft', atMicrosoft(asha), { redirectUri: 'http://localhost:9999/api/session/callback/microsoft' })), 'another way back').toBe('service');
});

test('Google: who is believed, and who is not', async () => {
  const workspace = await signInAt('google', atGoogle(cara));
  expect(workspace).toMatchObject({ address: cara.email, name: 'Cara Lindt' });
  expect(workspace.subject).toMatch(/^1\d+$/);
  expect((await signInAt('google', atGoogle(dev))).address).toBe(dev.email);
  expect((await signInAt('google', atGoogle(cara, { email_verified: 'true' }))).address).toBe(cara.email);

  const cases: [string, Plan, string][] = [
    ['an address Google does not host (no "hd", not gmail.com)', atGoogle(cara, { hd: undefined }), 'no-address'],
    ['an address Google does not host, that ends like one it does', atGoogle({ ...cara, email: 'cara@notgmail.com' }, { hd: undefined }), 'no-address'],
    ['an address Google does not host, at a host that starts like one', atGoogle({ ...cara, email: 'cara@gmail.com.elsewhere.example' }, { hd: undefined }), 'no-address'],
    ['an address that is not verified', atGoogle(cara, { email_verified: false }), 'no-address'],
    ['a Gmail address that is not verified', atGoogle(dev, { email_verified: false }), 'no-address'],
    ['no word on whether it is verified', { ...atGoogle(cara), without: ['email_verified'] }, 'no-address'],
    ['an empty "hd"', atGoogle(cara, { hd: '' }), 'no-address'],
    ['no address', { ...atGoogle(cara), without: ['email'] }, 'no-address'],
    ['made by somebody else', atGoogle(cara, { iss: 'https://accounts.elsewhere.example' }), 'token'],
    ['made by Google as it is really named, which this stand-in is not', atGoogle(cara, { iss: 'accounts.google.com' }), 'token'],
    ['made for another app', atGoogle(cara, { aud: 'another-app', azp: 'another-app' }), 'token'],
    ['made for this app, on behalf of another', atGoogle(cara, { azp: 'another-app' }), 'token'],
    ['for another sign-in', atGoogle(cara, { nonce: 'the-nonce-of-another-sign-in' }), 'token'],
    ['past its end', atGoogle(cara, { exp: seconds() - 120 }), 'token'],
    ['signed with a key Google does not publish', { ...atGoogle(cara), sign: 'other-key' }, 'token'],
    ['not signed', { ...atGoogle(cara), sign: 'none' }, 'token'],
    ['the service is down', { ...atGoogle(cara), tokenAnswer: { status: 500, body: { error: 'server_error' } } }, 'service'],
  ];
  for (const [what, plan, kind] of cases) expect(await endOf(signInAt('google', plan)), what).toBe(kind);
  expect(await endOf(signInAt('google', atGoogle(cara)))).toBe('signed in');
});

// ------------------------------------------------- what is believed of GitHub (server/github.ts), by stand-in

test('GitHub: who is believed, and as which address', async () => {
  const one = await signInAt('github', atGitHub({ email: 'Eve.Tanaka@Contoso.example', name: '  Eve\n Tanaka\u0007 ' }, { id: 4242, login: 'eve-t' }));
  expect(one.address).toBe('eve.tanaka@contoso.example');
  expect(one.others).toEqual([]);
  expect(one.name).toBe('Eve Tanaka');
  // The lasting number of the account, then its name of today, for the log.
  expect(one.subject).toBe('4242 eve-t');
  // The number alone, as digits: what a person who is not invited is known by where GitHub is open to anyone.
  expect(one.account).toBe('4242');
  // No name set at GitHub: the name of the account.
  expect((await signInAt('github', atGitHub(eve, { name: null, login: 'eve-t' }))).name).toBe('eve-t');

  // Several addresses: every verified one is handed on, the primary one first. Never one that is not verified, never
  // GitHub's own no-reply address, never the same address twice, never a text that is no address.
  const many = await signInAt(
    'github',
    atGitHub(eve, {
      emails: [
        { email: 'eve@home.example', primary: false, verified: true },
        { email: 'never-opened@work.example', primary: false, verified: false },
        { email: eve.email, primary: true, verified: true },
        { email: '4242+eve-t@users.noreply.github.com', primary: false, verified: true },
        { email: 'EVE@home.example', primary: false, verified: true },
        { email: 'Eve Tanaka <eve@third.example>', primary: false, verified: true },
      ],
    }),
  );
  expect(many.address).toBe(eve.email);
  expect(many.others).toEqual(['eve@home.example']);
  // The primary address is not verified and another one is: that other one is the address.
  const second = await signInAt('github', atGitHub(eve, { emails: [{ email: 'eve@new.example', primary: true, verified: false }, { email: eve.email, primary: false, verified: true }] }));
  expect(second.address).toBe(eve.email);
  expect(second.others).toEqual([]);

  // What the app asked of GitHub: the code flow with PKCE, the one scope, always the choice of account; then the
  // account, its addresses, and the token deleted.
  await standIn.clear();
  await signInAt('github', atGitHub(eve));
  const seen = await standIn.seen();
  expect(seen.authorize).toHaveLength(1);
  expect(Object.keys(seen.authorize[0].query).sort()).toEqual(['client_id', 'code_challenge', 'code_challenge_method', 'prompt', 'redirect_uri', 'scope', 'state']);
  expect(seen.authorize[0].query).toMatchObject({ client_id: clients.github.id, redirect_uri: clients.github.redirectUri, scope: 'user:email', code_challenge_method: 'S256', prompt: 'select_account' });
  expect(seen.authorize[0].query.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(seen.token).toEqual([{ service: 'github', status: 200 }]);
  expect(seen.api.map((a) => `${a.method} ${a.path} ${a.status}`)).toEqual(['GET /user 200', 'GET /user/emails 200', 'DELETE /applications/:id/token 204']);
  expect(new Set(seen.api.map((a) => a.token)).size).toBe(1);
  expect(seen.forgotten).toEqual([seen.api[0].token]);
});

test('GitHub: an answer that is not believed, and why', async () => {
  const cases: [string, Plan, string][] = [
    // The addresses
    ['an account with no address', atGitHub(eve, { emails: [] }), 'no-address'],
    ['an address that is not verified', atGitHub(eve, { emails: [{ email: eve.email, primary: true, verified: false }] }), 'no-address'],
    ['verified as the word "true"', atGitHub(eve, { emails: [{ email: eve.email, primary: true, verified: 'true' }] }), 'no-address'],
    ['verified as the number 1', atGitHub(eve, { emails: [{ email: eve.email, primary: true, verified: 1 }] }), 'no-address'],
    ['no word on whether it is verified', atGitHub(eve, { emails: [{ email: eve.email, primary: true }] }), 'no-address'],
    ['the no-reply address of GitHub alone', atGitHub(eve, { emails: [{ email: '4242+eve-t@users.noreply.github.com', primary: true, verified: true }] }), 'no-address'],
    ['a text that is no address', atGitHub(eve, { emails: [{ email: `Eve <${eve.email}>`, primary: true, verified: true }] }), 'no-address'],
    ['an address that is not a text', atGitHub(eve, { emails: [{ email: { value: eve.email }, primary: true, verified: true }] }), 'no-address'],
    ['the person did not let the app read the addresses', atGitHub(eve, { scope: '' }), 'no-address'],
    ['the person let the app read something else', atGitHub(eve, { scope: 'read:user' }), 'no-address'],
    ['GitHub does not give the addresses', atGitHub(eve, { emailsAnswer: { status: 404, body: { message: 'Not Found' } } }), 'no-address'],
    // 403 and 429 are what GitHub says to too many calls: a trouble of the service, not of the person's address.
    ['GitHub forbids the addresses', atGitHub(eve, { emailsAnswer: { status: 403, body: { message: 'API rate limit exceeded' } } }), 'service'],
    ['too many calls for the addresses', atGitHub(eve, { emailsAnswer: { status: 429, body: {} } }), 'service'],
    ['too many calls for the account', atGitHub(eve, { userAnswer: { status: 429, body: {} } }), 'service'],
    ['GitHub forbids the account', atGitHub(eve, { userAnswer: { status: 403, body: {} } }), 'service'],
    ['rows of the list that are no rows, and no verified address among them', atGitHub(eve, { emailsAnswer: { status: 200, body: [null, 7, 'eve.tanaka@contoso.example', [], { email: null, verified: true }] } }), 'no-address'],
    ['the addresses are not a list', atGitHub(eve, { emailsAnswer: { status: 200, body: { email: eve.email, primary: true, verified: true } } }), 'token'],
    ['the addresses come with another status', atGitHub(eve, { emailsAnswer: { status: 206, body: [{ email: eve.email, primary: true, verified: true }] } }), 'token'],
    ['GitHub cannot give the addresses just now', atGitHub(eve, { emailsAnswer: { status: 502, body: {} } }), 'service'],
    // The account
    ['GitHub does not know the token', atGitHub(eve, { userAnswer: { status: 401, body: { message: 'Bad credentials' } } }), 'token'],
    ['an account without a number', atGitHub(eve, { id: null }), 'token'],
    ['a number written as text', atGitHub(eve, { id: '4242' }), 'token'],
    ['a number that is none', atGitHub(eve, { id: -1 }), 'token'],
    ['an account without a name', atGitHub(eve, { login: '' }), 'token'],
    ['GitHub cannot say whose token it is just now', atGitHub(eve, { userAnswer: { status: 503, body: {} } }), 'service'],
    // The exchange
    ['a token of another kind', atGitHub(eve, { tokenType: 'mac' }), 'token'],
    ['the primary address is not verified, in the words of GitHub', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { error: 'unverified_user_email', error_description: 'The user must have a verified primary email.' } } }, 'no-address'],
    ['GitHub refuses the code, with status 200 as it does', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.' } } }, 'service'],
    ['an answer without a token', { ...atGitHub(eve), tokenAnswer: { status: 200, body: {} } }, 'service'],
    ['a token with an error beside it', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { access_token: 'gho_made_up', token_type: 'bearer', scope: 'user:email', error: 'something' } } }, 'service'],
    ['an answer that is not JSON', { ...atGitHub(eve), tokenAnswer: { status: 200, body: 'access_token=gho_made_up&scope=user%3Aemail&token_type=bearer' } }, 'service'],
    ['GitHub is down', { ...atGitHub(eve), tokenAnswer: { status: 503, body: { message: 'Service unavailable' } } }, 'service'],
    // A token is what can stand in a header. A text with a line break in it is no token, and is sent nowhere.
    ['a token with a line break in it', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { access_token: 'gho_first\nsecond', token_type: 'bearer', scope: 'user:email' } } }, 'service'],
    ['a token with a blank in it', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { access_token: 'gho first', token_type: 'bearer', scope: 'user:email' } } }, 'service'],
    ['a token that is no text', { ...atGitHub(eve), tokenAnswer: { status: 200, body: { access_token: ['gho_x'], token_type: 'bearer', scope: 'user:email' } } }, 'service'],
  ];
  for (const [what, plan, kind] of cases) expect(await endOf(signInAt('github', plan)), what).toBe(kind);
  // What is believed all the same: rows that are no rows beside a good one; the wider scope "user"; the answer of
  // a newer app, whose token ends after eight hours and comes with a second one to renew it (never read here).
  const odd = atGitHub(eve, { emailsAnswer: { status: 200, body: [null, 7, 'text', { email: eve.email, primary: true, verified: true }] } });
  expect((await signInAt('github', odd)).address).toBe(eve.email);
  expect((await signInAt('github', atGitHub(eve, { scope: 'user' }))).address).toBe(eve.email);
  expect((await signInAt('github', atGitHub(eve, { tokenExtra: { expires_in: 28800, refresh_token: 'ghr_never_read', refresh_token_expires_in: 15897600 } }))).address).toBe(eve.email);
  // The exchange is guarded like the others: the PKCE verifier, the secret, the address to come back to.
  expect(await endOf(signInAt('github', atGitHub(eve), { verifier: random() })), 'a wrong PKCE verifier').toBe('service');
  expect(await endOf(signInAt('github', atGitHub(eve), { secret: 'not-the-secret' })), 'a wrong client secret').toBe('service');
  expect(await endOf(signInAt('github', atGitHub(eve), { redirectUri: 'http://localhost:9999/api/session/callback/github' })), 'another way back').toBe('service');
  expect(await endOf(signInAt('github', atGitHub(eve)))).toBe('signed in');
});

test('GitHub: the token is deleted as soon as it is read, also when the sign-in does not end well; a delete that fails stops nobody', async () => {
  await standIn.clear();
  expect(await endOf(signInAt('github', atGitHub(eve)))).toBe('signed in');
  expect(await endOf(signInAt('github', atGitHub(eve, { emails: [] })))).toBe('no-address');
  expect(await endOf(signInAt('github', atGitHub(eve, { userAnswer: { status: 401, body: {} } })))).toBe('token');
  expect(await endOf(signInAt('github', atGitHub(eve, { scope: '' })))).toBe('no-address');
  expect(await endOf(signInAt('github', atGitHub(eve, { tokenType: 'mac' })))).toBe('token');
  const seen = await standIn.seen();
  expect(seen.token).toHaveLength(5);
  expect(seen.forgotten).toHaveLength(5);
  expect(new Set(seen.forgotten).size).toBe(5);
  // After the delete the token reads nothing: the stand-in, like GitHub, no longer knows it.
  expect(seen.api.filter((a) => a.method === 'DELETE').every((a) => a.status === 204)).toBe(true);
  // GitHub cannot delete just now: the person is signed in all the same, and the log says so without the token.
  const said: string[] = [];
  expect((await signInAt('github', atGitHub(eve, { forgetStatus: 500 }), { log: (line) => said.push(line) })).address).toBe(eve.email);
  expect((await standIn.seen()).forgotten).toHaveLength(5);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain('GitHub did not delete the token of a sign-in (status 500).');
  expect(said[0]).not.toMatch(/gho_/);
  // A token that came with an error beside it is deleted too (the stand-in never made this one, and says so).
  said.length = 0;
  const beside = { ...atGitHub(eve), tokenAnswer: { status: 200, body: { access_token: 'gho_made_up_by_this_test', token_type: 'bearer', scope: 'user:email', error: 'something' } } };
  expect(await endOf(signInAt('github', beside, { log: (line) => said.push(line) }))).toBe('service');
  const after = await standIn.seen();
  expect(after.api[after.api.length - 1]).toMatchObject({ method: 'DELETE', status: 422, token: 's_test' });
  expect(said).toEqual([expect.stringContaining('GitHub did not delete the token of a sign-in (status 422).')]);
  expect(said[0]).not.toContain('gho_made_up_by_this_test');
});

test('GitHub at its own addresses: github.com for the sign-in, api.github.com for the account, and nothing else', async () => {
  expect(GITHUB_URL).toBe('https://github.com');
  expect(githubApiOf('https://github.com')).toBe('https://api.github.com');
  // GitHub itself, however the address is written.
  expect(githubApiOf('https://GitHub.com')).toBe('https://api.github.com');
  expect(githubApiOf('https://github.com:443')).toBe('https://api.github.com');
  // Not GitHub itself: a name that only starts or ends like it.
  expect(githubApiOf('https://github.com.elsewhere.example')).toBe('https://github.com.elsewhere.example/api/v3');
  expect(githubApiOf('https://notgithub.com')).toBe('https://notgithub.com/api/v3');
  // A GitHub Enterprise Server keeps its API under its own address.
  expect(githubApiOf('https://github.contoso.example')).toBe('https://github.contoso.example/api/v3');
  const asked: { url: string; method: string; headers: Record<string, string>; body: string; redirect: unknown; timed: boolean }[] = [];
  const reply = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    asked.push({ url, method: init?.method ?? 'GET', headers: Object.fromEntries(new Headers(init?.headers).entries()), body: String(init?.body ?? ''), redirect: init?.redirect, timed: init?.signal instanceof AbortSignal });
    if (url === 'https://github.com/login/oauth/access_token') return reply({ access_token: 'gho_the_token_of_this_test', token_type: 'bearer', scope: 'user:email' });
    if (url === 'https://api.github.com/user') return reply({ login: 'eve-t', id: 4242, name: 'Eve Tanaka', email: null });
    if (url === 'https://api.github.com/user/emails?per_page=100') return reply([{ email: eve.email, primary: true, verified: true, visibility: 'private' }]);
    if (url === 'https://api.github.com/applications/the-app/token') return reply(null, 204);
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;
  const way = createGitHubWay({ id: 'github', label: 'GitHub', issuer: GITHUB_URL, clientId: 'the-app', clientSecret: 'the-secret' }, { fetch: fetchFn });

  // The address the browser is sent to. Nothing is asked of GitHub to make it.
  const url = new URL(await way.authorizeUrl({ redirectUri: GITHUB_REDEEM.redirectUri, state: 'a-state', nonce: 'a-nonce', challenge: 'a-challenge' }));
  expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: 'the-app',
    redirect_uri: GITHUB_REDEEM.redirectUri,
    scope: 'user:email',
    state: 'a-state',
    code_challenge: 'a-challenge',
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  expect(asked).toHaveLength(0);

  const person = await way.redeem(GITHUB_REDEEM);
  expect(person).toEqual({ address: eve.email, others: [], name: 'Eve Tanaka', subject: '4242 eve-t', account: '4242' });
  expect(asked.map((a) => `${a.method} ${a.url}`)).toEqual([
    'POST https://github.com/login/oauth/access_token',
    'GET https://api.github.com/user',
    'GET https://api.github.com/user/emails?per_page=100',
    'DELETE https://api.github.com/applications/the-app/token',
  ]);
  // A redirect is never followed: the secret and the token go to the address asked, or nowhere.
  expect(asked.every((a) => a.redirect === 'error')).toBe(true);
  // Every call has a time limit of its own.
  expect(asked.every((a) => a.timed)).toBe(true);
  // The exchange: the code, the secret and the PKCE verifier, answered as JSON.
  expect(Object.fromEntries(new URLSearchParams(asked[0].body))).toEqual({ client_id: 'the-app', client_secret: 'the-secret', code: 'a-code', redirect_uri: GITHUB_REDEEM.redirectUri, code_verifier: 'a-verifier' });
  expect(asked[0].headers.accept).toBe('application/json');
  // The API: the token as GitHub wants it, the version of the API the calls were written for.
  for (const call of asked.slice(1, 3)) {
    expect(call.headers).toMatchObject({ authorization: 'Bearer gho_the_token_of_this_test', accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10', 'user-agent': 'Sicaya' });
  }
  // The delete: the app's own id and secret as name and password, the token in the body, and no Bearer line.
  expect(asked[3].headers.authorization).toBe(`Basic ${Buffer.from('the-app:the-secret').toString('base64')}`);
  expect(JSON.parse(asked[3].body)).toEqual({ access_token: 'gho_the_token_of_this_test' });
  // The secret is in the exchange and in the delete only; the token never goes to github.com after the exchange.
  expect(asked.slice(1, 3).every((a) => !a.body.includes('the-secret') && !JSON.stringify(a.headers).includes('the-secret'))).toBe(true);

  // GitHub that cannot be reached is a problem of the service.
  const dead = createGitHubWay({ id: 'github', label: 'GitHub', issuer: 'http://127.0.0.1:9/github', clientId: 'x', clientSecret: 'y' });
  expect(await endOf(dead.redeem(GITHUB_REDEEM))).toBe('service');
});

test('a service that cannot be reached, or answers from the wrong place, is a problem of the service', async () => {
  const dead = createWay({ id: 'google', label: 'Google', issuer: 'http://127.0.0.1:9/google', clientId: 'x', clientSecret: 'y' });
  expect(await endOf(dead.authorizeUrl({ redirectUri: 'http://localhost/cb', state: 's', nonce: 'n', challenge: 'c' }).then(() => ({}) as Person))).toBe('service');
  // The stand-in answers for Google under /google only: asked as another issuer, it does not describe that one.
  const wrong = createWay({ id: 'google', label: 'Google', issuer: `${issuers.google}/`, clientId: 'x', clientSecret: 'y' });
  expect(await endOf(wrong.authorizeUrl({ redirectUri: 'http://localhost/cb', state: 's', nonce: 'n', challenge: 'c' }).then(() => ({}) as Person))).toBe('service');
});

// ------------------------------------- the real addresses of the services, answered here (nothing leaves this computer)

interface Played {
  discovery: Record<string, unknown>;
  keys: Record<string, unknown>[];
  /** The claims of the identity token, given the form the app posted. */
  claims: (form: URLSearchParams) => Record<string, unknown>;
  signWith: ReturnType<typeof makeKey>;
}
/** A `fetch` that answers in the place of a service. `asked` lists what the app asked for. */
function play(played: () => Played) {
  const asked: string[] = [];
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    asked.push(url);
    const p = played();
    if (url.endsWith('/.well-known/openid-configuration')) return reply(p.discovery);
    if (url === p.discovery.jwks_uri) return reply({ keys: p.keys });
    if (url === p.discovery.token_endpoint) return reply({ token_type: 'Bearer', id_token: signedToken(p.signWith, p.claims(new URLSearchParams(String(init?.body)))) });
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;
  return { fetchFn, asked };
}
const GOOGLE_AT_HOME = {
  issuer: 'https://accounts.google.com',
  authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  token_endpoint: 'https://oauth2.googleapis.com/token',
  jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
};
const MICROSOFT_AT_HOME = {
  issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0',
  authorization_endpoint: 'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize',
  token_endpoint: 'https://login.microsoftonline.com/organizations/oauth2/v2.0/token',
  jwks_uri: 'https://login.microsoftonline.com/organizations/discovery/v2.0/keys',
};
const REDEEM = { redirectUri: 'https://app.example.com/api/session/callback/x', code: 'a-code', verifier: 'a-verifier', nonce: 'a-nonce' };

test('Google at its own addresses: its issuer is believed with and without "https://", and nothing that only looks like it', async () => {
  const key = makeKey('g-1');
  let iss = 'https://accounts.google.com';
  let discovery: Record<string, unknown> = GOOGLE_AT_HOME;
  const { fetchFn, asked } = play(() => ({
    discovery,
    keys: [key.jwk],
    signWith: key,
    claims: () => ({ iss, azp: 'the-app', aud: 'the-app', sub: '1234567890', email: cara.email, email_verified: true, hd: 'fabrikam.example', name: 'Cara Lindt', nonce: 'a-nonce', iat: seconds(), exp: seconds() + 3600 }),
  }));
  const way = () => createWay({ id: 'google', label: 'Google', issuer: GOOGLE_ISSUER, clientId: 'the-app', clientSecret: 'the-secret' }, { fetch: fetchFn });

  const url = new URL(await way().authorizeUrl({ redirectUri: REDEEM.redirectUri, state: 'a-state', nonce: 'a-nonce', challenge: 'a-challenge' }));
  expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: 'the-app',
    response_type: 'code',
    redirect_uri: REDEEM.redirectUri,
    scope: 'openid profile email',
    state: 'a-state',
    nonce: 'a-nonce',
    code_challenge: 'a-challenge',
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  expect(asked).toEqual(['https://accounts.google.com/.well-known/openid-configuration']);

  expect(await endOf(way().redeem(REDEEM))).toBe('signed in');
  iss = 'accounts.google.com';
  expect(await endOf(way().redeem(REDEEM))).toBe('signed in');
  for (const not of ['http://accounts.google.com', 'https://accounts.google.com/', 'https://accounts.google.com.elsewhere.example', 'accounts.google.com.elsewhere.example', 'https://ACCOUNTS.google.com']) {
    iss = not;
    expect(await endOf(way().redeem(REDEEM)), not).toBe('token');
  }
  iss = 'https://accounts.google.com';

  // What Google says of itself has to be Google's, over https.
  const bad: [string, Record<string, unknown>][] = [
    ['another issuer', { ...GOOGLE_AT_HOME, issuer: 'https://accounts.elsewhere.example' }],
    ['a token address on plain http', { ...GOOGLE_AT_HOME, token_endpoint: 'http://oauth2.googleapis.com/token' }],
    ['a key address on this computer', { ...GOOGLE_AT_HOME, jwks_uri: 'http://127.0.0.1:8873/google/oauth2/v3/certs' }],
    ['a sign-in address that is not one', { ...GOOGLE_AT_HOME, authorization_endpoint: 'javascript:alert(1)' }],
    ['no token address', { ...GOOGLE_AT_HOME, token_endpoint: undefined }],
    ['no issuer', { ...GOOGLE_AT_HOME, issuer: undefined }],
  ];
  for (const [what, doc] of bad) {
    discovery = doc;
    expect(await endOf(way().redeem(REDEEM)), what).toBe('service');
  }
});

test('Microsoft at its own addresses: the tenant of the token, of the issuer and of the key that signed must be one', async () => {
  const key = makeKey('m-1');
  const consumerKey = makeKey('m-consumers');
  let discovery: Record<string, unknown> = MICROSOFT_AT_HOME;
  let keys: Record<string, unknown>[] = [
    { ...key.jwk, issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0' },
    { ...consumerKey.jwk, issuer: `https://login.microsoftonline.com/${MICROSOFT_PERSONAL}/v2.0` },
  ];
  let signWith = key;
  let over: Record<string, unknown> = {};
  const { fetchFn } = play(() => ({
    discovery,
    keys,
    signWith,
    claims: () => ({
      ver: '2.0',
      iss: `https://login.microsoftonline.com/${TENANT}/v2.0`,
      aud: 'the-app',
      sub: 'a-pairwise-subject',
      oid: '00000000-0000-4000-8000-0000000000aa',
      tid: TENANT,
      name: 'Asha Rao',
      email: asha.email,
      xms_edov: true,
      acct: 0,
      nonce: 'a-nonce',
      iat: seconds(),
      exp: seconds() + 3600,
      ...over,
    }),
  }));
  const way = (authority = MICROSOFT_AUTHORITY) => createWay({ id: 'microsoft', label: 'Microsoft', issuer: authority, clientId: 'the-app', clientSecret: 'the-secret' }, { fetch: fetchFn });

  const person = await way().redeem(REDEEM);
  expect(person).toEqual({ address: asha.email, name: 'Asha Rao', subject: `${TENANT}/00000000-0000-4000-8000-0000000000aa` });

  // A key that Microsoft publishes for the tenant of personal accounts signs a token that names a work tenant.
  signWith = consumerKey;
  expect(await endOf(way().redeem(REDEEM)), 'the key of another issuer').toBe('token');
  // The same key on a token of its own tenant: a personal account.
  over = { tid: MICROSOFT_PERSONAL, iss: `https://login.microsoftonline.com/${MICROSOFT_PERSONAL}/v2.0` };
  expect(await endOf(way().redeem(REDEEM)), 'a personal account').toBe('personal');
  signWith = key;
  over = {};

  // A key whose issuer is one tenant signs for that tenant only.
  keys = [{ ...key.jwk, issuer: `https://login.microsoftonline.com/${TENANT}/v2.0` }];
  expect(await endOf(way().redeem(REDEEM)), 'the key of this very tenant').toBe('signed in');
  keys = [{ ...key.jwk, issuer: 'https://login.microsoftonline.com/7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f/v2.0' }];
  expect(await endOf(way().redeem(REDEEM)), 'the key of another tenant').toBe('token');
  keys = [{ ...key.jwk, issuer: 42 }];
  expect(await endOf(way().redeem(REDEEM)), 'a key whose issuer is not text').toBe('token');
  keys = [{ ...key.jwk, issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0' }];

  // The version 1 issuer of the same tenant is not the one asked for.
  over = { iss: `https://sts.windows.net/${TENANT}/` };
  expect(await endOf(way().redeem(REDEEM)), 'a version 1 issuer').toBe('token');
  over = {};

  // One tenant only (SICAYA_MICROSOFT_AUTHORITY): Microsoft then names that tenant as the issuer, and no other signs in.
  discovery = { ...MICROSOFT_AT_HOME, issuer: `https://login.microsoftonline.com/${TENANT}/v2.0` };
  const single = `https://login.microsoftonline.com/${TENANT}/v2.0`;
  expect(await endOf(way(single).redeem(REDEEM)), 'the one tenant').toBe('signed in');
  over = { tid: '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', iss: 'https://login.microsoftonline.com/7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f/v2.0' };
  expect(await endOf(way(single).redeem(REDEEM)), 'another tenant than the one').toBe('token');
  over = {};

  // What Microsoft says of itself has to be at Microsoft's own address, over https.
  const bad: [string, Record<string, unknown>][] = [
    ['an issuer elsewhere', { ...MICROSOFT_AT_HOME, issuer: 'https://login.elsewhere.example/{tenantid}/v2.0' }],
    ['an issuer on plain http', { ...MICROSOFT_AT_HOME, issuer: 'http://login.microsoftonline.com/{tenantid}/v2.0' }],
    ['an issuer that is not an address', { ...MICROSOFT_AT_HOME, issuer: '{tenantid}' }],
    ['a token address on plain http', { ...MICROSOFT_AT_HOME, token_endpoint: 'http://login.microsoftonline.com/organizations/oauth2/v2.0/token' }],
    ['a key address on this computer', { ...MICROSOFT_AT_HOME, jwks_uri: 'http://localhost:8873/keys' }],
  ];
  for (const [what, doc] of bad) {
    discovery = doc;
    expect(await endOf(way().redeem(REDEEM)), what).toBe('service');
  }
});

test('the keys of a service are asked again when a new one signs, but not more than once a minute', async () => {
  let clock = Date.now();
  const first = makeKey('k-1');
  const second = makeKey('k-2');
  let keys: Record<string, unknown>[] = [first.jwk];
  let signWith = first;
  const { fetchFn, asked } = play(() => ({
    discovery: GOOGLE_AT_HOME,
    keys,
    signWith,
    claims: () => ({ iss: 'https://accounts.google.com', aud: 'the-app', sub: '1', email: dev.email, email_verified: true, nonce: 'a-nonce', iat: Math.floor(clock / 1000), exp: Math.floor(clock / 1000) + 3600 }),
  }));
  const way = createWay({ id: 'google', label: 'Google', issuer: GOOGLE_ISSUER, clientId: 'the-app', clientSecret: 'the-secret' }, { fetch: fetchFn, now: () => clock });
  const keyAsks = () => asked.filter((u) => u === GOOGLE_AT_HOME.jwks_uri).length;
  const aboutAsks = () => asked.filter((u) => u.endsWith('/.well-known/openid-configuration')).length;

  expect(await endOf(way.redeem(REDEEM))).toBe('signed in');
  expect(await endOf(way.redeem(REDEEM))).toBe('signed in');
  expect([aboutAsks(), keyAsks()]).toEqual([1, 1]); // asked once, then kept

  // Google starts signing with a new key. Within the minute the keys are not asked again: the token is not believed.
  keys = [first.jwk, second.jwk];
  signWith = second;
  clock += 30_000;
  expect(await endOf(way.redeem(REDEEM))).toBe('token');
  expect(keyAsks()).toBe(1);
  // After the minute they are, and the new key is known.
  clock += 31_000;
  expect(await endOf(way.redeem(REDEEM))).toBe('signed in');
  expect(keyAsks()).toBe(2);
  // A key that is taken away is no longer believed once the keys are asked again (twelve hours at most).
  keys = [second.jwk];
  signWith = first;
  clock += 12 * 60 * 60 * 1000;
  expect(await endOf(way.redeem(REDEEM))).toBe('token');
  expect([aboutAsks(), keyAsks()]).toEqual([2, 3]);
});

test('sign-ins that start at the same moment ask the service to describe itself once', async () => {
  const about = '/.well-known/openid-configuration';
  const config = { id: 'google' as const, label: 'Google', issuer: issuers.google, clientId: clients.google.id, clientSecret: clients.google.secret };
  const start = () => ({ redirectUri: clients.google.redirectUri, state: random(), nonce: random(), challenge: challengeOf(random()) });

  let asks = 0;
  const slow: typeof fetch = async (input, init) => {
    if (String(input).endsWith(about)) {
      asks++;
      await new Promise((r) => setTimeout(r, 150));
    }
    return fetch(input, init);
  };
  const way = createWay(config, { fetch: slow });
  const urls = await Promise.all(Array.from({ length: 8 }, () => way.authorizeUrl(start())));
  expect(urls.every((u) => u.startsWith(`${issuers.google}/`))).toBe(true);
  expect(new Set(urls).size, 'each sign-in still has its own state').toBe(8);
  expect(asks).toBe(1);
  await way.authorizeUrl(start());
  expect(asks, 'and what it said is kept').toBe(1);

  // A service that does not answer: the sign-ins that wait together fail together, and the next one asks again.
  let down = true;
  let asksWhileDown = 0;
  const flaky: typeof fetch = async (input, init) => {
    if (String(input).endsWith(about)) {
      asksWhileDown++;
      if (down) {
        await new Promise((r) => setTimeout(r, 50));
        throw new Error('no route to the service');
      }
    }
    return fetch(input, init);
  };
  const other = createWay(config, { fetch: flaky });
  const ends = await Promise.all(
    Array.from({ length: 5 }, () =>
      other.authorizeUrl(start()).then(
        () => 'started',
        (err) => (err instanceof SignInProblem ? err.kind : `not a sign-in problem: ${String(err)}`),
      ),
    ),
  );
  expect(ends).toEqual(['service', 'service', 'service', 'service', 'service']);
  expect(asksWhileDown).toBe(1);
  down = false;
  expect(await other.authorizeUrl(start())).toContain(`${issuers.google}/`);
  expect(asksWhileDown).toBe(2);
});

// ---------------------------------------------------------------------------------------------------------------
// The limits of a hosted copy (server/limits.ts), the block list (server/blocked.ts), and what the stores hold to
// (server/stores.ts). No app runs here: the parts are tried on their own.

test('limits: each has a number it starts with, and a setting that is a whole number in its range', () => {
  expect(hostedOf(GOOD)!.limits).toEqual({ companies: 5, runs: 100, casesARun: 50, casesAMinute: 200, busySeconds: 15, dataMb: 24, openPeople: 100 });
  expect(hostedOf(GOOD)!.blockedFile).toBeNull();
  const set = hostedOf({
    ...GOOD,
    SICAYA_LIMIT_COMPANIES: ' 12 ',
    SICAYA_LIMIT_RUNS: '1',
    SICAYA_LIMIT_CASES_A_RUN: '2000',
    SICAYA_LIMIT_CASES_A_MINUTE: '100000',
    SICAYA_LIMIT_BUSY_SECONDS: '60',
    SICAYA_LIMIT_DATA_MB: '4',
    SICAYA_LIMIT_OPEN_PEOPLE: '0',
    SICAYA_BLOCKED_FILE: ' /etc/sicaya/blocked.txt ',
  })!;
  expect(set.limits).toEqual({ companies: 12, runs: 1, casesARun: 2000, casesAMinute: 100000, busySeconds: 60, dataMb: 4, openPeople: 0 });
  expect(set.blockedFile).toBe('/etc/sicaya/blocked.txt');
  expect(LIMIT_SETTINGS.map((s) => s.name)).toEqual(['SICAYA_LIMIT_COMPANIES', 'SICAYA_LIMIT_RUNS', 'SICAYA_LIMIT_CASES_A_RUN', 'SICAYA_LIMIT_CASES_A_MINUTE', 'SICAYA_LIMIT_BUSY_SECONDS', 'SICAYA_LIMIT_DATA_MB', 'SICAYA_LIMIT_OPEN_PEOPLE']);

  // Anything that is not a whole number in the range stops the start, and is never read as a number near it.
  const wrong: [string, string][] = [
    ['SICAYA_LIMIT_COMPANIES', '0'],
    ['SICAYA_LIMIT_COMPANIES', '1001'],
    ['SICAYA_LIMIT_COMPANIES', '-1'],
    ['SICAYA_LIMIT_COMPANIES', '5.0'],
    ['SICAYA_LIMIT_COMPANIES', '1e2'],
    ['SICAYA_LIMIT_COMPANIES', '0x10'],
    ['SICAYA_LIMIT_COMPANIES', 'five'],
    ['SICAYA_LIMIT_COMPANIES', '5 5'],
    ['SICAYA_LIMIT_RUNS', '0'],
    ['SICAYA_LIMIT_RUNS', '10001'],
    ['SICAYA_LIMIT_CASES_A_RUN', '0'],
    ['SICAYA_LIMIT_CASES_A_RUN', '2001'],
    ['SICAYA_LIMIT_CASES_A_MINUTE', '0'],
    ['SICAYA_LIMIT_BUSY_SECONDS', '0'],
    ['SICAYA_LIMIT_BUSY_SECONDS', '61'],
    ['SICAYA_LIMIT_BUSY_SECONDS', '1.5'],
    ['SICAYA_LIMIT_DATA_MB', '3'],
    ['SICAYA_LIMIT_DATA_MB', '1025'],
    ['SICAYA_LIMIT_OPEN_PEOPLE', '-0'],
    ['SICAYA_LIMIT_OPEN_PEOPLE', '100001'],
    ['SICAYA_LIMIT_OPEN_PEOPLE', 'unlimited'],
  ];
  for (const [name, value] of wrong) {
    const message = problemsOf({ ...GOOD, [name]: value });
    expect(message, `${name}=${value}`).toContain('The hosted copy (SICAYA_HOSTED) cannot start:');
    expect(message, `${name}=${value}`).toContain(`- ${name} is "${value}". It is `);
    expect(message, `${name}=${value}`).toContain('a whole number from ');
  }
  // Every wrong one is named in the one message.
  const all = problemsOf({ ...GOOD, SICAYA_LIMIT_COMPANIES: 'x', SICAYA_LIMIT_DATA_MB: 'y' });
  expect(all).toContain('SICAYA_LIMIT_COMPANIES is "x".');
  expect(all).toContain('SICAYA_LIMIT_DATA_MB is "y".');
  // A run of as many cases as one run may hold has to fit into a minute.
  expect(problemsOf({ ...GOOD, SICAYA_LIMIT_CASES_A_MINUTE: '49' })).toContain('SICAYA_LIMIT_CASES_A_MINUTE (49) is less than SICAYA_LIMIT_CASES_A_RUN (50): a run of that many cases could never start.');
  expect(hostedOf({ ...GOOD, SICAYA_LIMIT_CASES_A_MINUTE: '50' })!.limits.casesAMinute).toBe(50);
  // On a laptop there are no limits at all: the settings do not exist there (and one of them alone stops the start).
  expect(hostedOf({})).toBeNull();
});

test('the block list: GitHub accounts by their number and plain addresses, nothing else', () => {
  const list = readBlockList(
    ['\uFEFF# Never signed in.', 'github:4242', 'GitHub:77  # the second account', '', 'Mallory.Vance@Elsewhere.example', 'github:042', 'github:', 'github:12x', 'mallory-v', '4242', 'github: 5', 'a@b', 'ok@example.com # with a note'].join('\r\n'),
  );
  expect([...list.accounts]).toEqual(['4242', '77']);
  expect([...list.addresses]).toEqual(['mallory.vance@elsewhere.example', 'ok@example.com']);
  // A number with a leading zero, a name of an account, a bare number: none is guessed at, each line is named.
  expect(list.skipped).toEqual([6, 7, 8, 9, 10, 11, 12]);
  expect(readBlockList('')).toEqual({ addresses: new Set(), accounts: new Set(), skipped: [] });

  // A copy without a block list blocks nobody and reads no file.
  const none = createBlocked(null);
  expect(none).toBe(NOBODY_BLOCKED);
  expect(none.account('4242')).toBe(false);
  expect(none.address('mallory.vance@elsewhere.example')).toBe(false);
  expect(none.count()).toBe(0);
});

test('the block list is read again when the file changes; a named list that is not there stops the start', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-blocked-'));
  const file = path.join(dir, 'blocked.txt');
  try {
    expect(() => createBlocked(file)).toThrow(`The block list ${file} (SICAYA_BLOCKED_FILE) cannot be read:`);
    fs.writeFileSync(file, 'github:4242\n');
    let clock = 1_000_000;
    const lines: string[] = [];
    const blocked = createBlocked(file, { now: () => clock, log: (line) => void lines.push(line) });
    expect(lines).toEqual(['Block list: 1 entry is never signed in (1 GitHub account, 0 addresses).']);
    expect(blocked.account('4242')).toBe(true);
    expect(blocked.account('4243')).toBe(false);
    expect(blocked.account('04242')).toBe(false);
    expect(blocked.address('asha.rao@northwind.example')).toBe(false);

    // A change counts two seconds after the list was last looked at, without a restart.
    fs.writeFileSync(file, 'github:4242\nasha.rao@northwind.example\nnot an entry\n');
    clock += 1_000;
    expect(blocked.address('asha.rao@northwind.example')).toBe(false);
    clock += 1_500;
    expect(blocked.address('Asha.Rao@northwind.example ')).toBe(true);
    expect(blocked.count()).toBe(2);
    expect(lines[1]).toBe('Block list: 2 entries are never signed in (1 GitHub account, 1 address). Line 3 is neither a plain address nor "github:" and a number, and was left out.');

    // A file that cannot be read later blocks whoever it blocked: nobody comes back in because a file went away.
    fs.rmSync(file);
    clock += 3_000;
    expect(blocked.account('4242')).toBe(true);
    expect(blocked.address('asha.rao@northwind.example')).toBe(true);
    expect(lines[2]).toContain('cannot be read');
    expect(lines[2]).toContain('The list as it was last read stays in use.');
    clock += 3_000;
    expect(blocked.account('4242')).toBe(true);
    expect(lines).toHaveLength(3); // said once
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the block list ends a session at the next request: by its address for anybody, by the number of the GitHub account for a person who is not invited', () => {
  const invitedList = new Set(['asha.rao@northwind.example']);
  const invited = { has: (a: string) => invitedList.has(a), count: () => invitedList.size, addresses: () => [...invitedList] };
  const addresses = new Set<string>();
  const accounts = new Set<string>();
  const blocked = { address: (a: string) => addresses.has(a), account: (n: string) => accounts.has(n), count: () => addresses.size + accounts.size };
  const signer = createSigner(SECRET);
  const home = 'https://github.com';
  const sessions = createSessions(people(), { signer, invited, blocked, days: 7, secure: false, githubOpen: home });
  const asCookie = (data: Record<string, unknown>) => `sicaya_session=${signer.seal('session', data, 3600)}`;
  const asha = { id: userIdOf('asha.rao@northwind.example'), name: 'Asha Rao', email: 'asha.rao@northwind.example' };
  const mallory = { id: githubUserIdOf(home, '5150'), name: 'Mallory Vance', email: 'mallory.vance@elsewhere.example' };
  const ashaCookie = asCookie({ v: 1, ...asha });
  const malloryCookie = asCookie({ v: 1, ...mallory, via: 'github', account: '5150' });
  expect(readAs(sessions, ashaCookie)).toEqual(asha);
  expect(readAs(sessions, malloryCookie)).toEqual(mallory);

  // The account of a person who is not invited: out, and nobody else with it.
  accounts.add('5150');
  expect(readAs(sessions, malloryCookie)).toBeNull();
  expect(readAs(sessions, ashaCookie)).toEqual(asha);
  accounts.clear();
  expect(readAs(sessions, malloryCookie)).toEqual(mallory);
  // Her address: out as well. The number of somebody else's account does nothing to her.
  addresses.add('mallory.vance@elsewhere.example');
  accounts.add('5151');
  expect(readAs(sessions, malloryCookie)).toBeNull();
  addresses.clear();
  expect(readAs(sessions, malloryCookie)).toEqual(mallory);

  // An invited address on the block list: the block list comes first.
  addresses.add('asha.rao@northwind.example');
  expect(readAs(sessions, ashaCookie)).toBeNull();
  addresses.clear();
  expect(readAs(sessions, ashaCookie)).toEqual(asha);
  // An invited session carries no account, whichever service it came through: a number on the list is never matched
  // against it. To keep an invited person out, the owner takes their address off the invitation list or puts the
  // address on the block list; the number of a GitHub account stops that account at its next sign-in.
  accounts.add('undefined').add('5150').add('4242');
  expect(readAs(sessions, ashaCookie)).toEqual(asha);

  // The other addresses the service vouched for at the sign-in are in the session, and any of them ends it.
  accounts.clear();
  const also = ['asha@home.example', 'a.rao@old.example'];
  const ashaGitHub = asCookie({ v: 1, ...asha, also });
  const malloryTwo = asCookie({ v: 1, ...mallory, via: 'github', account: '5150', also: ['m.vance@work.example'] });
  expect(readAs(sessions, ashaGitHub)).toEqual(asha);
  expect(readAs(sessions, malloryTwo)).toEqual(mallory);
  addresses.add('a.rao@old.example');
  expect(readAs(sessions, ashaGitHub)).toBeNull();
  // Her session from a service that vouched for the invited address alone goes on.
  expect(readAs(sessions, ashaCookie)).toEqual(asha);
  expect(readAs(sessions, malloryTwo)).toEqual(mallory);
  addresses.clear();
  addresses.add('m.vance@work.example');
  expect(readAs(sessions, malloryTwo)).toBeNull();
  expect(readAs(sessions, malloryCookie)).toEqual(mallory);
  expect(readAs(sessions, ashaGitHub)).toEqual(asha);
  addresses.clear();
  // A list of other addresses that is not what the app writes makes the whole session unbelieved.
  for (const wrong of [[], 'asha@home.example', ['Asha@Home.example'], [asha.email], ['asha@home.example', 'asha@home.example'], [7], Array.from({ length: ALSO_MOST + 1 }, (_, i) => `a${i}@home.example`), [`${'a'.repeat(ALSO_LETTERS)}@home.example`]]) {
    expect(readAs(sessions, asCookie({ v: 1, ...asha, also: wrong })), JSON.stringify(wrong).slice(0, 60)).toBeNull();
  }
  // What a sign-in writes: the others in the order given, plain, none twice, never the named one, only as many as fit.
  expect(alsoOf('asha.rao@northwind.example', ['asha.rao@northwind.example', 'Asha@Home.example', 'asha@home.example', 'not an address', 'a.rao@old.example'])).toEqual(['asha@home.example', 'a.rao@old.example']);
  expect(alsoOf('asha.rao@northwind.example')).toEqual([]);
  expect(alsoOf('x@example.com', Array.from({ length: 30 }, (_, i) => `a${i}@home.example`))).toHaveLength(ALSO_MOST);
  const long = Array.from({ length: 6 }, (_, i) => `${String(i).repeat(190)}@home.example`);
  expect(alsoOf('x@example.com', long).join('').length).toBeLessThanOrEqual(ALSO_LETTERS);
  expect(alsoOf('x@example.com', long).length).toBeLessThan(6);
  // And a session made by the app carries them: sign in, then block the second address.
  const made = answer();
  sessions.create(made.res, asha, undefined, ['asha.rao@northwind.example', 'asha@home.example']);
  const madeCookie = made.cookies[0].split(';')[0];
  expect(readAs(sessions, madeCookie)).toEqual(asha);
  addresses.add('asha@home.example');
  expect(readAs(sessions, madeCookie)).toBeNull();
  addresses.clear();

  expect(isNewcomerId(mallory.id)).toBe(true);
  expect(isNewcomerId(asha.id)).toBe(false);
  for (const id of ['demo', 'g-', 'g-xyz', `g-${'a'.repeat(31)}`, `g-${'a'.repeat(33)}`, `G-${'a'.repeat(32)}`, `u-${'a'.repeat(32)}`]) expect(isNewcomerId(id), id).toBe(false);
});

test.describe('what the stores hold to', () => {
  // The saved files of these tests, in a folder of their own beside the app's (server/persist.ts names it by the port).
  const PORT = 'guards-limits';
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
  const gid = (n: number) => githubUserIdOf('https://github.com', String(n));
  const start = (store: Store, id: string) => {
    store.companies.get(id)!.status = 'running';
  };
  const savedStatusOf = (owner: string, id: string) => new Map<string, { status: string }>(JSON.parse(fs.readFileSync(stateFile(owner), 'utf8')).companies).get(id)?.status;

  test('memory has a ceiling: past it a store that is on disk leaves, used lately or not, and when none can, the next person waits', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    let clock = 1_000_000;
    const stores = createStores({ maxInMemory: 2, mostInMemory: 3, idleMs: 60_000, realMode: false, now: () => clock });
    const a = stores.of('visitor-a');
    start(a, 'tarnwell');
    stores.of('visitor-b');
    // The third comes while the first two were used a moment ago: the limit gives way, as it always did.
    clock += 100;
    stores.of('visitor-c');
    expect(stores.count()).toBe(3);
    expect(fs.existsSync(stateFile('visitor-a'))).toBe(false);
    // The fourth: the ceiling. The longest unused leaves, saved, though it was used a moment ago.
    clock += 100;
    stores.of('visitor-d');
    expect(stores.count()).toBe(3);
    expect(savedStatusOf('visitor-a', 'tarnwell')).toBe('running');
    // It comes back with its data, and another one leaves for it.
    clock += 100;
    expect(stores.of('visitor-a').companies.get('tarnwell')!.status).toBe('running');
    expect(stores.count()).toBe(3);

    // Everybody in the middle of a request: nobody can leave, so one more person is asked to wait. Nothing is lost.
    const held = ['visitor-a', 'visitor-c', 'visitor-d'].map((id) => stores.use(id));
    expect(stores.count()).toBe(3);
    let said: unknown;
    try {
      stores.use('visitor-e');
    } catch (err) {
      said = err;
    }
    expect(said).toBeInstanceOf(Unavailable);
    expect((said as Unavailable).kind).toBe('busy');
    expect((said as Unavailable).message).toBe('Sicaya is busy just now. Try again in a moment.');
    expect(stores.count()).toBe(3);
    // Somebody already in memory is still served.
    expect(stores.use('visitor-a').store).toBe(held[0].store);
    for (const h of held) h.done();
    held[0].done(); // twice does nothing
    clock += 100;
    expect(() => stores.use('visitor-e').done()).not.toThrow();
    expect(stores.count()).toBe(3);
  });

  test('people who are not invited: a place is taken at the first request, and there are only so many', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    let free: number | null = 10 * 1024 * 1_048_576;
    const limits = { dataBytes: 20 * 1_048_576, openPeople: 2, isNewcomer: isNewcomerId, freeBytes: () => free };
    const stores = createStores({ limits });
    const invited = userIdOf('asha.rao@northwind.example');
    expect(stores.roomFor(gid(1))).toBe('room');
    stores.of(gid(1));
    // Their file is written at once, though they changed nothing: they count from this moment.
    expect(fs.existsSync(stateFile(gid(1)))).toBe(true);
    expect(stores.roomFor(gid(1))).toBe('known');
    stores.of(gid(2));
    expect(stores.roomFor(gid(3))).toBe('full');
    let said: unknown;
    try {
      stores.of(gid(3));
    } catch (err) {
      said = err;
    }
    expect(said).toBeInstanceOf(Unavailable);
    expect((said as Unavailable).kind).toBe('full');
    expect(fs.existsSync(stateFile(gid(3)))).toBe(false);
    expect(stores.count()).toBe(2);
    // The limit says nothing about invited people, and an invited person takes no place.
    expect(stores.roomFor(invited)).toBe('room');
    stores.of(invited);
    expect(fs.existsSync(stateFile(invited))).toBe(false); // written at their first change, as always
    expect(stores.roomFor(gid(3))).toBe('full');

    // The count is of the files: a restart forgets nobody, and lets nobody in for it.
    const later = createStores({ limits });
    expect(later.count()).toBe(0);
    expect(later.roomFor(gid(1))).toBe('known');
    expect(later.roomFor(gid(3))).toBe('full');
    expect(() => later.of(gid(2))).not.toThrow();
    // The owner deletes a file: the place is free again.
    fs.rmSync(stateFile(gid(1)));
    expect(later.roomFor(gid(3))).toBe('room');
    // A disk with little room left takes no new person, whatever the count; people who hold data are still served.
    free = 150 * 1_048_576;
    expect(later.roomFor(gid(3))).toBe('full');
    expect(later.roomFor(gid(2))).toBe('known');
    expect(later.roomFor(invited)).toBe('room');
    free = null; // room that cannot be told is not taken for none
    expect(later.roomFor(gid(3))).toBe('room');
    // No room at all for new people (0): those who are here stay.
    const closed = createStores({ limits: { ...limits, openPeople: 0, freeBytes: () => null } });
    expect(closed.roomFor(gid(9))).toBe('full');
    expect(closed.roomFor(gid(2))).toBe('known');
    // Without limits (a laptop) everybody has room, and no file is written before a change.
    const laptop = createStores();
    expect(laptop.roomFor(gid(9))).toBe('room');
    laptop.of(gid(9));
    expect(fs.existsSync(stateFile(gid(9)))).toBe(false);
  });

  test('a change that cannot be saved is taken back: the store leaves memory unsaved, and is never written again', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const id = userIdOf('asha.rao@northwind.example');
    const roomy = createStores({ limits: { dataBytes: 20 * 1_048_576, openPeople: 5, isNewcomer: isNewcomerId, freeBytes: () => null } });
    const first = roomy.use(id);
    start(first.store, 'tarnwell');
    expect(first.keep()).toBe('saved');
    first.done();
    const sizeBefore = fs.statSync(stateFile(id)).size;

    // The same person on a copy whose limit their data does not fit: the save says so and writes nothing.
    const tight = createStores({ limits: { dataBytes: 1024, openPeople: 5, isNewcomer: isNewcomerId, freeBytes: () => null } });
    const second = tight.use(id);
    expect(second.store.companies.get('tarnwell')!.status).toBe('running');
    start(second.store, 'larkstone');
    const noise = console.error;
    console.error = () => undefined;
    try {
      expect(second.keep()).toBe('too-large');
      expect(fs.statSync(stateFile(id)).size).toBe(sizeBefore);
      expect(savedStatusOf(id, 'larkstone')).toBe('not-started');
      second.drop();
      expect(tight.count()).toBe(0);
      // The dropped store holds a change its person was told is gone: it never reaches the disk.
      expect(second.keep()).toBe('failed');
      second.drop(); // twice does nothing
      second.done();
      // The next request starts from what is on disk.
      const third = tight.use(id);
      expect(third.store).not.toBe(second.store);
      expect(third.store.companies.get('larkstone')!.status).toBe('not-started');
      expect(third.store.companies.get('tarnwell')!.status).toBe('running');
      third.done();

      // A disk that does not take the file: "failed", the file saved before stays, no half-made file is left.
      const fourth = roomy.use(id);
      start(fourth.store, 'meridian');
      const inTheWay = `${stateFile(id)}.${process.pid}.tmp`;
      fs.mkdirSync(inTheWay);
      expect(fourth.keep()).toBe('failed');
      fs.rmdirSync(inTheWay);
      expect(savedStatusOf(id, 'meridian')).toBe('not-started');
      expect(fourth.keep()).toBe('saved');
      expect(savedStatusOf(id, 'meridian')).toBe('running');
      fourth.done();
    } finally {
      console.error = noise;
    }
    expect(fs.readdirSync(stateDir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  const MB = 1_048_576;
  /** The limits the stores of a hosted copy keep; the disk says nothing about its room unless a test makes it. */
  const hostedLimits = (more: Partial<StoreLimits> = {}): StoreLimits => ({ dataBytes: 20 * MB, openPeople: 5, isNewcomer: isNewcomerId, freeBytes: () => null, ...more });
  const invitedId = (name: string) => userIdOf(`${name}@northwind.example`);
  const answerOf = (fn: () => void): number | string => {
    try {
      fn();
      return 'ok';
    } catch (err) {
      return (err as { status?: number }).status ?? String(err);
    }
  };
  const quietly = <T,>(fn: () => T): T => {
    const noise = console.error;
    console.error = () => undefined;
    try {
      return fn();
    } finally {
      console.error = noise;
    }
  };
  const unavailable = (fn: () => void): Unavailable['kind'] | 'served' => {
    try {
      fn();
      return 'served';
    } catch (err) {
      if (err instanceof Unavailable) return err.kind;
      throw err;
    }
  };

  test('a hosted copy counts memory in bytes: past the ceiling people leave memory, the longest unused first, and nothing is written for it', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    let clock = 1_000_000;
    const weight = new Map<Store, number>();
    const stores = createStores({
      maxInMemory: 100,
      idleMs: 60_000,
      realMode: false,
      now: () => clock,
      limits: hostedLimits({ memoryBytes: 10 * MB, weigh: (store) => weight.get(store) ?? 4 * MB }),
    });
    const [a, b, c, d, e] = ['mem-a', 'mem-b', 'mem-c', 'mem-d', 'mem-e'].map(invitedId);
    /** One request of a person; `grows` is what their data weighs when the request is over. */
    const visit = (id: string, grows?: number): Store => {
      const held = stores.use(id);
      if (grows) weight.set(held.store, grows);
      held.done();
      return held.store;
    };
    const first = visit(a);
    visit(b);
    expect(stores.count()).toBe(2); // 8 MB of 10
    // A third person is let in though the first two were at work a moment ago; once that request is over the data of
    // all three would take 12 MB, so the one unused the longest leaves. Far fewer people than the count allows.
    clock += 100;
    visit(c);
    expect(stores.count()).toBe(2);
    // Nothing was written for it: an invited person who changed nothing has no file, and needs none.
    expect(fs.existsSync(stateFile(a))).toBe(false);
    // The one who left comes back, from the starting data, and the next longest unused leaves.
    clock += 100;
    const again = visit(a);
    expect(again).not.toBe(first);
    expect(stores.count()).toBe(2); // c and a
    // A person's data grows while they work (they open the records of a company): weighed after each request.
    clock += 100;
    visit(c, 9 * MB);
    expect(stores.count()).toBe(1);
    // From two thirds of the ceiling, a person who was away for a minute leaves first when another one comes.
    clock += 61_000;
    visit(d);
    expect(stores.count()).toBe(1);
    // A person in the middle of a request never leaves memory: the other one does, the moment their request is over.
    const working = stores.use(d);
    visit(e, 8 * MB);
    expect(stores.count()).toBe(1);
    expect(stores.use(d).store).toBe(working.store);
    working.done();

    // When the data of people in the middle of a request fills the ceiling, the next person is asked to wait.
    const small = createStores({ maxInMemory: 100, idleMs: 60_000, realMode: false, now: () => clock, limits: hostedLimits({ memoryBytes: 3 * MB, weigh: () => 4 * MB }) });
    const held = small.use(a);
    expect(unavailable(() => small.use(b))).toBe('busy');
    expect(small.count()).toBe(1);
    held.done();
    expect(unavailable(() => small.use(b).done())).toBe('served');
    // The ceiling unless set: 45% of the heap of the process, which Node sizes from the memory it is given.
    expect(MEMORY_SHARE).toBe(0.45);
    expect(heapBytes()).toBeGreaterThan(32 * MB);
  });

  test('the heap people\'s data is counted against is the part that holds it, not the whole heap V8 names', () => {
    // No option: what V8 says. In a container of 512 MB that is 259 MB, of which 3 are for short-lived objects.
    expect(heapBytes([], 259 * MB)).toBe(259 * MB);
    expect(heapBytes(['--enable-source-maps', ''], 259 * MB)).toBe(259 * MB);
    // The long-lived part set by hand: V8 then names 288 MB for a heap that holds 96 MB of data.
    expect(heapBytes(['--max-old-space-size=96'], 288 * MB)).toBe(96 * MB);
    expect(heapBytes(['--max_old_space_size=96'], 288 * MB)).toBe(96 * MB);
    expect(heapBytes(['--max-old-space-size', '96', '--enable-source-maps'], 288 * MB)).toBe(96 * MB);
    // The last one given counts (NODE_OPTIONS first, then the command line), as for Node itself.
    expect(heapBytes(['--max-old-space-size=64', '--max-old-space-size=128'], 320 * MB)).toBe(128 * MB);
    // Never more than the whole heap, and an option that is no number changes nothing.
    expect(heapBytes(['--max-old-space-size=4096'], 300 * MB)).toBe(300 * MB);
    expect(heapBytes(['--max-old-space-size=lots'], 259 * MB)).toBe(259 * MB);
    expect(heapBytes(['--max-old-space-size=0'], 259 * MB)).toBe(259 * MB);
    expect(heapBytes(['--max-old-space-size'], 259 * MB)).toBe(259 * MB);
    expect(heapBytes(['--max-semi-space-size=96'], 259 * MB)).toBe(259 * MB);
  });

  test('the memory estimate holds against the real heap: people take no more than memoryOf says of them', () => {
    test.setTimeout(120_000);
    // The collector on demand, without starting Node with an option: the heap is then only what is still held.
    v8.setFlagsFromString('--expose-gc');
    const collect = vm.runInNewContext('gc') as () => void;
    const used = () => {
      collect();
      collect();
      return process.memoryUsage().heapUsed;
    };
    const stores = createStores({ maxInMemory: 1000, limits: hostedLimits({ memoryBytes: Number.MAX_SAFE_INTEGER }) });
    const people = 12;
    const held: ReturnType<typeof stores.use>[] = [];
    const base = used();
    for (let i = 0; i < people; i++) held.push(stores.use(invitedId(`weigh-${i}`)));
    const fresh = (used() - base) / people;
    // Each looks at every company: its tools on Connect, what Look inside shows beside a record, the products and
    // the words of the run pages are then read into their store, as the routes do it (server/routes).
    for (const h of held) {
      const connect = h.store.slot('connect-files', () => new Map<string, unknown>()).get();
      const inside = h.store.slot('inside-files', () => new Map<string, unknown>()).get();
      for (const id of h.store.companies.keys()) {
        connect.set(id, readSeedIfExists(`connect/${id}.json`) ?? {});
        inside.set(id, readSeedIfExists(`inside/${id}.json`) ?? {});
      }
      h.store.slot('products', () => readSeed('products.json')).get();
      h.store.slot('connect-products', () => readSeedIfExists('products.json')).get();
      h.store.slot('packs', () => readSeed('packs.json')).get();
      h.store.slot('runPageWords', () => readSeed('run-page.json')).get();
      h.store.slot('runOperations', () => readSeed<{ order: string[] }>('run-script/operations.json').order).get();
    }
    const looked = (used() - base) / people;
    // Each looks around Thornmere: its records are then held twice, as they started and as they are now.
    for (const h of held) companyRecords(h.store, 'thornmere');
    const looking = (used() - base) / people;
    /** What one more thing costs one of them: on the real heap, and by the estimate. */
    const grows = (store: Store, more: () => void) => {
      const real = used();
      const said = memoryOf(store);
      more();
      return { real: used() - real, said: memoryOf(store) - said };
    };
    const ownFrom = (store: Store, from: string, records: boolean) => {
      for (let k = 1; k <= 5; k++) {
        store.companies.set(`own-${from}-${k}`, { ...structuredClone(store.companies.get(from)!), id: `own-${from}-${k}`, own: true, startsFrom: from });
        if (records) companyRecords(store, `own-${from}-${k}`);
      }
    };
    // Five companies of their own started from Thornmere, each with its records open: the most the limits allow.
    const most = held[0].store;
    const thornmere = grows(most, () => ownFrom(most, 'thornmere', true));
    // Five started from Tarnwell, the company with the most cases (it has no records).
    const tarnwell = grows(held[1].store, () => ownFrom(held[1].store, 'tarnwell', false));
    // Twenty runs of fifty cases.
    const runner = held[2].store;
    start(runner, 'thornmere');
    const fifty = runner.companies.get('thornmere')!.cases!.slice(0, 50).map((c) => c.id);
    const made: unknown[] = [];
    const runs = grows(runner, () => {
      for (let i = 0; i < 20; i++) made.push(startRun(runner, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: fifty }, Date.UTC(2027, 0, 20, 10, i)));
    });
    expect(made).toHaveLength(20);
    expect(runs.said).toBe((made as { cases: unknown[] }[]).reduce((n, run) => n + runBytes(run), 0));
    expect(tarnwell.said).toBe(5 * runner.companies.get('tarnwell')!.cases!.length * OWN_CASE_BYTES);

    const said = { fresh: PERSON_BYTES, looking: memoryOf(held[3].store), filled: memoryOf(most) };
    const filled = looking + thornmere.real;
    const mb = (n: number) => (n / MB).toFixed(2);
    // The heaviest runs one person can keep: a hundred runs of the twenty heaviest cases of Thornmere, the ones with
    // a proof written out. A count of cases says far too little of them, so a run is weighed by what it holds.
    const sizer = createStore(null);
    start(sizer, 'thornmere');
    const everyCase = sizer.companies.get('thornmere')!.cases!.map((c) => c.id);
    const sized: { id: string; letters: number }[] = [];
    for (let i = 0; i < everyCase.length; i += 50) {
      const run = startRun(sizer, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: everyCase.slice(i, i + 50) }, Date.UTC(2027, 0, 21, 10, 0, i));
      for (const c of run.cases) sized.push({ id: c.caseId, letters: JSON.stringify(c).length });
    }
    sized.sort((a, b) => b.letters - a.letters);
    expect(sized[0].letters, 'a case with its proof written out').toBeGreaterThan(2000);
    const heaviest = sized.slice(0, KEPT_CASES_A_RUN).map((s) => s.id);
    start(most, 'thornmere');
    const heavyRuns: { cases: unknown[] }[] = [];
    const heavy = grows(most, () => {
      for (let i = 0; i < 100; i++) heavyRuns.push(startRun(most, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: heaviest }, Date.UTC(2027, 0, 22, 10, 0, i)));
    });
    const heavyLetters = JSON.stringify(heavyRuns).length;
    expect(heavy.said).toBe(heavyRuns.reduce((n, run) => n + runBytes(run), 0));
    const everything = memoryOf(most);
    const report =
      `a person takes ${mb(fresh)} MB, ${mb(looked)} once they looked at every company (the estimate says ${mb(said.fresh)}), after Thornmere ${mb(looking)} (${mb(said.looking)}), ` +
      `with five companies of their own from Thornmere ${mb(filled)} (${mb(said.filled)}); five from Tarnwell add ${mb(tarnwell.real)} (${mb(tarnwell.said)}), ` +
      `twenty runs of fifty cases ${mb(runs.real)} (${mb(runs.said)}); the heaviest hundred runs, of twenty cases, ${mb(heavy.real)} (${mb(heavy.said)}; ${mb(heavyLetters)} as text); ` +
      `a person who filled every limit ${mb(filled + heavy.real)} (${mb(everything)})`;
    console.log(`Memory, measured: ${report}.`);
    // Never more than the estimate: the ceiling of server/stores.ts counts on it. When this fails the starting data
    // has grown: measure again and raise the numbers of memoryOf (server/limits.ts).
    expect(fresh, report).toBeLessThanOrEqual(said.fresh);
    expect(looked, report).toBeLessThanOrEqual(said.fresh);
    expect(heavy.real, report).toBeLessThanOrEqual(heavy.said);
    expect(looking, report).toBeLessThanOrEqual(said.looking);
    expect(filled, report).toBeLessThanOrEqual(said.filled);
    expect(tarnwell.real, report).toBeLessThanOrEqual(tarnwell.said);
    expect(runs.real, report).toBeLessThanOrEqual(runs.said);
    // And not far under it, or people would leave memory long before they have to.
    expect(fresh, report).toBeGreaterThan(said.fresh * 0.6);
    expect(looking, report).toBeGreaterThan(said.looking * 0.6);
    expect(filled, report).toBeGreaterThan(said.filled * 0.6);
    expect(looked, report).toBeGreaterThan(said.fresh * 0.6);
    expect(heavy.real, report).toBeGreaterThan(heavy.said * 0.6);
    // A person who filled every limit: five such companies, and the heaviest hundred runs. The figure the README and
    // the chart give for it.
    expect(everything / MB, report).toBeGreaterThan(25);
    expect(everything / MB, report).toBeLessThan(28);
    // The same person read back from their file takes no more than the estimate either, and their file is what one
    // person saves at the most.
    if (PERSIST) {
      expect(held[0].keep()).toBe('saved');
      const savedMb = fs.statSync(stateFile(invitedId('weigh-0'))).size / MB;
      const again = createStores({ maxInMemory: 1000, limits: hostedLimits({ memoryBytes: Number.MAX_SAFE_INTEGER }) });
      const before = used();
      const back = again.use(invitedId('weigh-0'));
      const backReal = used() - before;
      const backSaid = memoryOf(back.store);
      const backReport = `read back from a file of ${savedMb.toFixed(2)} MB that person takes ${mb(backReal)} MB (the estimate says ${mb(backSaid)})`;
      console.log(`Memory, measured: ${backReport}.`);
      expect(backReal, backReport).toBeLessThanOrEqual(backSaid);
      expect(backSaid, backReport).toBe(everything);
      // Under the data limit a hosted copy starts with (24 MB), with room to spare.
      expect(savedMb, backReport).toBeLessThan(20);
      back.done();
    }
    for (const h of held) h.done();
  });

  test('a hosted copy: data that leaves memory is not written, unless the rest of a refused change may be in it; a disk that fails holds nobody in memory', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    let clock = 2_000_000;
    // Room for one person: whoever comes sends the one before out of memory.
    const options = (more: Partial<StoreLimits> = {}) => ({ maxInMemory: 100, idleMs: 0, realMode: false, now: () => clock, limits: hostedLimits({ memoryBytes: 6 * MB, weigh: () => 4 * MB, ...more }) });
    const stores = createStores(options());
    const [asha2, ben2, cara2] = ['leave-asha', 'leave-ben', 'leave-cara'].map(invitedId);
    const sendAway = (which = stores) => {
      clock += 10;
      which.use(ben2).done();
      expect(which.count()).toBe(1);
    };
    // A change, written before its answer (the app does that, server/app.ts).
    let held = stores.use(asha2);
    start(held.store, 'tarnwell');
    expect(held.keep()).toBe('saved');
    held.done();
    // Then something that is in memory only: what a read worked out. It is not written when she leaves memory,
    clock += 10;
    held = stores.use(asha2);
    start(held.store, 'larkstone');
    held.done();
    const writtenAt = fs.statSync(stateFile(asha2)).mtimeMs;
    sendAway();
    expect(fs.statSync(stateFile(asha2)).mtimeMs).toBe(writtenAt);
    expect(savedStatusOf(asha2, 'larkstone')).toBe('not-started');
    // and her next request starts from what is on disk.
    clock += 10;
    held = stores.use(asha2);
    expect(held.store.companies.get('tarnwell')!.status).toBe('running');
    expect(held.store.companies.get('larkstone')!.status).toBe('not-started');
    // Ben, who changed nothing, left without a file.
    expect(fs.existsSync(stateFile(ben2))).toBe(false);
    // A change that was refused part of the way wrote nothing (it must not cost a save): what it left in memory is
    // written once, when she leaves.
    start(held.store, 'meridian');
    held.unsaved();
    held.done();
    sendAway();
    expect(savedStatusOf(asha2, 'meridian')).toBe('running');
    // The same with a disk that does not take the file: she leaves memory all the same, and nothing is thrown.
    clock += 10;
    held = stores.use(asha2);
    start(held.store, 'larkstone');
    held.unsaved();
    held.done();
    const inTheWay = `${stateFile(asha2)}.${process.pid}.tmp`;
    fs.mkdirSync(inTheWay);
    quietly(() => sendAway());
    fs.rmdirSync(inTheWay);
    expect(savedStatusOf(asha2, 'larkstone')).toBe('not-started');
    expect(savedStatusOf(asha2, 'meridian')).toBe('running');
    // Data larger than one person keeps is not written on the way out either: no file ever passes the limit.
    const tight = createStores(options({ dataBytes: 1024 }));
    held = tight.use(cara2);
    start(held.store, 'tarnwell');
    held.unsaved();
    held.done();
    quietly(() => sendAway(tight));
    expect(fs.existsSync(stateFile(cara2))).toBe(false);
    expect(fs.readdirSync(stateDir).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  test('a hosted copy: putting the data back leaves the saved file where it is, so a save that fails loses nothing and no place', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const stores = createStores({ limits: hostedLimits({ openPeople: 1 }) });
    const noor = gid(21);
    let held = stores.use(noor);
    start(held.store, 'tarnwell');
    expect(held.keep()).toBe('saved');
    held.done();
    // POST /api/reset: the store goes back to the starting data; the file is still the one saved before.
    held = stores.use(noor);
    held.store.reset();
    expect(held.store.companies.get('tarnwell')!.status).toBe('not-started');
    expect(savedStatusOf(noor, 'tarnwell')).toBe('running');
    // The disk does not take the new file: the change is taken back, as any other (server/app.ts).
    const inTheWay = `${stateFile(noor)}.${process.pid}.tmp`;
    fs.mkdirSync(inTheWay);
    expect(quietly(() => held.keep())).toBe('failed');
    fs.rmdirSync(inTheWay);
    held.drop();
    held.done();
    // She still holds what she had, and her place: a person who is not invited without a file would be a new one.
    expect(savedStatusOf(noor, 'tarnwell')).toBe('running');
    expect(stores.roomFor(noor)).toBe('known');
    expect(stores.roomFor(gid(22))).toBe('full');
    held = stores.use(noor);
    expect(held.store.companies.get('tarnwell')!.status).toBe('running');
    // With a disk that works the starting data is written over the file.
    held.store.reset();
    expect(held.keep()).toBe('saved');
    held.done();
    expect(savedStatusOf(noor, 'tarnwell')).toBe('not-started');
    expect(stores.roomFor(noor)).toBe('known');
    // On a laptop putting the data back deletes the file, as it always did.
    const laptop = createStores().of('visitor-reset');
    start(laptop, 'tarnwell');
    expect(laptop.save!()).toBe(true);
    expect(fs.existsSync(stateFile('visitor-reset'))).toBe(true);
    laptop.reset();
    expect(fs.existsSync(stateFile('visitor-reset'))).toBe(false);
  });

  test('a person who is not invited, whose file cannot be written, gets no place and holds no memory', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const stores = createStores({ limits: hostedLimits({ openPeople: 1 }) });
    const id = gid(31);
    const inTheWay = `${stateFile(id)}.${process.pid}.tmp`;
    fs.mkdirSync(inTheWay, { recursive: true });
    expect(quietly(() => unavailable(() => stores.use(id)))).toBe('full');
    expect(stores.count()).toBe(0);
    expect(fs.existsSync(stateFile(id))).toBe(false);
    expect(stores.roomFor(id)).toBe('room');
    fs.rmdirSync(inTheWay);
    expect(unavailable(() => stores.use(id).done())).toBe('served');
    expect(fs.existsSync(stateFile(id))).toBe(true);
    expect(stores.roomFor(gid(32))).toBe('full');
  });

  test('a person who is not invited, whose file does not hold valid saved data, keeps their place: a new file is written at once', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const id = gid(41);
    createStores({ limits: hostedLimits({ openPeople: 1 }) }).use(id).done();
    expect(fs.existsSync(stateFile(id))).toBe(true);
    // The file is there but is not saved data (a disk fault, a hand that slipped). A copy that starts now:
    fs.writeFileSync(stateFile(id), '{ this is not saved data');
    const stores = createStores({ limits: hostedLimits({ openPeople: 1 }) });
    expect(stores.roomFor(id)).toBe('known');
    expect(quietly(() => unavailable(() => stores.use(id).done()))).toBe('served');
    // The broken file was moved aside for the owner to look at, and a new one holds the place.
    const names = fs.readdirSync(path.dirname(stateFile(id)));
    expect(names.filter((n) => n.startsWith(`${id}.json.unreadable-`))).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(stateFile(id), 'utf8')).version).toBe(1);
    // So a copy that starts later still knows them, and the one place is still theirs.
    const later = createStores({ limits: hostedLimits({ openPeople: 1 }) });
    expect(later.roomFor(id)).toBe('known');
    expect(later.roomFor(gid(42))).toBe('full');
  });

  test('half-written files a save left behind are removed when asked, and nothing else is', () => {
    test.skip(!PERSIST, 'Nothing is kept on disk in this run.');
    const id = invitedId('sweep');
    createStores({ limits: hostedLimits() }).use(id).keep();
    const dir = path.dirname(stateFile(id));
    const leftover = path.join(dir, `${id}.json.4242.tmp`);
    const other = path.join(dir, `${gid(51)}.json.7.tmp`);
    const aside = path.join(dir, `${id}.json.unreadable-1`);
    const folder = path.join(dir, `${gid(52)}.json.9.tmp`);
    for (const file of [leftover, other, aside]) fs.writeFileSync(file, '{"half": ');
    fs.mkdirSync(folder);
    expect(sweepTemps()).toBe(2);
    expect(fs.readdirSync(dir).sort()).toEqual([`${id}.json`, `${id}.json.unreadable-1`, `${gid(52)}.json.9.tmp`].sort());
    expect(sweepTemps()).toBe(0);
    fs.rmdirSync(folder);
  });

  test('the cases a person started within a minute are counted for the person: their data leaving memory, or being put back, starts no new minute', () => {
    const limits: Limits = { companies: 2, runs: 3, casesARun: 4, casesAMinute: 6, busySeconds: 60, dataMb: 24, openPeople: 100 };
    const stores = createStores({ limits: hostedLimits() });
    const her = invitedId('minute-her');
    const clock = 1_900_000_000_000;
    const startRunOf = (store: Store, n: number, cases: number, at: number) => {
      const id = `run-minute-${n}`;
      store.runs.set(id, { id, createdAt: new Date(at).toISOString(), seq: n, cases: Array.from({ length: cases }, () => ({})) } as never);
      afterRunStart(store, limits, id, () => false, at);
    };
    let held = stores.use(her);
    startRunOf(held.store, 1, 4, clock);
    expect(answerOf(() => checkRunRoom(held.store, limits, 3, clock + 1000))).toBe(429);
    // Her data leaves memory unsaved (a save failed) and is read back: another store, the same person, the same count.
    const before = held.store;
    held.drop();
    held.done();
    held = stores.use(her);
    expect(held.store).not.toBe(before);
    expect(answerOf(() => checkRunRoom(held.store, limits, 3, clock + 2000))).toBe(429);
    expect(answerOf(() => checkRunRoom(held.store, limits, 2, clock + 2000))).toBe('ok');
    // Putting her data back does not start the minute again.
    held.store.reset();
    expect(answerOf(() => checkRunRoom(held.store, limits, 3, clock + 3000))).toBe(429);
    // Another person is not held by it.
    const him = stores.use(invitedId('minute-him'));
    expect(answerOf(() => checkRunRoom(him.store, limits, 4, clock + 3000))).toBe('ok');
    // A minute after the run was started the count is gone.
    expect(answerOf(() => checkRunRoom(held.store, limits, 4, clock + 60_000))).toBe('ok');
    held.done();
    him.done();
  });

  test('a run never gets the number of a run that was dropped', () => {
    const limits: Limits = { companies: 2, runs: 3, casesARun: 4, casesAMinute: 1000, busySeconds: 60, dataMb: 24, openPeople: 100 };
    const numbersOf = (keepOnly: Limits | undefined): number[] => {
      const store = createStore(null);
      start(store, 'thornmere');
      const caseId = store.companies.get('thornmere')!.cases![0].id;
      const numbers: number[] = [];
      for (let i = 0; i < 9; i++) {
        const at = Date.UTC(2027, 0, 20, 10, 0, i);
        const run = startRun(store, { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: [caseId] }, at);
        afterRunStart(store, keepOnly, run.id, () => false, at);
        numbers.push(Number(run.id.slice(run.id.lastIndexOf('-') + 1)));
      }
      expect([...store.runs.values()].filter((r) => !r.seeded)).toHaveLength(keepOnly ? keepOnly.runs : 9);
      return numbers;
    };
    // A hosted copy keeps the newest three: by the count alone the eighth run would have been "4" again.
    expect(numbersOf(limits)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // On a laptop nothing is dropped, and the numbers are what they always were.
    expect(numbersOf(undefined)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('one person: so many companies of their own, so many cases a run and a minute, and only the newest runs are kept', () => {
    const stores = createStores();
    const store = stores.of('visitor-limits');
    const limits: Limits = { companies: 2, runs: 3, casesARun: 4, casesAMinute: 10, busySeconds: 60, dataMb: 24, openPeople: 100 };
    // No limits (a laptop): nothing is refused, nothing is counted, nothing is dropped.
    expect(answerOf(() => checkCompanyRoom(store, undefined))).toBe('ok');
    expect(companyRoomLeft(store, undefined)).toBeUndefined();
    expect(answerOf(() => checkRunRoom(store, undefined, 5000))).toBe('ok');

    // Companies: the ones that ship with the app are not counted.
    expect(companyRoomLeft(store, limits)).toBe(2);
    const own = (id: string) => store.companies.set(id, { ...store.companies.get('tarnwell')!, id, name: id, own: true });
    own('mine-1');
    expect(companyRoomLeft(store, limits)).toBe(1);
    expect(answerOf(() => checkCompanyRoom(store, limits))).toBe('ok');
    own('mine-2');
    expect(companyRoomLeft(store, limits)).toBe(0);
    expect(answerOf(() => checkCompanyRoom(store, limits))).toBe(409);
    expect(companiesFullText(2)).toBe('You have 2 companies of your own, the most one person keeps in this preview.');
    expect(companiesFullText(1)).toBe('You have 1 company of your own, the most one person keeps in this preview.');

    // Runs: the seeded ones are never counted or dropped; of the person's own the newest are kept.
    const seeded = [...store.runs.keys()];
    expect(seeded.length).toBeGreaterThan(0);
    let clock = 1_800_000_000_000;
    const playing = new Set<string>();
    const run = (n: number, cases = 1) => {
      const id = `run-test-${n}`;
      store.runs.set(id, { id, createdAt: new Date(clock + n).toISOString(), seq: n, cases: Array.from({ length: cases }, () => ({})) } as never);
      afterRunStart(store, limits, id, (other) => playing.has(other), clock);
      return id;
    };
    const mine = () => [...store.runs.keys()].filter((id) => id.startsWith('run-test-'));
    // A run holds so many cases, whatever was started before.
    expect(answerOf(() => checkRunRoom(store, limits, 4, clock))).toBe('ok');
    expect(answerOf(() => checkRunRoom(store, limits, 5, clock))).toBe(400);
    run(1, 4);
    run(2, 4);
    // Eight cases started within the minute: two more fit, three do not; a minute later they do.
    expect(answerOf(() => checkRunRoom(store, limits, 2, clock + 30_000))).toBe('ok');
    expect(answerOf(() => checkRunRoom(store, limits, 3, clock + 30_000))).toBe(429);
    clock += 61_000;
    expect(answerOf(() => checkRunRoom(store, limits, 4, clock))).toBe('ok');
    run(3);
    expect(mine()).toEqual(['run-test-1', 'run-test-2', 'run-test-3']);
    // One more run than a person keeps: the oldest is dropped.
    run(4);
    expect(mine()).toEqual(['run-test-2', 'run-test-3', 'run-test-4']);
    for (const id of seeded) expect(store.runs.has(id), id).toBe(true);
    // A run still playing is never dropped: the next oldest goes in its place.
    playing.add('run-test-2');
    run(5);
    expect(mine()).toEqual(['run-test-2', 'run-test-4', 'run-test-5']);
    // Nothing can go (all playing): one more than the limit is kept for the moment, never the new one dropped.
    playing.add('run-test-4').add('run-test-5');
    run(6);
    expect(mine()).toEqual(['run-test-2', 'run-test-4', 'run-test-5', 'run-test-6']);
    playing.clear();
    run(7);
    expect(mine()).toEqual(['run-test-5', 'run-test-6', 'run-test-7']);

    // The cases over all kept runs have a ceiling too (KEPT_CASES_A_RUN for each run of the limit: 60 here), so
    // large runs do not pile up: with two runs of 30 cases kept, a third sends the oldest away though only 3 are kept.
    expect(KEPT_CASES_A_RUN).toBe(20);
    clock += 120_000;
    run(8, 30);
    run(9, 30);
    expect(mine()).toEqual(['run-test-8', 'run-test-9']);
    run(10, 30);
    expect(mine()).toEqual(['run-test-9', 'run-test-10']);
  });
});

test('one person has only so many answers under way at once: an answer that is out, or whose connection is gone, gives its place back', () => {
  const answering = () => {
    const listeners: (() => void)[] = [];
    return { writableFinished: false, destroyed: false, on: (_event: 'close', fn: () => void) => void listeners.push(fn), close: () => listeners.forEach((fn) => fn()) };
  };
  const answers = createAnswers(3);
  const mine = [answering(), answering(), answering()];
  expect(answers.full('u-1')).toBe(false);
  for (const res of mine) answers.add('u-1', res);
  expect(answers.count('u-1')).toBe(3);
  expect(answers.full('u-1')).toBe(true);
  // Each person has their own count.
  expect(answers.full('u-2')).toBe(false);
  // The connection closes: one place back.
  mine[0].close();
  expect(answers.count('u-1')).toBe(2);
  expect(answers.full('u-1')).toBe(false);
  answers.add('u-1', answering());
  expect(answers.full('u-1')).toBe(true);
  // An answer that is out in full, or whose connection is gone, no longer counts, with or without its "close".
  mine[1].writableFinished = true;
  expect(answers.full('u-1')).toBe(false);
  mine[2].destroyed = true;
  expect(answers.count('u-1')).toBe(1);
  mine[1].close();
  mine[2].close();
  expect(answers.count('u-1')).toBe(1);
  // What the app starts with, and far more than the pages ask for at once.
  expect(ANSWERS_AT_ONCE).toBe(24);
  const whole = createAnswers();
  for (let i = 0; i < 23; i++) whole.add('u-9', answering());
  expect(whole.full('u-9')).toBe(false);
  whole.add('u-9', answering());
  expect(whole.full('u-9')).toBe(true);
});

test("each person's share of the app's time: past it they wait until enough of what they took is a minute old", () => {
  let clock = 5_000_000;
  const share = createShare(2, () => clock);
  expect(share.wait('u-a')).toBe(0);
  share.add('u-a', 1500);
  // The request that takes a person over their share is still answered: they wait from the next one.
  expect(share.wait('u-a')).toBe(0);
  clock += 10_000;
  share.add('u-a', 700);
  // 2.2 seconds within the minute: served again when the first 1.5 are a minute old, 50 seconds from now.
  expect(share.wait('u-a')).toBe(50);
  expect(share.wait('u-b')).toBe(0);
  clock += 49_500;
  expect(share.wait('u-a')).toBe(1);
  clock += 500;
  expect(share.wait('u-a')).toBe(0);
  // Requests within one second count as one entry, so a person's list stays short.
  share.add('u-a', 400);
  share.add('u-a', 400);
  share.add('u-a', 600);
  expect(share.wait('u-a')).toBe(10);
  // A request that took no time counts nothing, and nobody is listed for it.
  share.add('u-b', 0);
  share.add('u-b', -5);
  share.add('u-b', Number.NaN);
  expect(share.count()).toBe(1);
  // A person who took nothing for a minute is forgotten.
  clock += 61_000;
  share.add('u-c', 1);
  expect(share.count()).toBe(1);
  expect(share.wait('u-a')).toBe(0);
  // 60 seconds in a minute is no limit, and nothing is counted then.
  const none = createShare(60, () => clock);
  none.add('u-a', 10_000_000);
  expect(none.wait('u-a')).toBe(0);
  expect(none.count()).toBe(0);
  // A clock set back does not leave a person waiting for ever.
  const back = createShare(1, () => clock);
  back.add('u-a', 5000);
  expect(back.wait('u-a')).toBe(60);
  clock -= 120_000;
  expect(back.wait('u-a')).toBe(0);
  expect(SHARE_TEXT).toBe('You are using this preview faster than it serves one person. Wait a moment, then try again.');
});

test('about how much memory one person takes: a person, every record they hold, their own companies and the runs they keep', () => {
  const store = createStore(null);
  expect(memoryOf(store)).toBe(PERSON_BYTES);
  // Looking around Thornmere opens its records: held as they started and as they are now.
  let held = 0;
  for (const sets of companyRecords(store, 'thornmere').now.values()) for (const set of sets) held += set.records.length;
  expect(held).toBeGreaterThan(1000);
  expect(memoryOf(store)).toBe(PERSON_BYTES + held * RECORD_BYTES);
  // A company without records adds nothing. A company of one's own adds its cases, and its records once they are open.
  companyRecords(store, 'tarnwell');
  expect(memoryOf(store)).toBe(PERSON_BYTES + held * RECORD_BYTES);
  const cases = store.companies.get('thornmere')!.cases!.length;
  store.companies.set('mine', { ...structuredClone(store.companies.get('thornmere')!), id: 'mine', own: true, startsFrom: 'thornmere' });
  expect(memoryOf(store)).toBe(PERSON_BYTES + held * RECORD_BYTES + cases * OWN_CASE_BYTES);
  companyRecords(store, 'mine');
  const withMine = PERSON_BYTES + 2 * held * RECORD_BYTES + cases * OWN_CASE_BYTES;
  expect(memoryOf(store)).toBe(withMine);
  // A run they keep adds itself and its cases; the runs that ship with the app are part of every person.
  expect([...store.runs.values()].some((r) => r.seeded)).toBe(true);
  // It is weighed by what it holds, as text, and once: only a run that gained cases is weighed again.
  const weighed = { id: 'run-weighed', cases: [{}, {}, {}] as unknown[], note: '' };
  store.runs.set('run-weighed', weighed as never);
  const first = RUN_BYTES + Math.ceil(JSON.stringify(weighed).length * RUN_TEXT_SHARE);
  expect(runBytes(weighed)).toBe(first);
  expect(memoryOf(store)).toBe(withMine + first);
  weighed.note = 'x'.repeat(500);
  expect(memoryOf(store)).toBe(withMine + first);
  weighed.cases.push({ proof: 'y'.repeat(3000) });
  const second = RUN_BYTES + Math.ceil(JSON.stringify(weighed).length * RUN_TEXT_SHARE);
  expect(second - first).toBeGreaterThan(3500 * RUN_TEXT_SHARE);
  expect(memoryOf(store)).toBe(withMine + second);
  store.runs.delete('run-weighed');
  expect(memoryOf(store)).toBe(withMine);
  // A store that cannot say which records it holds weighs without them.
  expect(memoryOf({ ...store, held: undefined })).toBe(PERSON_BYTES + cases * OWN_CASE_BYTES);
  expect(memoryOf({ ...store, held: () => 'not a map' })).toBe(PERSON_BYTES + cases * OWN_CASE_BYTES);
});
