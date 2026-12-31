// The hosted copy on the BUILT app: the checks the hosted tests (npm run test:hosted) cannot make, because here the
// app is stopped and started again, with saving ON. Microsoft, Google and GitHub are played by the stand-in of the tests
// (e2e-hosted/stand-in.ts); no real account and no real sign-in service is used. Everything goes through HTTP:
//   1. with a setting missing or wrong the app does not start: it says what is wrong, ends with code 1, and listens
//      on nothing (it never comes up as the open demo);
//   2. invited people sign in, and each one's data is saved to a file of their own, named after their user id;
//   3. a restart keeps them signed in, and keeps their data;
//   4. an address taken off the invitation list is signed out without a restart; put back, it is in again;
//   5. another session secret signs everybody out; the length of a sign-in follows SICAYA_SESSION_DAYS;
//   6. GitHub open to anyone (SICAYA_GITHUB_OPEN=1): a person who is not invited signs in with GitHub and gets a file
//      of their own, named after their GitHub account; Microsoft still refuses them; a restart keeps them; with the
//      switch off again they are out, and their file is kept;
//   7. the limits (server/limits.ts): no room for one more person who is not invited; the block list; a change past
//      the data limit, or that the disk does not take, is refused and taken back; a refused change writes nothing;
//      putting the data back does not delete the saved file first; each person's share of the app's time; what a
//      request may bring and leave behind (a body is read only for a signed-in person and is 64 KB at most; one
//      person has only so many answers under way at once; a request the app fails on leaves nothing in memory; a
//      refused change changes nothing; the block list ends a session by any address the service vouched for);
//      forty people at work on a small heap;
//   8. the log names who signed in and who was refused, and holds no secret, no cookie and no identity token.
//
//   npm run build && node tools/check-hosted.mjs [port]        (npm run check:hosted)
// The app takes [port] (8877 unless given) and the stand-in the next one. Exit code 0 when every check holds.
// Nothing is left running, and the scratch folder is deleted.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = String(process.argv[2] ?? 8877);
const standInPort = String(Number(port) + 1);
const base = `http://localhost:${port}`;
const standInBase = `http://127.0.0.1:${standInPort}`;
const entry = path.join(root, 'dist-server', 'index.js');
if (!fs.existsSync(entry) || !fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('There is no built app (dist-server/index.js, dist/index.html). Run "npm run build" first.');
  process.exit(2);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-hosted-'));
// The app serves its pages from the folder "dist" of where it runs, and saves under ".sicaya-state" there. The check
// runs it in a folder of its own, so it gets a copy of the built pages: its folder is then a whole app.
fs.cpSync(path.join(root, 'dist'), path.join(work, 'dist'), { recursive: true });
const stateDir = path.join(work, '.sicaya-state');
const invitedFile = path.join(work, 'invited.txt');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const random = () => crypto.randomBytes(32).toString('base64url');
const userIdOf = (address) => `u-${crypto.createHash('sha256').update(address).digest('hex').slice(0, 32)}`;
const fileOf = (address) => path.join(stateDir, port, `${userIdOf(address)}.json`);
/** The user id of a person who is not invited, where GitHub is open to anyone: from the stand-in's GitHub and the number of the account. */
const githubUserIdOf = (account) => `g-${crypto.createHash('sha256').update(`${standInBase}/github ${account}`).digest('hex').slice(0, 32)}`;
const statusIn = (file, companyId) => {
  try {
    return new Map(JSON.parse(fs.readFileSync(file, 'utf8')).companies).get(companyId)?.status ?? '(no such company)';
  } catch {
    return '(no file)';
  }
};

// The secrets of this one run. None of them is a real secret of anything.
const secrets = { session: random(), otherSession: random(), microsoft: random(), google: random(), github: random() };
const clients = {
  microsoft: { id: 'sicaya-check-at-microsoft', secret: secrets.microsoft, redirectUri: `${base}/api/session/callback/microsoft` },
  google: { id: 'sicaya-check-at-google', secret: secrets.google, redirectUri: `${base}/api/session/callback/google` },
  github: { id: 'sicaya-check-at-github', secret: secrets.github, redirectUri: `${base}/api/session/callback/github` },
};
// The people of the check. None of them exists.
const asha = { email: 'asha.rao@northwind.example', name: 'Asha Rao' };
const ben = { email: 'ben.okafor@fabrikam.example', name: 'Ben Okafor' };
const mallory = { email: 'mallory.vance@elsewhere.example', name: 'Mallory Vance' };
const atMicrosoft = (who) => ({ claims: { email: who.email, name: who.name } });
const atGoogle = (who) => ({ claims: { email: who.email, name: who.name, hd: who.email.slice(who.email.indexOf('@') + 1) } });
/** A GitHub account with these addresses, each as [address, primary, verified]. */
const atGitHub = (who, addresses, login, id) => ({ github: { name: who.name, login, ...(id === undefined ? {} : { id }), emails: addresses.map(([email, primary, verified]) => ({ email, primary, verified, visibility: 'private' })) } });

let failed = 0;
function check(what, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
}

function writeInvited(addresses) {
  const tmp = `${invitedFile}.tmp`;
  fs.writeFileSync(tmp, `# The invitation list of the check. Nobody on it exists.\n${addresses.join('\n')}\n`);
  fs.renameSync(tmp, invitedFile);
}
/** The app looks at the list again two seconds after it last did. */
const LIST_COUNTS_AFTER_MS = 2300;

const hostedEnv = () => ({
  ...process.env,
  PORT: port,
  SICAYA_PORT: port,
  SICAYA_DATA_DIR: path.join(root, 'server', 'data'),
  SICAYA_PERSIST: '1',
  SICAYA_REAL: '',
  SICAYA_TEST_HOLDS: '',
  SICAYA_TEST_VISITORS: '',
  SICAYA_HOSTED: '1',
  SICAYA_PUBLIC_URL: base,
  SICAYA_SESSION_SECRET: secrets.session,
  SICAYA_SESSION_DAYS: '',
  SICAYA_INVITED_FILE: invitedFile,
  SICAYA_MICROSOFT_CLIENT_ID: clients.microsoft.id,
  SICAYA_MICROSOFT_CLIENT_SECRET: clients.microsoft.secret,
  SICAYA_MICROSOFT_AUTHORITY: `${standInBase}/microsoft/organizations/v2.0`,
  SICAYA_GOOGLE_CLIENT_ID: clients.google.id,
  SICAYA_GOOGLE_CLIENT_SECRET: clients.google.secret,
  SICAYA_GOOGLE_ISSUER: `${standInBase}/google`,
  SICAYA_GITHUB_CLIENT_ID: clients.github.id,
  SICAYA_GITHUB_CLIENT_SECRET: clients.github.secret,
  SICAYA_GITHUB_URL: `${standInBase}/github`,
});

let child = null;
let serverLog = '';
let wholeLog = '';
async function start(extra = {}) {
  serverLog = '';
  child = spawn(process.execPath, [entry], { cwd: work, env: { ...hostedEnv(), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  const keep = (d) => {
    serverLog += d;
    wholeLog += d;
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`The app stopped while starting:\n${serverLog}`);
    try {
      if ((await fetch(`${base}/api/session`)).status === 200) return;
    } catch {
      /* not listening yet */
    }
    await sleep(250);
  }
  throw new Error(`The app did not answer on ${base} within 30 seconds:\n${serverLog}`);
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const gone = new Promise((r) => child.once('exit', r));
  child.kill();
  await gone;
  child = null;
}
/** Start the app with settings that are not right: how it ended, what it said, and whether anything listens. */
async function startWrong(extra) {
  const wrong = spawn(process.execPath, [entry], { cwd: work, env: { ...hostedEnv(), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  wrong.stdout.on('data', (d) => (said += d));
  wrong.stderr.on('data', (d) => (said += d));
  // A minute: on a busy computer Node alone can take longer than 15 seconds to start, and then a copy that would
  // have ended was taken for one that stays up.
  const code = await Promise.race([new Promise((r) => wrong.once('exit', r)), sleep(60_000).then(() => 'still running')]);
  let listens = false;
  try {
    await fetch(`${base}/api/session`);
    listens = true;
  } catch {
    listens = false;
  }
  if (code === 'still running') {
    const gone = new Promise((r) => wrong.once('exit', r));
    wrong.kill();
    await gone;
  }
  return { code, said, listens };
}

let standInChild = null;
let standInLog = '';
async function startStandIn() {
  standInChild = spawn(process.execPath, [path.join(root, 'e2e-hosted', 'stand-in.ts')], {
    cwd: root,
    env: { ...process.env, SICAYA_STAND_IN: JSON.stringify({ port: Number(standInPort), clients }) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  standInChild.stdout.on('data', (d) => (standInLog += d));
  standInChild.stderr.on('data', (d) => (standInLog += d));
  for (let i = 0; i < 80; i++) {
    if (standInChild.exitCode !== null) throw new Error(`The stand-in stopped while starting:\n${standInLog}`);
    try {
      if ((await fetch(`${standInBase}/control/seen`)).status === 200) return;
    } catch {
      /* not listening yet */
    }
    await sleep(250);
  }
  throw new Error(`The stand-in did not answer on ${standInBase} within 20 seconds:\n${standInLog}`);
}
async function stopStandIn() {
  if (!standInChild || standInChild.exitCode !== null) return;
  const gone = new Promise((r) => standInChild.once('exit', r));
  standInChild.kill();
  await gone;
}
async function plan(service, what) {
  const res = await fetch(`${standInBase}/control/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ service, plan: what }) });
  if (!res.ok) throw new Error(`The stand-in answered ${res.status}.`);
}

/** A browser as far as this check needs one: it keeps the cookies of the app and follows where it is sent. */
function browser() {
  const jar = new Map();
  const take = (res) => {
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...marks] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (value === '' || marks.some((m) => /^\s*max-age=0\s*$/i.test(m))) jar.delete(name);
      else jar.set(name, value);
    }
  };
  const ask = async (method, url, body) => {
    const full = new URL(url, base);
    const mine = full.origin === base;
    const res = await fetch(full, {
      method,
      redirect: 'manual',
      headers: {
        ...(mine && jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (mine) take(res);
    return res;
  };
  const call = async (method, url, body) => {
    const res = await ask(method, url, body);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    return { status: res.status, json, retryAfter: res.headers.get('retry-after'), quietStatus: res.headers.get('x-sicaya-status') };
  };
  return {
    jar,
    /** A change sent the way the app's own pages send it: an expected refusal then comes back as 200 (server/app.ts). */
    quietPost: async (url, body) => {
      const res = await fetch(new URL(url, base), {
        method: 'POST',
        headers: { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'Content-Type': 'application/json', 'X-Sicaya-Quiet': '1' },
        body: JSON.stringify(body),
      });
      await res.arrayBuffer();
      return { status: res.status, quietStatus: res.headers.get('x-sicaya-status') };
    },
    /** Follow an address one answer at a time. */
    async follow(url) {
      const trail = [];
      let at = new URL(url, base).toString();
      for (let i = 0; i < 8; i++) {
        const res = await ask('GET', at);
        await res.arrayBuffer();
        const location = res.headers.get('location');
        trail.push({ url: at, status: res.status, location, setCookie: res.headers.getSetCookie?.() ?? [] });
        if (res.status < 300 || res.status >= 400 || !location) break;
        at = new URL(location, at).toString();
      }
      return trail;
    },
    get: (url) => call('GET', url),
    put: (url, body) => call('PUT', url, body),
    post: (url, body) => call('POST', url, body),
    who: async () => (await call('GET', '/api/session')).json?.user ?? null,
    statusOf: async (id) => (await call('GET', `/api/companies/${id}`)).json?.company?.status ?? '(no answer)',
  };
}
async function signIn(b, service, what) {
  await plan(service, what);
  const trail = await b.follow(`/api/session/start/${service}`);
  return trail[trail.length - 1];
}

/** The status of a company in a person's saved file, or a word saying why there is none. */
function savedStatus(address, companyId) {
  const file = fileOf(address);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return '(no file)';
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    return new Map(saved.companies).get(companyId)?.status ?? '(no such company)';
  } catch {
    return '(not valid)';
  }
}
async function savedBecomes(address, companyId, want) {
  for (let i = 0; i < 40; i++) {
    if (savedStatus(address, companyId) === want) return true;
    await sleep(100);
  }
  return false;
}

async function main() {
  console.log(`Built app as a hosted copy on ${base}, saving on, data in ${work}`);
  console.log(`Stand-in for Microsoft, Google and GitHub on ${standInBase}`);
  writeInvited([asha.email, ben.email]);
  await startStandIn();

  console.log('1. A hosted copy that is not set up right does not start');
  const wrongs = [
    ['no public address', { SICAYA_PUBLIC_URL: '' }, 'SICAYA_PUBLIC_URL is missing.'],
    ['a public address on plain http that is not this computer', { SICAYA_PUBLIC_URL: 'http://app.example.com' }, 'must start with https://'],
    ['a session secret that is too short', { SICAYA_SESSION_SECRET: 'too-short' }, 'SICAYA_SESSION_SECRET is missing or shorter than 32 characters.'],
    ['no invitation list named', { SICAYA_INVITED_FILE: '' }, 'SICAYA_INVITED_FILE is missing.'],
    ['an invitation list that is not there', { SICAYA_INVITED_FILE: path.join(work, 'no-such-list.txt') }, 'cannot be read'],
    ['no way to sign in', { SICAYA_MICROSOFT_CLIENT_ID: '', SICAYA_MICROSOFT_CLIENT_SECRET: '', SICAYA_GOOGLE_CLIENT_ID: '', SICAYA_GOOGLE_CLIENT_SECRET: '', SICAYA_GITHUB_CLIENT_ID: '', SICAYA_GITHUB_CLIENT_SECRET: '', SICAYA_GITHUB_URL: '' }, 'No way to sign in is set.'],
    ['a GitHub id without its secret', { SICAYA_GITHUB_CLIENT_SECRET: '' }, 'SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET go together'],
    ['an id without its secret', { SICAYA_GOOGLE_CLIENT_SECRET: '' }, 'SICAYA_GOOGLE_CLIENT_ID and SICAYA_GOOGLE_CLIENT_SECRET go together'],
    ['the switch written as a word', { SICAYA_HOSTED: 'true' }, 'SICAYA_HOSTED is "true". It can only be 1'],
    ['the sign-in of the tests', { SICAYA_TEST_VISITORS: '1' }, 'SICAYA_TEST_VISITORS=1 is set.'],
    ['real mode', { SICAYA_REAL: 'thornmere' }, 'SICAYA_REAL is set.'],
    ['a session secret that is one letter many times', { SICAYA_SESSION_SECRET: 'x'.repeat(64) }, 'SICAYA_SESSION_SECRET repeats a few characters'],
    // The settings of a hosted copy with the switch forgotten or off: never the open demo.
    ['every setting but the switch', { SICAYA_HOSTED: '' }, 'SICAYA_HOSTED is not set, but'],
    ['every setting, and the switch off', { SICAYA_HOSTED: '0' }, 'SICAYA_HOSTED is 0, but'],
    // GitHub open to anyone is said with 1 and nothing else, and only where "Sign in with GitHub" is set up.
    ['GitHub open to anyone, written as a word', { SICAYA_GITHUB_OPEN: 'true' }, 'SICAYA_GITHUB_OPEN is "true". It can only be 1'],
    ['GitHub open to anyone, with no GitHub', { SICAYA_GITHUB_OPEN: '1', SICAYA_GITHUB_CLIENT_ID: '', SICAYA_GITHUB_CLIENT_SECRET: '', SICAYA_GITHUB_URL: '' }, 'SICAYA_GITHUB_OPEN=1 is set, but "Sign in with GitHub" is not'],
    // The limits for one person are whole numbers in their range; the block list, when one is named, has to be there.
    ['a limit of no companies', { SICAYA_LIMIT_COMPANIES: '0' }, 'SICAYA_LIMIT_COMPANIES is "0". It is how many companies of their own one person keeps: a whole number from 1 to 1000 (5 unless set).'],
    ['a limit written as a word', { SICAYA_LIMIT_RUNS: 'many' }, 'SICAYA_LIMIT_RUNS is "many".'],
    ['a data limit below what a person holds from the start', { SICAYA_LIMIT_DATA_MB: '1' }, 'SICAYA_LIMIT_DATA_MB is "1".'],
    ['fewer cases a minute than one run may hold', { SICAYA_LIMIT_CASES_A_MINUTE: '10' }, 'SICAYA_LIMIT_CASES_A_MINUTE (10) is less than SICAYA_LIMIT_CASES_A_RUN (50)'],
    ["more of the app's time than a minute has", { SICAYA_LIMIT_BUSY_SECONDS: '61' }, 'SICAYA_LIMIT_BUSY_SECONDS is "61".'],
    ['a block list that is not there', { SICAYA_BLOCKED_FILE: path.join(work, 'no-such-block-list.txt') }, '(SICAYA_BLOCKED_FILE) cannot be read'],
  ];
  for (const [what, extra, says] of wrongs) {
    const { code, said, listens } = await startWrong(extra);
    const plain = said.includes('The hosted copy (SICAYA_HOSTED) cannot start:') && said.includes(says) && !/\n\s+at /.test(said);
    check(`${what}: ends with code 1, says why, listens on nothing`, code === 1 && plain && !listens, `code ${code}${listens ? ', LISTENS' : ''}${plain ? '' : `, said: ${said.trim().slice(0, 300)}`}`);
    check(`${what}: the message holds no secret`, !Object.values(secrets).some((s) => said.includes(s)));
  }

  console.log('2. Invited people sign in, each with a file of their own');
  await start();
  check('the log says it is a hosted copy, and how many are invited', serverLog.includes(`Hosted copy at ${base}: invited people sign in with Microsoft, Google or GitHub.`) && serverLog.includes('Invitation list: 2 addresses may sign in.'), serverLog.trim().slice(0, 300));
  check('the log says the limits for one person', serverLog.includes("Limits for one person: 5 companies of their own, 100 runs kept, 50 cases a run, 200 cases started a minute, 24 MB of saved data, 15 seconds of the app's time a minute.") && !serverLog.includes('People who are not invited:'), serverLog.trim().slice(0, 400));
  check('and how much memory the data of the people at work may take', /Memory: the data of the people at work may take about \d+ MB at once \(45% of a heap of \d+ MB\)/.test(serverLog) && !serverLog.includes('NOTHING IS SAVED'), serverLog.trim().slice(0, 600));
  check('GitHub is for invited people unless the copy says otherwise: the log does not call it open', !serverLog.includes('OPEN TO ANYONE'));
  const waysClosed = (await browser().get('/api/session/ways')).json?.ways ?? [];
  check('and the sign-in page is told of no open way', waysClosed.length === 3 && waysClosed.every((w) => w.open === undefined), JSON.stringify(waysClosed));
  const nobody = browser();
  check('the form, the demo account and the test sign-in are not there', (await nobody.post('/api/session/demo')).status === 404 && (await nobody.post('/api/session', { email: 'a@b.example', password: 'x' })).status === 404 && (await nobody.post('/api/session/test-visitor', { id: 'va' })).status === 404);
  check('signed out, the app answers 401', (await nobody.get('/api/companies')).status === 401);
  const page = await fetch(`${base}/sign-in`);
  await page.arrayBuffer();
  const said = (name) => page.headers.get(name);
  check(
    'the sign-in page comes with the headers that keep it out of frames and off other sites',
    page.status === 200 && said('x-frame-options') === 'DENY' && said('content-security-policy') === "frame-ancestors 'none'" && said('x-content-type-options') === 'nosniff' && said('referrer-policy') === 'same-origin',
    ['x-frame-options', 'content-security-policy', 'x-content-type-options', 'referrer-policy'].map((n) => `${n}: ${said(n)}`).join('; '),
  );

  const a = browser();
  const b = browser();
  const landedA = await signIn(a, 'microsoft', atMicrosoft(asha));
  check('Asha signs in with Microsoft and lands on Companies', landedA.url === `${base}/companies` && landedA.status === 200, `${landedA.status} ${landedA.url}`);
  const whoA = await a.who();
  check('the app names her, with a user id made from her address', whoA?.email === asha.email && whoA?.name === asha.name && whoA?.id === userIdOf(asha.email), JSON.stringify(whoA));
  const landedB = await signIn(b, 'google', atGoogle(ben));
  check('Ben signs in with Google', landedB.url === `${base}/companies` && (await b.who())?.email === ben.email);
  check('Asha starts Meridian', (await a.post('/api/companies/meridian/start')).status === 200);
  check('Ben starts Larkstone', (await b.post('/api/companies/larkstone/start')).status === 200);
  check("Asha's file: Meridian running", await savedBecomes(asha.email, 'meridian', 'running'), savedStatus(asha.email, 'meridian'));
  check("Asha's file: Larkstone not started", savedStatus(asha.email, 'larkstone') === 'not-started', savedStatus(asha.email, 'larkstone'));
  check("Ben's file: Larkstone running", await savedBecomes(ben.email, 'larkstone', 'running'), savedStatus(ben.email, 'larkstone'));
  check("Ben's file: Meridian not started", savedStatus(ben.email, 'meridian') === 'not-started', savedStatus(ben.email, 'meridian'));
  const files = fs.existsSync(path.join(stateDir, port)) ? fs.readdirSync(path.join(stateDir, port)).sort() : [];
  check('two files, named after the two user ids, and no address in a name', JSON.stringify(files) === JSON.stringify([`${userIdOf(asha.email)}.json`, `${userIdOf(ben.email)}.json`].sort()), files.join(', '));

  // GitHub: the invitation went to the second verified address of Asha's account, so she is the same user there.
  const g = browser();
  const landedG = await signIn(g, 'github', atGitHub(asha, [['asha@home.example', true, true], [asha.email, false, true]], 'asha-r'));
  const whoG = await g.who();
  check('Asha signs in with GitHub, as the invited address of her account', landedG.url === `${base}/companies` && whoG?.email === asha.email && whoG?.id === userIdOf(asha.email), `${landedG.status} ${landedG.url} ${JSON.stringify(whoG)}`);
  check('and finds the data she has through Microsoft', (await g.statusOf('meridian')) === 'running');
  const mg = browser();
  const landedMg = await signIn(mg, 'github', atGitHub(mallory, [[mallory.email, true, true], ['mallory@home.example', false, true], [ben.email, false, false]], 'mallory-v'));
  const noteG = (await mg.get('/api/session/ways')).json?.note;
  check('a GitHub account with no invited verified address is refused, also when it holds an invited address it never verified', landedMg.url === `${base}/sign-in` && noteG?.kind === 'not-invited' && noteG?.via === 'github' && (await mg.who()) === null, JSON.stringify(noteG));
  const seenAtGitHub = await (await fetch(`${standInBase}/control/seen`)).json();
  const given = seenAtGitHub.token.filter((t) => t.service === 'github' && t.status === 200).length;
  check('every token GitHub gave was deleted there right away', given === 2 && seenAtGitHub.forgotten.length === 2, `${given} given, ${seenAtGitHub.forgotten.length} deleted`);
  check('still two files: GitHub made no user of its own', fs.readdirSync(path.join(stateDir, port)).length === 2);

  const m = browser();
  const landedM = await signIn(m, 'microsoft', atMicrosoft(mallory));
  const note = (await m.get('/api/session/ways')).json?.note;
  check('Mallory, who is not invited, is sent back to the sign-in page and told so', landedM.url === `${base}/sign-in` && note?.kind === 'not-invited' && note?.address === mallory.email && (await m.who()) === null, JSON.stringify(note));
  check('nothing is saved for her', !fs.existsSync(fileOf(mallory.email)));

  // A visitor starts a sign-in and comes back with an error text of their own making: a line break, then a line
  // that reads like one of the app's.
  const begun = await fetch(`${base}/api/session/start/google`, { redirect: 'manual' });
  await begun.arrayBuffer();
  const flowCookie = (begun.headers.getSetCookie?.() ?? [])[0]?.split(';')[0] ?? '';
  const state = new URL(begun.headers.get('location')).searchParams.get('state') ?? '';
  const made = `no\nSigned in: ceo@customer.example (Google, 1) as ${userIdOf('ceo@customer.example')}.`;
  const forged = await fetch(`${base}/api/session/callback/google?state=${encodeURIComponent(state)}&error=x&error_description=${encodeURIComponent(made)}`, { redirect: 'manual', headers: { Cookie: flowCookie } });
  await forged.arrayBuffer();
  check('an error text with a line break in it is answered like any refusal', forged.status === 302 && forged.headers.get('location') === '/sign-in', `${forged.status} ${forged.headers.get('location')}`);

  console.log('3. A restart keeps people signed in, and keeps their data');
  await stop();
  await start();
  check('Asha is still signed in, with the cookie she had', (await a.who())?.email === asha.email);
  check('Ben is still signed in', (await b.who())?.email === ben.email);
  check("Asha's Meridian is still running", (await a.statusOf('meridian')) === 'running', await a.statusOf('meridian'));
  check("Asha's Larkstone is still not started", (await a.statusOf('larkstone')) === 'not-started');
  check("Ben's Larkstone is still running", (await b.statusOf('larkstone')) === 'running', await b.statusOf('larkstone'));
  check('nobody signed in again for that', !serverLog.includes('Signed in:'));

  console.log('4. An address taken off the invitation list is out without a restart');
  writeInvited([asha.email]);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('Ben is signed out, and the app answers him 401', (await b.who()) === null && (await b.get('/api/companies')).status === 401);
  check('Asha is not touched', (await a.who())?.email === asha.email);
  const again = await signIn(browser(), 'google', atGoogle(ben));
  check('Ben cannot sign in again', again.url === `${base}/sign-in`);
  check('his saved data is kept', savedStatus(ben.email, 'larkstone') === 'running', savedStatus(ben.email, 'larkstone'));
  writeInvited([asha.email, ben.email]);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('put back on the list, he is in again and finds his data', (await b.who())?.email === ben.email && (await b.statusOf('larkstone')) === 'running');

  console.log('5. Another session secret signs everybody out; the length of a sign-in can be set');
  await stop();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_SESSION_DAYS: '1' });
  check('Asha is signed out', (await a.who()) === null);
  check('Ben is signed out', (await b.who()) === null);
  const fresh = browser();
  await plan('microsoft', atMicrosoft(asha));
  const trail = await fresh.follow('/api/session/start/microsoft');
  const sessionCookie = trail.flatMap((h) => h.setCookie).find((c) => c.startsWith('sicaya_session=') && !c.includes('Max-Age=0')) ?? '';
  check('Asha signs in again, for one day, and finds her data', (await fresh.who())?.email === asha.email && /; HttpOnly; Path=\/; SameSite=Lax; Max-Age=86400$/.test(sessionCookie) && (await fresh.statusOf('meridian')) === 'running', sessionCookie.replace(/=[^;]+/, '=…'));

  console.log('6. GitHub open to anyone: a person who is not invited signs in with GitHub, and only with GitHub');
  await stop();
  const filesBefore = fs.readdirSync(path.join(stateDir, port)).sort();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_GITHUB_OPEN: '1' });
  check('the log says GitHub is open to anyone', serverLog.includes(`Hosted copy at ${base}: invited people sign in with Microsoft, Google or GitHub. GitHub is OPEN TO ANYONE (SICAYA_GITHUB_OPEN=1)`), serverLog.trim().slice(0, 300));
  const waysOpen = (await browser().get('/api/session/ways')).json?.ways ?? [];
  check('the sign-in page is told that GitHub is open, and GitHub alone', JSON.stringify(waysOpen) === JSON.stringify([{ id: 'microsoft', label: 'Microsoft' }, { id: 'google', label: 'Google' }, { id: 'github', label: 'GitHub', open: true }]), JSON.stringify(waysOpen));
  const MALLORY = 5150;
  const malloryId = githubUserIdOf(MALLORY);
  const malloryFile = path.join(stateDir, port, `${malloryId}.json`);
  const o = browser();
  const landedO = await signIn(o, 'github', atGitHub(mallory, [[mallory.email, true, true], [ben.email, false, false]], 'mallory-v', MALLORY));
  const whoO = await o.who();
  check('Mallory, who is not invited, signs in with GitHub and lands on Companies', landedO.url === `${base}/companies` && landedO.status === 200, `${landedO.status} ${landedO.url}`);
  check('she is her GitHub account: a user id made from its number, her own address shown', whoO?.id === malloryId && whoO?.email === mallory.email && whoO?.name === mallory.name, JSON.stringify(whoO));
  check('never the invited address she holds and did not verify', whoO?.id !== userIdOf(ben.email) && whoO?.email !== ben.email);
  check('she sees the starting data, not what Asha or Ben did', (await o.statusOf('meridian')) === 'not-started' && (await o.statusOf('larkstone')) === 'not-started');
  check('Mallory starts Tarnwell', (await o.post('/api/companies/tarnwell/start')).status === 200);
  let savedO = false;
  for (let i = 0; i < 40 && !savedO; i++) {
    savedO = statusIn(malloryFile, 'tarnwell') === 'running';
    if (!savedO) await sleep(100);
  }
  check('her data is saved to a file of her own, named after her account', savedO, statusIn(malloryFile, 'tarnwell'));
  const filesOpen = fs.readdirSync(path.join(stateDir, port)).sort();
  check('one file more, and no address and no account number in its name', filesOpen.length === filesBefore.length + 1 && filesOpen.includes(`${malloryId}.json`) && !filesOpen.some((f) => f.includes('mallory') || f.includes(String(MALLORY))), filesOpen.join(', '));
  check("the files of Asha and Ben are as they were", savedStatus(asha.email, 'meridian') === 'running' && savedStatus(asha.email, 'tarnwell') === 'not-started' && savedStatus(ben.email, 'larkstone') === 'running' && savedStatus(ben.email, 'tarnwell') === 'not-started');
  const om = browser();
  const landedOm = await signIn(om, 'microsoft', atMicrosoft(mallory));
  const noteOm = (await om.get('/api/session/ways')).json?.note;
  check('Microsoft still refuses her: it is for invited people', landedOm.url === `${base}/sign-in` && noteOm?.kind === 'not-invited' && noteOm?.via === 'microsoft' && (await om.who()) === null, JSON.stringify(noteOm));
  const og = browser();
  const landedOg = await signIn(og, 'google', atGoogle(mallory));
  check('Google still refuses her', landedOg.url === `${base}/sign-in` && (await og.who()) === null);
  const oa = browser();
  await signIn(oa, 'github', atGitHub(asha, [['asha@home.example', true, true], [asha.email, false, true]], 'asha-r'));
  const whoOa = await oa.who();
  check('an invited person who comes with GitHub is still the invited address, with the data of that address', whoOa?.id === userIdOf(asha.email) && (await oa.statusOf('meridian')) === 'running', JSON.stringify(whoOa));
  const ou = browser();
  const landedOu = await signIn(ou, 'github', atGitHub(mallory, [[mallory.email, true, false]], 'mallory-v', MALLORY));
  const noteOu = (await ou.get('/api/session/ways')).json?.note;
  check('an account with no verified address is not signed in, open or not', landedOu.url === `${base}/sign-in` && noteOu?.kind === 'no-address' && (await ou.who()) === null, JSON.stringify(noteOu));

  await stop();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_GITHUB_OPEN: '1' });
  check('a restart keeps Mallory signed in, with her data', (await o.who())?.id === malloryId && (await o.statusOf('tarnwell')) === 'running', JSON.stringify(await o.who()));
  writeInvited([asha.email]);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('the invitation list says nothing about her: a change of the list leaves her signed in', (await o.who())?.id === malloryId);
  writeInvited([asha.email, ben.email]);
  await sleep(LIST_COUNTS_AFTER_MS);

  await stop();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_GITHUB_OPEN: '' });
  check('GitHub for invited people again: Mallory is signed out, with the cookie she had', (await o.who()) === null && (await o.get('/api/companies')).status === 401);
  const landedClosed = await signIn(browser(), 'github', atGitHub(mallory, [[mallory.email, true, true]], 'mallory-v', MALLORY));
  check('and she cannot sign in again', landedClosed.url === `${base}/sign-in`, landedClosed.url);
  check('her saved data is kept', statusIn(malloryFile, 'tarnwell') === 'running', statusIn(malloryFile, 'tarnwell'));
  check('the invited people are not touched', (await oa.who())?.id === userIdOf(asha.email));

  console.log('7. Limits: room for people who are not invited, the block list, and a change that cannot be saved');
  await stop();
  const blockedFile = path.join(work, 'blocked.txt');
  const writeBlocked = (lines) => {
    const tmp = `${blockedFile}.tmp`;
    fs.writeFileSync(tmp, `# Never signed in.\n${lines.join('\n')}\n`);
    fs.renameSync(tmp, blockedFile);
  };
  writeBlocked([]);
  const openOne = { SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_GITHUB_OPEN: '1', SICAYA_LIMIT_OPEN_PEOPLE: '1', SICAYA_BLOCKED_FILE: blockedFile };
  await start(openOne);
  check('the log says how many people who are not invited there is room for', serverLog.includes('People who are not invited: 1 at most.') && serverLog.includes('Block list: 0 entries are never signed in'), serverLog.trim().slice(0, 500));
  check('Mallory, who holds data here already, is still in', (await o.who())?.id === malloryId && (await o.statusOf('tarnwell')) === 'running');
  const noor = { email: 'noor.haddad@elsewhere.example', name: 'Noor Haddad' };
  const NOOR = 6160;
  const noorFile = path.join(stateDir, port, `${githubUserIdOf(NOOR)}.json`);
  const n1 = browser();
  const landedN = await signIn(n1, 'github', atGitHub(noor, [[noor.email, true, true]], 'noor-h', NOOR));
  const noteN = (await n1.get('/api/session/ways')).json?.note;
  check('Noor, one person more than there is room for, is not let in, and is told the preview is full', landedN.url === `${base}/sign-in` && noteN?.kind === 'full' && noteN?.via === 'github' && (await n1.who()) === null, JSON.stringify(noteN));
  check('nothing is kept for her', !fs.existsSync(noorFile));
  check('an invited person is let in all the same, with GitHub too', (await oa.who())?.id === userIdOf(asha.email) && (await signIn(browser(), 'microsoft', atMicrosoft(ben))).url === `${base}/companies`);

  writeBlocked([`github:${MALLORY}`, 'someone.else@elsewhere.example  # a note after an entry']);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('Mallory, her account on the block list, is signed out at her next request', (await o.who()) === null && (await o.get('/api/companies')).status === 401);
  const ob = browser();
  const landedOb = await signIn(ob, 'github', atGitHub(mallory, [['another@elsewhere.example', true, true], [mallory.email, false, true]], 'mallory-v', MALLORY));
  const noteOb = (await ob.get('/api/session/ways')).json?.note;
  check('she cannot sign in again, whatever address her account now puts first', landedOb.url === `${base}/sign-in` && noteOb?.kind === 'blocked' && (await ob.who()) === null, JSON.stringify(noteOb));
  check('her saved data is kept for the owner to look at or delete', statusIn(malloryFile, 'tarnwell') === 'running');
  writeBlocked([`github:${MALLORY}`, asha.email]);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('an invited address on the block list is signed out too: the block list comes first', (await oa.who()) === null && (await oa.get('/api/companies')).status === 401);
  const ab = browser();
  const landedAb = await signIn(ab, 'microsoft', atMicrosoft(asha));
  const noteAb = (await ab.get('/api/session/ways')).json?.note;
  check('and is refused at Microsoft, with no word about the invitation list', landedAb.url === `${base}/sign-in` && noteAb?.kind === 'blocked' && noteAb?.address === undefined, JSON.stringify(noteAb));
  check('Ben, who is on no block list, signs in as before', (await signIn(browser(), 'google', atGoogle(ben))).url === `${base}/companies`);
  writeBlocked([]);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('taken off the block list, Mallory is in again with her data', (await o.who())?.id === malloryId && (await o.statusOf('tarnwell')) === 'running');

  await stop();
  // No share of time on this copy (60 seconds of a minute is no limit): one person makes some forty companies
  // here, each saved whole, and on a busy computer that takes more than the 15 seconds one person gets. The share
  // has its own copy further down.
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_LIMIT_DATA_MB: '4', SICAYA_LIMIT_COMPANIES: '60', SICAYA_LIMIT_BUSY_SECONDS: '60' });
  const big = browser();
  await signIn(big, 'microsoft', atMicrosoft(asha));
  const ashaFile = fileOf(asha.email);
  let madeBig = 0;
  let refusedAt = null;
  for (let i = 1; i <= 60 && !refusedAt; i++) {
    const r = await big.post('/api/companies', { name: `Asha Insurance ${i}`, startsFrom: 'thornmere' });
    if (r.status === 201) madeBig++;
    else refusedAt = { i, status: r.status, error: r.json?.error, told: r.json?.told };
  }
  check('a change that would take one person past the data limit is refused, and says why', refusedAt?.status === 507 && refusedAt?.error === 'Your data here would be larger than this preview keeps for one person (4 MB), so the change was not kept.' && madeBig >= 1, `made ${madeBig}, then ${JSON.stringify(refusedAt)}`);
  const ownNow = ((await big.get('/api/companies')).json?.companies ?? []).filter((c) => String(c.whatItIs).startsWith('Started from ')).map((c) => c.name);
  check('the change was taken back: she holds the companies made before it, and not the refused one', ownNow.length === madeBig && !ownNow.includes(`Asha Insurance ${refusedAt?.i}`), `${ownNow.length} of her own, made ${madeBig}`);
  const sizeMb = fs.statSync(ashaFile).size / 1_048_576;
  check('her saved data is within the limit', sizeMb <= 4, `${sizeMb.toFixed(2)} MB`);
  check('what she had before is still there', (await big.statusOf('meridian')) === 'running');
  check('a change that fits is still taken', (await big.post('/api/companies/tarnwell/start')).status === 200 && statusIn(ashaFile, 'tarnwell') === 'running', statusIn(ashaFile, 'tarnwell'));

  // A save that fails: a folder stands where the app writes Ben's file (its temp file, then a rename).
  const bw = browser();
  await signIn(bw, 'google', atGoogle(ben));
  const inTheWay = `${fileOf(ben.email)}.${child.pid}.tmp`;
  fs.mkdirSync(inTheWay, { recursive: true });
  const notSaved = await bw.post('/api/companies/tarnwell/start');
  check('a change that cannot be written is refused, and says so', notSaved.status === 507 && notSaved.json?.error === 'Your change could not be saved, so it was not kept. Try again in a moment.', `${notSaved.status} ${JSON.stringify(notSaved.json)}`);
  check('the app shows him what is on disk, not the change that was lost', (await bw.statusOf('tarnwell')) === 'not-started' && (await bw.statusOf('larkstone')) === 'running');
  fs.rmSync(inTheWay, { recursive: true, force: true });
  const savedNow = await bw.post('/api/companies/tarnwell/start');
  check('once the disk takes it, the same change is kept', savedNow.status === 200 && savedStatus(ben.email, 'tarnwell') === 'running', `${savedNow.status} ${savedStatus(ben.email, 'tarnwell')}`);
  check('both answers are marked as written for the person, so the pages show them as they are', refusedAt?.told === true && notSaved.json?.told === true, `${refusedAt?.told} ${notSaved.json?.told}`);

  // A change that is refused writes nothing. With the folder in the way a save would fail and answer 507, so a
  // refusal that keeps its own answer was not followed by a save.
  fs.mkdirSync(inTheWay, { recursive: true });
  const noRoute = await bw.post('/api/nonsense');
  const noName = await bw.post('/api/companies', { name: '', startsFrom: 'thornmere' });
  const noCompany = await bw.post('/api/runs', { companyId: 'no-such-company', agent: { kind: 'own' }, caseIds: ['x'] });
  const quietNoName = await bw.quietPost('/api/companies', { name: '', startsFrom: 'thornmere' });
  check(
    'a change that is refused writes nothing: it keeps its own answer while a save would fail',
    noRoute.status === 404 && noName.status === 400 && noCompany.status === 404 && quietNoName.status === 200 && quietNoName.quietStatus === '400',
    `${noRoute.status} ${noName.status} ${noCompany.status} ${quietNoName.status}/${quietNoName.quietStatus}`,
  );
  // Putting the data back is a change like any other: the file saved before is not deleted first.
  const resetFailed = await bw.post('/api/reset');
  check('putting the data back, while the disk does not take the file, is refused and says so', resetFailed.status === 507 && resetFailed.json?.told === true, `${resetFailed.status} ${JSON.stringify(resetFailed.json)}`);
  check('what he had saved is still on disk', savedStatus(ben.email, 'tarnwell') === 'running', savedStatus(ben.email, 'tarnwell'));
  fs.rmSync(inTheWay, { recursive: true, force: true });
  check('and his next request shows it', (await bw.statusOf('tarnwell')) === 'running');
  const writtenAt = fs.statSync(fileOf(ben.email)).mtimeMs;
  await sleep(40);
  await bw.post('/api/nonsense');
  await bw.post('/api/companies', { name: '', startsFrom: 'thornmere' });
  check('a refused change leaves the saved file untouched', fs.statSync(fileOf(ben.email)).mtimeMs === writtenAt);
  const resetDone = await bw.post('/api/reset');
  check('with a disk that works, putting the data back is kept: the starting data is written over the file', resetDone.status === 204 && savedStatus(ben.email, 'tarnwell') === 'not-started', `${resetDone.status} ${savedStatus(ben.email, 'tarnwell')}`);

  // Each person's share of the app's time: here one second in a minute, so one run of fifty cases is more than it.
  // (Thornmere is started, and its cases are read, on the copy before: on a busy computer those two requests alone
  // can take the second, and then no run would be asked for at all.)
  const startedIt = await bw.post('/api/companies/thornmere/start');
  const itsCases = await bw.get('/api/companies/thornmere');
  const fifty = (itsCases.json?.company?.cases ?? []).slice(0, 50).map((c) => c.id);
  await stop();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_LIMIT_BUSY_SECONDS: '1', SICAYA_LIMIT_CASES_A_MINUTE: '100000', SICAYA_LIMIT_DATA_MB: '4', SICAYA_LIMIT_COMPANIES: '60' });
  check("the log says each person's share of the app's time", serverLog.includes("1 second of the app's time a minute."), serverLog.trim().slice(0, 500));
  // How many runs make a second depends on the computer: one on a busy one, ten on a quiet one. So the check does
  // not count the runs. It holds that he is asked to wait, and not before the runs that were answered took a good
  // part of the second (as this check saw them, which is never less than what the app counted for the same
  // requests). The arithmetic of the share itself is held with a clock of its own in e2e-hosted/guards.spec.ts.
  let runsAsked = 0;
  let toldToWait = null;
  let answeredMs = 0;
  for (let i = 0; i < 40 && !toldToWait && fifty.length === 50; i++) {
    const at = performance.now();
    const r = await bw.post('/api/runs', { companyId: 'thornmere', agent: { kind: 'own' }, caseIds: fifty });
    runsAsked++;
    if (r.status === 429) toldToWait = r;
    else if (r.status !== 201) break;
    else answeredMs += performance.now() - at;
  }
  const waitSeconds = Number(toldToWait?.retryAfter);
  check(
    'a person who took their share of the minute is asked to wait, and told for how long',
    toldToWait?.json?.error === 'You are using this preview faster than it serves one person. Wait a moment, then try again.' && waitSeconds >= 1 && waitSeconds <= 60 && answeredMs >= 500,
    `start ${startedIt.status}, cases ${itsCases.status} (${fifty.length}), ${runsAsked} requests, ${Math.round(answeredMs)} ms for the ones that were answered, ${toldToWait?.status} ${JSON.stringify(toldToWait?.json)} Retry-After ${toldToWait?.retryAfter}`,
  );
  const readToo = await bw.get('/api/companies');
  check('a read waits as well: nothing is done for him in the meantime', readToo.status === 429 && Number(readToo.retryAfter) >= 1);
  check('who he is, is still answered, so the app does not show him the sign-in page', (await bw.who())?.id === userIdOf(ben.email));
  check('nobody else waits for it', (await big.get('/api/companies')).status === 200);

  // No room for a new person who is not invited, and one who is signed in holds no data any more (the owner moved
  // her file away): she is asked to come back, and nothing is made for her.
  await stop();
  const aside = `${malloryFile}.aside`;
  fs.renameSync(malloryFile, aside);
  await start({ ...openOne, SICAYA_LIMIT_OPEN_PEOPLE: '0' });
  const fullAnswer = await o.get('/api/companies');
  check(
    'a person who is not invited, with no data here and no room for a new one, is asked to come back another day',
    fullAnswer.status === 503 && fullAnswer.json?.error === 'This preview is full for now: it holds as many people without an invitation as it has room for. Try again another day.' && fullAnswer.json?.told === true && fullAnswer.retryAfter === '3600',
    `${fullAnswer.status} ${JSON.stringify(fullAnswer.json)} Retry-After ${fullAnswer.retryAfter}`,
  );
  check('nothing was made for her, and who she is, is still answered', !fs.existsSync(malloryFile) && (await o.who())?.id === malloryId);
  await stop();
  fs.renameSync(aside, malloryFile);

  // What a request may bring, and what it may leave behind. The starting data is a copy here, so that one file of
  // it can be broken for a moment.
  const seedCopy = path.join(work, 'seed');
  fs.cpSync(path.join(root, 'server', 'data'), seedCopy, { recursive: true });
  writeBlocked([]);
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_DATA_DIR: seedCopy, SICAYA_BLOCKED_FILE: blockedFile });
  const rb = browser();
  await signIn(rb, 'microsoft', atMicrosoft(ben));
  const ra = browser();
  await signIn(ra, 'microsoft', atMicrosoft(asha));
  const cookieOf = (b) => [...b.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const send = async (cookie, text) => {
    const res = await fetch(`${base}/api/companies`, { method: 'POST', headers: { ...(cookie ? { Cookie: cookie } : {}), 'Content-Type': 'application/json' }, body: text });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  // A body is read only for a person who is signed in: with nobody signed in, 200 KB that are not even JSON get
  // "Sign in", not "not valid" and not "too large".
  const unread = await send('', 'x'.repeat(200_000));
  check('with nobody signed in a request body is not read', unread.status === 401 && unread.json?.error === 'Sign in to go on.', `${unread.status} ${JSON.stringify(unread.json)}`);
  const tooBig = await send(cookieOf(rb), JSON.stringify({ name: 'n'.repeat(70_000), startsFrom: 'thornmere' }));
  check('a signed-in person sends 64 KB at the most', tooBig.status === 413 && tooBig.json?.error === 'The request is too large.', `${tooBig.status} ${JSON.stringify(tooBig.json)}`);
  const notJson = await send(cookieOf(rb), '{"name": ');
  check('a body that is not JSON is still told so', notJson.status === 400 && notJson.json?.error === 'The request is not valid JSON.', `${notJson.status} ${JSON.stringify(notJson.json)}`);

  // A refused change changes nothing: systems that are right with a door that is not.
  const before = (await rb.get('/api/companies/thornmere/connection')).json;
  const systemIds = (before?.systems ?? []).map((s) => s.id);
  const chosenBefore = JSON.stringify(before?.chosen ?? (before?.systems ?? []).filter((s) => s.chosen).map((s) => s.id));
  const halfChange = await rb.put('/api/companies/thornmere/connection', { systems: systemIds.slice(0, 1), doors: { [systemIds[0]]: 'no-such-door' } });
  const after = (await rb.get('/api/companies/thornmere/connection')).json;
  const chosenAfter = JSON.stringify(after?.chosen ?? (after?.systems ?? []).filter((s) => s.chosen).map((s) => s.id));
  check('a connection that is refused for its doors does not change the systems either', systemIds.length > 1 && halfChange.status === 400 && chosenAfter === chosenBefore, `${systemIds.length} systems, ${halfChange.status} ${JSON.stringify(halfChange.json)}, ${chosenBefore} then ${chosenAfter}`);

  // A request the app itself fails on leaves nothing behind in memory. Ben has a company of his own, saved. Putting
  // his data back then fails half way (a file of the starting data is broken for that moment): he is told 500, and
  // his next request starts from what is on disk, so his company is still there, in the app and in his file.
  const mine = await rb.post('/api/companies', { name: 'Ben Keeps This', startsFrom: 'thornmere' });
  const mineId = mine.json?.company?.id ?? mine.json?.id;
  const ownIn = (list) => (list?.companies ?? list ?? []).some?.((c) => c.id === mineId || c.name === 'Ben Keeps This') ?? false;
  const ownInFile = () => {
    try {
      return JSON.parse(fs.readFileSync(fileOf(ben.email), 'utf8')).companies.some(([, c]) => c.name === 'Ben Keeps This');
    } catch {
      return false;
    }
  };
  check('Ben makes a company of his own, and it is saved', (mine.status === 200 || mine.status === 201) && ownInFile(), `${mine.status} ${JSON.stringify(mine.json).slice(0, 200)}`);
  const seedRuns = path.join(seedCopy, 'runs');
  const firstRun = path.join(seedRuns, fs.readdirSync(seedRuns).filter((n) => n.endsWith('.json')).sort()[0]);
  const wholeRun = fs.readFileSync(firstRun);
  fs.writeFileSync(firstRun, '{ this is not JSON');
  const failedReset = await rb.post('/api/reset');
  fs.writeFileSync(firstRun, wholeRun);
  check('putting the data back fails half way: he is told the server failed', failedReset.status === 500 && failedReset.json?.error === 'Something went wrong on the server.', `${failedReset.status} ${JSON.stringify(failedReset.json)}`);
  check('his next request starts from what is on disk: his company is still there', ownIn((await rb.get('/api/companies')).json));
  check('a change after it keeps his company in his file', (await rb.post('/api/companies/larkstone/start')).status === 200 && ownInFile());

  // One person has only so many answers under way at once. Twenty-four requests of Ben's that never finish arriving
  // (each still owes most of its body): the next one is asked to wait a second. Asha is served; and when the
  // connections are gone, so is he.
  const stalled = [];
  for (let i = 0; i < 24; i++) {
    const socket = net.connect(Number(port), 'localhost');
    socket.on('error', () => {});
    socket.write(`POST /api/companies HTTP/1.1\r\nHost: localhost:${port}\r\nCookie: ${cookieOf(rb)}\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{"name": `);
    stalled.push(socket);
  }
  await sleep(700);
  const oneMore = await rb.get('/api/companies');
  check(
    'a person with twenty-four answers under way is asked to wait a second for the next',
    oneMore.status === 429 && oneMore.retryAfter === '1' && oneMore.json?.error === 'You are using this preview faster than it serves one person. Wait a moment, then try again.',
    `${oneMore.status} Retry-After ${oneMore.retryAfter} ${JSON.stringify(oneMore.json)}`,
  );
  check('who he is, is still answered', (await rb.who())?.id === userIdOf(ben.email));
  check('nobody else waits for it', (await ra.get('/api/companies')).status === 200);
  for (const socket of stalled) socket.destroy();
  await sleep(700);
  check('when those connections are gone he is served again', (await rb.get('/api/companies')).status === 200);

  // The block list ends a session by any address the service vouched for at the sign-in, not only by the one the
  // session names. Asha comes in through GitHub; her account there has a second verified address.
  const rg = browser();
  await signIn(rg, 'github', atGitHub(asha, [[asha.email, true, true], ['asha@home.example', false, true]], 'asha-r'));
  check('Asha signs in with GitHub, as her invited address', (await rg.who())?.id === userIdOf(asha.email));
  writeBlocked(['asha@home.example']);
  await sleep(LIST_COUNTS_AFTER_MS);
  check('her other address is put on the block list: that session ends at its next request', (await rg.who()) === null && (await rg.get('/api/companies')).status === 401);
  check('her session from Microsoft, which vouched for the invited address alone, goes on', (await ra.who())?.id === userIdOf(asha.email));
  writeBlocked([]);
  await sleep(LIST_COUNTS_AFTER_MS);
  await stop();

  // A half-written file that a save left behind when the app was stopped in the middle of it is removed at the start.
  const leftover = path.join(stateDir, port, `${userIdOf(ben.email)}.json.4242.tmp`);
  fs.writeFileSync(leftover, '{"half": ');

  // A copy that saves nothing says so in capitals when it starts.
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, SICAYA_PERSIST: '0' });
  check('a copy that saves nothing says so when it starts', serverLog.includes('SICAYA_PERSIST=0: NOTHING IS SAVED on this copy.'), serverLog.trim().slice(0, 600));
  check('and it touches no file: a half-written one stays', fs.existsSync(leftover));
  await stop();
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession });
  check('a copy that saves removes the half-written file a save left behind, and says so', !fs.existsSync(leftover) && serverLog.includes('Removed 1 half-written file'), serverLog.trim().slice(-400));
  check("Ben's own file is where it was", fs.existsSync(fileOf(ben.email)));

  // Memory. Forty people who each open Thornmere hold about 190 MB between them; the process gets a heap that holds
  // 96 MB. The data of the people at work is counted in bytes, so the people who are not being answered leave
  // memory and come back from the starting data or their file. Without that the process ends, out of memory.
  // (V8 names a heap of 288 MB for this process: 96 for what lives long and 192 for what does not. The ceiling has
  // to follow the 96, server/stores.ts heapBytes.)
  await stop();
  const crowd = Array.from({ length: 40 }, (_, i) => ({ email: `person${String(i + 1).padStart(2, '0')}@northwind.example`, name: `Person ${i + 1}` }));
  writeInvited([asha.email, ben.email, ...crowd.map((p) => p.email)]);
  await start({ SICAYA_SESSION_SECRET: secrets.otherSession, NODE_OPTIONS: '--max-old-space-size=96' });
  const memoryLine = /may take about (\d+) MB at once \(45% of a heap of (\d+) MB\)/.exec(serverLog);
  check('the memory people\'s data may take follows the heap the process is given: 43 MB of a heap that holds 96', memoryLine?.[1] === '43' && memoryLine?.[2] === '96', memoryLine?.[0] ?? serverLog.trim().slice(0, 300));
  const crowdBrowsers = [];
  let served = 0;
  let servedAgain = 0;
  let crowdProblem = '';
  try {
    for (const person of crowd) {
      const p = browser();
      crowdBrowsers.push(p);
      await signIn(p, 'microsoft', atMicrosoft(person));
      if ((await p.get('/api/companies/thornmere/case-sets')).status === 200 && (await p.get('/api/companies/thornmere/records')).status === 200) served++;
    }
    for (const p of crowdBrowsers) if ((await p.statusOf('thornmere')) !== '(no answer)') servedAgain++;
  } catch (err) {
    crowdProblem = String(err?.cause?.code ?? err?.message ?? err);
  }
  // A process that ran out of memory takes a moment to end.
  await sleep(crowdProblem ? 1500 : 200);
  const ended = child.exitCode !== null || child.signalCode !== null || serverLog.includes('heap out of memory');
  check(
    `forty people who each open the records of Thornmere are all served on a heap of ${memoryLine?.[2] ?? '?'} MB, and served again`,
    served === 40 && servedAgain === 40 && !ended,
    `${served} served, ${servedAgain} again, the app ${ended ? `ended (code ${child.exitCode}${serverLog.includes('heap out of memory') ? ', out of memory' : ''})` : 'is running'} ${crowdProblem}`,
  );
  check('nothing was written for a person who only looked and then left memory', !fs.existsSync(fileOf(crowd[0].email)) && !fs.existsSync(fileOf(crowd[20].email)));

  console.log('8. The log names who signed in and who was refused, and holds nothing secret');
  await stop();
  check('who was refused for want of room, and who for the block list', wholeLog.includes(`Sign-in refused: ${noor.email} (GitHub, ${NOOR} noor-h) is not invited, and the copy is full for people who are not invited.`) && wholeLog.includes(`Sign-in refused: github:${MALLORY} is on the block list (GitHub, ${MALLORY} mallory-v).`) && wholeLog.includes(`Sign-in refused: ${asha.email} is on the block list (Microsoft,`));
  check('who signed in without an invitation: the address, the number and the name of the account, and the user', wholeLog.includes(`Signed in, not invited: ${mallory.email} (GitHub, ${MALLORY} mallory-v) as ${malloryId}.`));
  check('the invited address she never verified is in no line about her', !wholeLog.split('\n').some((line) => line.includes('not invited:') && line.includes(ben.email)));
  check('who signed in, how, and as which user', new RegExp(`Signed in: ${asha.email.replace(/\./g, '\\.')} \\(Microsoft, [0-9a-f-]{36}/[0-9a-f-]{36}\\) as ${userIdOf(asha.email)}\\.`).test(wholeLog));
  check('who was refused', wholeLog.includes(`Sign-in refused: ${mallory.email} (Microsoft) is not on the invitation list.`));
  check('who signed in with GitHub: the invited address, the number and the name of the account', new RegExp(`Signed in: ${asha.email.replace(/\./g, '\\.')} \\(GitHub, \\d+ asha-r\\) as ${userIdOf(asha.email)}\\.`).test(wholeLog));
  check('who was refused at GitHub: one address, and how many more', wholeLog.includes(`Sign-in refused: ${mallory.email} and 1 more verified address of the account (GitHub) are not on the invitation list.`) && !wholeLog.includes('mallory@home.example'));
  check(
    'a line break a visitor wrote into an error text starts no line of its own',
    wholeLog.includes('came back with "x": no Signed in: ceo@customer.example') && !/^Signed in: ceo@customer\.example/m.test(wholeLog),
  );
  const cookies = [a, b, fresh, o, oa, big, bw].flatMap((x) => [...x.jar.values()]);
  check('no secret of the app in the log', !Object.values(secrets).some((s) => wholeLog.includes(s)));
  check('no session cookie in the log', cookies.length >= 4 && !cookies.some((c) => wholeLog.includes(c)));
  check('no identity token in the log', !/eyJ[A-Za-z0-9_-]{10,}\./.test(wholeLog));
  check('no GitHub token in the log', !/gh[opusr]_[A-Za-z0-9_-]{6,}/.test(wholeLog));
}

let crashed = null;
try {
  await main();
} catch (err) {
  crashed = err;
} finally {
  await stop();
  await stopStandIn();
  fs.rmSync(work, { recursive: true, force: true });
}
if (crashed) {
  console.error(`\nThe check stopped: ${crashed?.stack ?? crashed}`);
  process.exit(1);
}
console.log(failed === 0 ? '\nEvery check holds.' : `\n${failed} ${failed === 1 ? 'check does' : 'checks do'} not hold.`);
process.exit(failed === 0 ? 0 : 1);
