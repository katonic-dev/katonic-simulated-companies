// Each visitor has data of their own: the checks the e2e suite cannot make, because its server runs with saving off.
// Here the BUILT app (npm run build first) runs with saving ON in a scratch folder of the system's temp folder, so
// the project's own .sicaya-state is never touched, and every check goes through HTTP:
//   1. a change by one visitor is saved to that visitor's own file, and to nobody else's;
//   2. a visitor whose data left memory gets it back from their file, and the routes work on what was read back;
//   3. a saved file that is not valid is moved aside and kept; the visitor goes on from the starting data;
//   4. a restart of the app keeps every visitor's data; the demo user's file keeps the name <port>.json;
//   5. without SICAYA_TEST_VISITORS=1 the sign-in for test visitors is not there (404).
//
//   npm run build && node tools/check-visitors.mjs [port]        (npm run check:visitors)
// Exit code 0 when every check holds. Nothing is left running, and the scratch folder is deleted.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = String(process.argv[2] ?? 8867);
const base = `http://127.0.0.1:${port}`;
const entry = path.join(root, 'dist-server', 'index.js');
if (!fs.existsSync(entry)) {
  console.error('There is no built app (dist-server/index.js). Run "npm run build" first.');
  process.exit(2);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sicaya-visitors-'));
const stateDir = path.join(work, '.sicaya-state');
const fileOf = (id) => (id === 'demo' ? path.join(stateDir, `${port}.json`) : path.join(stateDir, port, `${id}.json`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
function check(what, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
}

let child = null;
let serverLog = '';
async function start(extra) {
  const env = {
    ...process.env,
    PORT: port,
    SICAYA_PORT: port,
    SICAYA_DATA_DIR: path.join(root, 'server', 'data'),
    SICAYA_PERSIST: '1',
    SICAYA_REAL: '',
    SICAYA_TEST_HOLDS: '',
    SICAYA_TEST_VISITORS: '',
    ...extra,
  };
  child = spawn(process.execPath, [entry], { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => (serverLog += d));
  child.stderr.on('data', (d) => (serverLog += d));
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

/** A signed-in caller: keeps the session cookie of one visitor. */
function client(cookie) {
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { Cookie: cookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    return { status: res.status, json };
  };
  return {
    get: (url) => call('GET', url),
    post: (url, body) => call('POST', url, body),
    statusOf: async (id) => (await call('GET', `/api/companies/${id}`)).json?.company?.status ?? '(no answer)',
  };
}
async function signIn(url, body) {
  const res = await fetch(base + url, {
    method: 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  return { status: res.status, client: client(cookie) };
}
const visitor = (id) => signIn('/api/session/test-visitor', { id });
const demo = () => signIn('/api/session/demo');

/** The status of a company in a saved file, or a word saying why there is none. */
function savedStatus(id, companyId) {
  const file = fileOf(id);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return '(no file)';
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    return new Map(saved.companies).get(companyId)?.status ?? '(no such company)';
  } catch {
    return '(not valid)';
  }
}
/** The save comes just after the answer, so wait a moment for a file to hold what is expected. */
async function savedBecomes(id, companyId, want) {
  for (let i = 0; i < 40; i++) {
    if (savedStatus(id, companyId) === want) return true;
    await sleep(100);
  }
  return false;
}

async function main() {
  console.log(`Built app on ${base}, saving on, data in ${work}`);
  const live = { SICAYA_TEST_VISITORS: '1', SICAYA_STORES_IN_MEMORY: '2', SICAYA_STORE_IDLE_SECONDS: '1' };
  await start(live);

  console.log('1. A change is saved to the file of the visitor who made it');
  const a = (await visitor('va')).client;
  const b = (await visitor('vb')).client;
  check('visitor A starts Meridian', (await a.post('/api/companies/meridian/start')).status === 200);
  check('visitor B starts Larkstone', (await b.post('/api/companies/larkstone/start')).status === 200);
  check("A's file: Meridian running", await savedBecomes('va', 'meridian', 'running'), savedStatus('va', 'meridian'));
  check("A's file: Larkstone not started", savedStatus('va', 'larkstone') === 'not-started', savedStatus('va', 'larkstone'));
  check("B's file: Larkstone running", await savedBecomes('vb', 'larkstone', 'running'), savedStatus('vb', 'larkstone'));
  check("B's file: Meridian not started", savedStatus('vb', 'meridian') === 'not-started', savedStatus('vb', 'meridian'));
  check('nobody touched the demo user: no file for them', !fs.existsSync(fileOf('demo')));
  check('A sees Meridian running and Larkstone not started', (await a.statusOf('meridian')) === 'running' && (await a.statusOf('larkstone')) === 'not-started');
  check('B sees Larkstone running and Meridian not started', (await b.statusOf('larkstone')) === 'running' && (await b.statusOf('meridian')) === 'not-started');

  console.log('2. Data that left memory comes back from the file (2 stores stay in memory, 1 second unused)');
  await sleep(1500);
  const c = (await visitor('vc')).client;
  check('visitor C comes', (await c.get('/api/companies')).status === 200); // A, the longest unused, leaves memory
  const d = (await visitor('vd')).client;
  check('visitor D comes', (await d.get('/api/companies')).status === 200); // B leaves memory
  // Proof that A is no longer in memory: a change made in A's file by hand shows in A's next answer.
  const savedA = JSON.parse(fs.readFileSync(fileOf('va'), 'utf8'));
  for (const [id, company] of savedA.companies) if (id === 'halverne') company.status = 'running';
  fs.writeFileSync(fileOf('va'), JSON.stringify(savedA));
  check('A is answered from their file: Halverne (changed in the file by hand) reads running', (await a.statusOf('halverne')) === 'running', await a.statusOf('halverne'));
  check('A still has Meridian running', (await a.statusOf('meridian')) === 'running');
  check('A can go on: starts Tessmoor on the data read back', (await a.post('/api/companies/tessmoor/start')).status === 200 && (await savedBecomes('va', 'tessmoor', 'running')));
  check("C never saw A's or B's companies started", (await c.statusOf('meridian')) === 'not-started' && (await c.statusOf('larkstone')) === 'not-started');

  console.log('3. A saved file that is not valid is moved aside and kept');
  const garbage = '{"version":1,"companies":[["larkstone",';
  fs.writeFileSync(fileOf('vb'), garbage);
  check('B is answered from the starting data', (await b.statusOf('larkstone')) === 'not-started', await b.statusOf('larkstone'));
  const aside = fs.readdirSync(path.join(stateDir, port)).filter((f) => f.startsWith('vb.json.unreadable-'));
  check('the file that was not valid is kept beside it', aside.length === 1 && fs.readFileSync(path.join(stateDir, port, aside[0]), 'utf8') === garbage, aside.join(', '));
  check('B goes on: starts Varrowby, saved to a new file', (await b.post('/api/companies/varrowby/start')).status === 200 && (await savedBecomes('vb', 'varrowby', 'running')));
  check('the app said so in its log', serverLog.includes('is not valid. It was moved to'));

  console.log('4. A restart keeps every visitor their data');
  const dm = (await demo()).client;
  check('the demo user starts Rowanmere', (await dm.post('/api/companies/rowanmere/start')).status === 200 && (await savedBecomes('demo', 'rowanmere', 'running')));
  check('the demo user has the file <port>.json', fs.existsSync(fileOf('demo')) && !fs.existsSync(path.join(stateDir, port, 'demo.json')));
  await stop();
  await start(live);
  check('an old sign-in is refused after the restart', (await a.get('/api/companies')).status === 401);
  const a2 = (await visitor('va')).client;
  const b2 = (await visitor('vb')).client;
  const dm2 = (await demo()).client;
  check('A: Meridian, Halverne and Tessmoor running', (await a2.statusOf('meridian')) === 'running' && (await a2.statusOf('halverne')) === 'running' && (await a2.statusOf('tessmoor')) === 'running');
  check('A: Larkstone and Rowanmere not started', (await a2.statusOf('larkstone')) === 'not-started' && (await a2.statusOf('rowanmere')) === 'not-started');
  check('B: Varrowby running, Larkstone not started', (await b2.statusOf('varrowby')) === 'running' && (await b2.statusOf('larkstone')) === 'not-started');
  check('demo user: Rowanmere running, Meridian not started', (await dm2.statusOf('rowanmere')) === 'running' && (await dm2.statusOf('meridian')) === 'not-started');
  check('a reset by B leaves A and the demo user as they were', (await b2.post('/api/reset')).status === 204 && (await b2.statusOf('varrowby')) === 'not-started' && (await a2.statusOf('meridian')) === 'running' && (await dm2.statusOf('rowanmere')) === 'running');
  const halfMade = fs.readdirSync(stateDir, { recursive: true }).filter((f) => String(f).endsWith('.tmp'));
  check('no half-made file is left', halfMade.length === 0, halfMade.join(', '));
  await stop();

  console.log('5. Without SICAYA_TEST_VISITORS=1 the sign-in for test visitors is not there');
  await start({ SICAYA_TEST_HOLDS: '1' });
  const refused = await visitor('vz');
  check('POST /api/session/test-visitor answers 404, also with SICAYA_TEST_HOLDS=1', refused.status === 404, String(refused.status));
  check('and signs nobody in', (await refused.client.get('/api/companies')).status === 401);
  check('the demo account still signs in', (await demo()).status === 200);
  await stop();
}

let crashed = null;
try {
  await main();
} catch (err) {
  crashed = err;
} finally {
  await stop();
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
if (crashed) {
  console.error(`The check stopped: ${crashed?.stack ?? crashed}`);
  process.exit(1);
}
console.log(failed === 0 ? 'Every check holds.' : `${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
