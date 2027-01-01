// Sicaya test rig: hosts the built app (front end and dummy back end) behind one local address, records the
// API calls, switches faults on and off, keeps the tester's marks and runs the Playwright tests.
// Not part of the product. Node built-ins only.
//
//   node rig/server.mjs [--open] [--no-build]
//   RIG_PORT (default 8850): the address the tester opens, http://localhost:<RIG_PORT>/rig
//   RIG_APP_PORT (default 8859): the inner port of the app (127.0.0.1 only)
//   RIG_TEST_PORT (default 8880): E2E_PORT of the Playwright runs started from the Tests tab
//   RIG_RESULTS (default rig/results): where marks, reports and test results are kept
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(RIG_DIR, '..');
const CONSOLE_DIR = path.join(RIG_DIR, 'console');
const RESULTS = process.env.RIG_RESULTS ? path.resolve(process.env.RIG_RESULTS) : path.join(RIG_DIR, 'results');
const REFERENCE = path.join(ROOT, 'docs', 'journey');
const JOURNEY = JSON.parse(fs.readFileSync(path.join(RIG_DIR, 'journey.json'), 'utf8'));
const CHECKPOINTS = JOURNEY.steps.flatMap((s) => s.checkpoints.map((c) => ({ ...c, step: s.letter, stepTitle: s.title })));

const args = new Set(process.argv.slice(2));
const RIG_PORT = Number(process.env.RIG_PORT ?? 8850);
const APP_PORT = Number(process.env.RIG_APP_PORT ?? 8859);
const TEST_PORT = Number(process.env.RIG_TEST_PORT ?? 8880);
const COOKIE = 'sicaya_session';

fs.mkdirSync(RESULTS, { recursive: true });
const log = (...a) => console.log(`[rig ${new Date().toLocaleTimeString('en-GB')}]`, ...a);

// ---------------------------------------------------------------------------------------------------------
// Build when needed
// ---------------------------------------------------------------------------------------------------------
function newestUnder(p) {
  let newest = 0;
  let stat;
  try { stat = fs.statSync(p); } catch { return 0; }
  if (!stat.isDirectory()) return stat.mtimeMs;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    newest = Math.max(newest, newestUnder(path.join(p, e.name)));
  }
  return newest;
}
function mtime(p) { try { return fs.statSync(p).mtimeMs; } catch { return 0; } }

function buildIfNeeded() {
  const outs = [path.join(ROOT, 'dist-server', 'index.js'), path.join(ROOT, 'dist', 'index.html')];
  const built = Math.min(...outs.map(mtime));
  const source = Math.max(...['src', 'server', 'shared', 'index.html'].map((p) => newestUnder(path.join(ROOT, p))));
  if (args.has('--no-build')) {
    if (!built) { log('The app is not built and --no-build was given. Run npm run build first.'); process.exit(1); }
    log('--no-build: using the build as it is.');
    return;
  }
  if (built && built >= source) { log(`The build is up to date (built ${new Date(built).toLocaleString('en-GB')}).`); return; }
  log(built ? 'Sources are newer than the build: running npm run build (about a minute).' : 'No build found: running npm run build (about a minute).');
  try {
    execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  } catch {
    log('npm run build failed. The rig stops.');
    process.exit(1);
  }
  log('Build done.');
}

// ---------------------------------------------------------------------------------------------------------
// The app as a child process
// ---------------------------------------------------------------------------------------------------------
let app = null; // { proc, startedAt }
let appState = 'stopped'; // starting | running | stopped | restarting

function startApp() {
  appState = appState === 'restarting' ? 'restarting' : 'starting';
  const proc = spawn(process.execPath, [path.join(RIG_DIR, 'app-host.mjs')], {
    cwd: ROOT,
    // SICAYA_TEST_HOLDS=1 lets the rig hold a run part way (screen 10), as the tests do. Nothing else changes.
    // SICAYA_REAL is empty on purpose: the rig never runs in real mode.
    // A password of the rig's own, so the sign-in page and its form are there to walk (journey A and I). Without
    // one the app asks for no sign-in on the computer it runs on (server/local.ts).
    env: { ...process.env, PORT: String(APP_PORT), SICAYA_TEST_HOLDS: '1', SICAYA_REAL: '', SICAYA_PASSWORD: process.env.SICAYA_PASSWORD || 'for-the-rig-only' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => process.stdout.write(`[app] ${d}`));
  proc.stderr.on('data', (d) => process.stderr.write(`[app] ${d}`));
  proc.on('exit', (code) => {
    if (app && app.proc === proc) { app = null; if (appState !== 'restarting') { appState = 'stopped'; log(`The app stopped (code ${code}).`); } }
  });
  app = { proc, startedAt: new Date().toISOString() };
  return waitForApp();
}

async function waitForApp() {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    try {
      const r = await inner('GET', '/api/session');
      if (r.status === 200) { appState = 'running'; return true; }
    } catch { /* not yet */ }
    await sleep(200);
  }
  throw new Error(`The app did not answer on port ${APP_PORT} within 30 seconds.`);
}

function stopApp() {
  return new Promise((resolve) => {
    if (!app) return resolve();
    const { proc } = app;
    proc.once('exit', () => resolve());
    try { proc.stdin.end(); } catch { /* gone */ }
    setTimeout(() => { try { proc.kill(); } catch { /* gone */ } }, 1500);
  });
}

async function restartApp() {
  appState = 'restarting';
  await stopApp();
  app = null;
  await startApp();
  appState = 'running';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A request to the app made by the rig itself. Returns { status, headers, text, json }. */
function inner(method, p, { cookie, body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const req = http.request({
      host: '127.0.0.1', port: APP_PORT, method, path: p,
      headers: { ...(cookie ? { cookie } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json;
        try { json = text ? JSON.parse(text) : undefined; } catch { /* not json */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ---------------------------------------------------------------------------------------------------------
// Call record and faults
// ---------------------------------------------------------------------------------------------------------
const calls = [];
let callSeq = 0;
const MAX_CALLS = 500;
const MAX_BODY = 64 * 1024;

function record(entry) {
  entry.id = ++callSeq;
  calls.push(entry);
  if (calls.length > MAX_CALLS) calls.splice(0, calls.length - MAX_CALLS);
}
function parseBody(buf, type) {
  if (!buf || !buf.length || buf.length > MAX_BODY) return undefined;
  if (type && !/json/i.test(type)) return undefined;
  try { return JSON.parse(buf.toString('utf8')); } catch { return undefined; }
}

const faults = { delayMs: 0, failNext: false, failMatch: null, endSession: false };

function faultSummary() {
  const on = [];
  if (faults.delayMs > 0) on.push(`every API call is delayed by ${faults.delayMs} ms`);
  if (faults.failNext) on.push('the next API call fails with 500');
  if (faults.failMatch) on.push(`API calls whose path contains "${faults.failMatch.text}" fail with ${faults.failMatch.status}`);
  if (faults.endSession) on.push('the session ends at the next API call (401)');
  return on;
}

// ---------------------------------------------------------------------------------------------------------
// Test session (marks), kept in rig/results/session-current.json
// ---------------------------------------------------------------------------------------------------------
const SESSION_FILE = path.join(RESULTS, 'session-current.json');
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function newSession() { return { startedAt: new Date().toISOString(), tester: '', marks: {}, faults: [] }; }
function loadSession() {
  try { return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')); } catch { return newSession(); }
}
let session = loadSession();
function saveSession() { fs.writeFileSync(SESSION_FILE, JSON.stringify(session, null, 2)); }
saveSession();

function nextFree(prefix, ext) {
  for (let n = 1; ; n++) {
    const name = `${prefix}-${today()}-${n}${ext}`;
    if (!fs.existsSync(path.join(RESULTS, name))) return name;
  }
}
function noteFault(text) { session.faults.push({ at: new Date().toISOString(), text }); saveSession(); }

// ---------------------------------------------------------------------------------------------------------
// Playwright runs
// ---------------------------------------------------------------------------------------------------------
const tests = { running: false, kind: null, startedAt: null, endedAt: null, output: '', result: null, proc: null };
const LAST_TESTS = path.join(RESULTS, 'tests-last.json');
try { tests.result = JSON.parse(fs.readFileSync(LAST_TESTS, 'utf8')); } catch { /* none yet */ }

function parseResult(out, code) {
  const counts = {};
  for (const m of out.matchAll(/^\s*(\d+) (passed|failed|flaky|skipped|did not run|interrupted)\b/gm)) counts[m[2]] = Number(m[1]);
  const failed = (counts.failed ?? 0) + (counts.interrupted ?? 0);
  const passed = counts.passed ?? 0;
  const ok = code === 0 && failed === 0 && passed > 0;
  const parts = Object.entries(counts).map(([k, v]) => `${v} ${k}`);
  // The test copy of the app never came up: no test ran, so say that in plain words instead of "FAILED".
  if (!ok && !parts.length && /from config\.webServer|webServer.*(was not able to start|exited early)|is already used/.test(out)) {
    return { ok, code, counts, notStarted: true, line: `NOT STARTED: the test copy of the app did not start, so nothing was tested. Try again (see the output for why).` };
  }
  return { ok, code, counts, line: `${ok ? 'PASSED' : 'FAILED'}: ${parts.length ? parts.join(', ') : 'no result line (see the output)'}` };
}

function startTests(kind) {
  if (tests.running) throw Object.assign(new Error('A test run is already going. Wait for it to end.'), { status: 409 });
  // The rig's own Playwright config: the app's config with a longer wait for the test copy to start (see that file).
  const pwArgs = ['test', '--config', 'rig/playwright.rig.config.ts', ...(kind === 'journey' ? ['e2e/journey.spec.ts'] : [])];
  Object.assign(tests, { running: true, kind, startedAt: new Date().toISOString(), endedAt: null, output: `> playwright ${pwArgs.join(' ')}  (E2E_PORT=${TEST_PORT})\n\n` });
  const proc = spawn(process.execPath, [path.join(RIG_DIR, 'test-host.mjs'), ...pwArgs], {
    cwd: ROOT, env: { ...process.env, E2E_PORT: String(TEST_PORT), FORCE_COLOR: '0', CI: '' }, stdio: ['pipe', 'pipe', 'pipe'],
  });
  tests.proc = proc;
  const add = (d) => { tests.output += d.toString('utf8').replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''); if (tests.output.length > 2_000_000) tests.output = tests.output.slice(-1_500_000); };
  proc.stdout.on('data', add);
  proc.stderr.on('data', add);
  proc.on('exit', (code) => {
    tests.running = false;
    tests.proc = null;
    tests.endedAt = new Date().toISOString();
    const r = parseResult(tests.output, code);
    tests.result = { kind, startedAt: tests.startedAt, endedAt: tests.endedAt, ...r };
    fs.writeFileSync(LAST_TESTS, JSON.stringify(tests.result, null, 2));
    fs.writeFileSync(path.join(RESULTS, 'tests-last.log'), tests.output);
    log(`Test run (${kind}) ended: ${r.line}`);
  });
}

function stopTestsTree() {
  if (!tests.proc || tests.proc.exitCode !== null) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(tests.proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else tests.proc.kill('SIGKILL');
  } catch { /* gone */ }
}

// ---------------------------------------------------------------------------------------------------------
// "Put the app in this state": each from reset data (unless it says otherwise), through the app's own API
// ---------------------------------------------------------------------------------------------------------
const BQ_CASES = ['broker-query-1', 'bq-7601', 'bq-7602', 'bq-7603', 'bq-7608', 'bq-7604', 'bq-7605', 'bq-7606', 'bq-7607', 'broker-query-10', 'broker-query-11'];

class Ctx {
  constructor(cookieHeader) { this.cookie = sessionCookie(cookieHeader); this.setCookie = null; }
  async call(method, p, body) {
    const t0 = Date.now();
    const r = await inner(method, `/api${p}`, { cookie: this.cookie, body });
    record({ at: new Date(t0).toISOString(), method, path: `/api${p}`, status: r.status, real: null, ms: Date.now() - t0, size: Buffer.byteLength(r.text), fault: null, byRig: true, reqBody: body, resBody: r.json });
    const sc = r.headers['set-cookie'];
    if (sc) {
      this.setCookie = sc;
      const m = String(sc[0]).match(new RegExp(`${COOKIE}=([^;]*)`));
      this.cookie = m && m[1] ? `${COOKIE}=${m[1]}` : null;
    }
    if (r.status >= 400) throw Object.assign(new Error(`${method} /api${p} answered ${r.status}: ${r.json?.error ?? r.text.slice(0, 200)}`), { status: 502 });
    return r.json;
  }
  async signedIn() {
    const s = await this.call('GET', '/session');
    if (!s?.user) await this.call('POST', '/session/demo');
  }
  async reset() { await this.signedIn(); await this.call('POST', '/reset'); }
  async waitRun(id, until = (run) => run.status === 'done' || run.status === 'stopped') {
    const end = Date.now() + 90_000;
    while (Date.now() < end) {
      const r = await inner('GET', `/api/runs/${encodeURIComponent(id)}`, { cookie: this.cookie });
      if (r.json?.run && until(r.json.run)) return r.json.run;
      await sleep(400);
    }
    throw new Error(`Run ${id} did not reach the state in 90 seconds.`);
  }
  async ownRun(caseIds = BQ_CASES) {
    const { id } = await this.call('POST', '/runs', { companyId: 'thornmere', caseIds, agent: { kind: 'own' } });
    await this.waitRun(id);
    return id;
  }
}
function sessionCookie(header) {
  const m = String(header ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`));
  return m && m[1] ? `${COOKIE}=${m[1]}` : null;
}

const PRESETS = [
  { id: 'signed-in', label: 'Signed in on Companies with starting data', async run(c) { await c.reset(); return '/companies'; } },
  { id: 'started', label: 'A company that was not started, now started (Larkstone Telecom)', async run(c) {
    await c.reset(); await c.call('POST', '/companies/larkstone/start'); return '/companies';
  } },
  { id: 'connect-two', label: 'Thornmere with two systems chosen on Connect', async run(c) {
    await c.reset(); await c.call('PUT', '/companies/thornmere/connection', { systems: ['claims', 'servicing'] }); return '/companies/thornmere/connect';
  } },
  { id: 'own-first', label: 'Your own agent, first run finished (11 Broker Query cases)', async run(c) {
    await c.reset(); const id = await c.ownRun(); return `/runs/${id}`;
  } },
  { id: 'own-compare', label: 'Your own agent, second run finished, and the Compare page of the two', async run(c) {
    await c.reset();
    const own = await c.ownRun();
    const { proof } = await c.call('GET', `/runs/${own}/cases/bq-7606`);
    const { id: again } = await c.call('POST', '/runs', proof.runAgain);
    await c.waitRun(again);
    return `/compare?a=${again}&b=${own}&case=bq-7606`;
  } },
  { id: 'held', label: 'A run held part way, as screen 10 is drawn (8 of 11 done)', async run(c) {
    await c.reset();
    const { id } = await c.call('POST', '/runs', { companyId: 'thornmere', caseIds: BQ_CASES, agent: { kind: 'template', templateId: 'broker-query' }, holdAt: 8 });
    await c.waitRun(id, (run) => run.counts.done >= 8);
    return `/runs/${id}`;
  } },
  { id: 'template-proof', label: 'A template run finished, and its proof (BQ-7606)', async run(c) {
    await c.reset();
    const { id } = await c.call('POST', '/runs', { companyId: 'thornmere', caseIds: BQ_CASES, agent: { kind: 'template', templateId: 'broker-query' } });
    await c.waitRun(id);
    return `/runs/${id}/cases/bq-7606`;
  } },
  { id: 'own-company', label: 'A company of your own exists (Harrow Mutual)', async run(c) {
    await c.reset();
    // The same body the form sends in the journey: health left out, short name Harrow, the first second door as HubSpot.
    const opts = await c.call('GET', '/new-company');
    const from = opts.companies.find((x) => x.id === 'thornmere');
    const systems = from.systems.map((s) => s.id).filter((id) => id !== 'health');
    const settings = Object.fromEntries(from.settings.flatMap((g) => g.fields.map((f) => [f.key, f.id === 'f-short' ? 'Harrow' : f.value])));
    const pairs = (from.pairs ?? []).map((p, i) => (i === 0 ? { ...p, product: 'hubspot' } : { ...p })).filter((p) => p.product && systems.includes(p.system));
    const { id } = await c.call('POST', '/companies', { name: 'Harrow Mutual', startsFrom: 'thornmere', systems, settings, namedDoors: pairs });
    return `/companies/${id}`;
  } },
  { id: 'inside-changed', label: 'Look inside on a record a run changed (BRK-7503, screen 11)', async run(c) {
    await c.reset();
    const r = await c.call('GET', '/companies/thornmere/records/servicing/sv_brokers/BRK-7503');
    if (!r?.change) throw new Error('BRK-7503 shows no change after reset; this state cannot be reached.');
    return '/companies/thornmere/inside?system=servicing&set=sv_brokers&record=BRK-7503';
  } },
  { id: 'empty-runs', label: 'Empty state: a company with no runs (Meridian Trust Bank)', async run(c) { await c.reset(); return '/companies/meridian/runs'; } },
  { id: 'empty-compare', label: 'Empty state: Compare with no other run (template run, case BQ-7601)', async run(c) {
    await c.reset(); return '/compare?a=run-2026-12-22-bq-template&case=bq-7601';
  } },
  { id: 'empty-filter', label: 'Empty state: Companies with a filter that matches nothing (shaped like Gong)', async run(c) {
    await c.reset(); return '/companies?product=gong';
  } },
];

// ---------------------------------------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------------------------------------
function totals() {
  const t = { pass: 0, fail: 0, skip: 0, none: 0, total: CHECKPOINTS.length };
  for (const c of CHECKPOINTS) { const m = session.marks[c.id]?.mark; if (m === 'pass') t.pass++; else if (m === 'fail') t.fail++; else if (m === 'skip') t.skip++; else t.none++; }
  return t;
}
function writeReport(tester) {
  const name = nextFree('SICAYA-RIG-TEST-REPORT', '.md');
  const t = totals();
  const built = mtime(path.join(ROOT, 'dist-server', 'index.js'));
  const word = { pass: 'Pass', fail: 'Fail', skip: 'Skip' };
  const L = [];
  L.push(`# Sicaya test rig report, ${today()}`, '');
  L.push(`- Tester: ${tester || 'not given'}`);
  L.push(`- Test session started: ${new Date(session.startedAt).toLocaleString('en-GB')}`);
  L.push(`- Report written: ${new Date().toLocaleString('en-GB')}`);
  L.push(`- App built: ${built ? new Date(built).toLocaleString('en-GB') : 'unknown'}`);
  L.push(`- Address: http://localhost:${RIG_PORT}/`, '');
  L.push('## Totals', '', `Passed ${t.pass}, failed ${t.fail}, skipped ${t.skip}, not marked ${t.none}, of ${t.total} checkpoints.`, '');
  const failed = CHECKPOINTS.filter((c) => session.marks[c.id]?.mark === 'fail');
  L.push('## Failed checkpoints', '');
  if (!failed.length) L.push('None.');
  for (const c of failed) L.push(`- **${c.id} ${c.title}**: ${session.marks[c.id].note || 'no note'}`);
  L.push('', '## Every checkpoint', '', '| # | Step | Checkpoint | Mark | Note |', '|---|---|---|---|---|');
  for (const c of CHECKPOINTS) {
    const m = session.marks[c.id];
    const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    L.push(`| ${c.id} | ${c.step} | ${cell(c.title)} | ${m?.mark ? word[m.mark] : 'Not marked'} | ${cell(m?.note)} |`);
  }
  L.push('', '## Faults switched on during the session', '');
  if (!session.faults.length) L.push('None.');
  for (const f of session.faults) L.push(`- ${new Date(f.at).toLocaleTimeString('en-GB')}: ${f.text}`);
  L.push('', '## Last automated test result', '');
  if (tests.result) L.push(`${tests.result.kind === 'journey' ? 'Journey test' : 'All the tests'}, ended ${new Date(tests.result.endedAt).toLocaleString('en-GB')}: ${tests.result.line}`);
  else L.push('No automated test was run.');
  L.push('');
  fs.writeFileSync(path.join(RESULTS, name), L.join('\n'));
  session.tester = tester;
  saveSession();
  return name;
}

// ---------------------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' };

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(data);
}
function readJson(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { resolve({}); } });
  });
}
function sendFile(res, file, extra = {}) {
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'Not found.' });
    send(res, 200, data, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', ...extra });
  });
}

async function rigApi(req, res, url) {
  const p = url.pathname.slice('/rig/api'.length);
  const m = req.method;

  if (p === '/state' && m === 'GET') {
    const cookie = sessionCookie(req.headers.cookie);
    let user = null, companies = null, runs = null;
    if (appState === 'running') {
      try {
        const s = await inner('GET', '/api/session', { cookie });
        user = s.json?.user ?? null;
        if (user) {
          const cs = await inner('GET', '/api/companies', { cookie });
          const list = cs.json?.companies ?? [];
          companies = { total: list.length, started: list.filter((c) => c.status === 'running').map((c) => c.name) };
          const rs = await inner('GET', '/api/runs', { cookie });
          runs = rs.json?.runs?.length ?? 0;
        }
      } catch { /* app busy */ }
    }
    return send(res, 200, {
      app: { state: appState, startedAt: app?.startedAt ?? null, builtAt: new Date(mtime(path.join(ROOT, 'dist-server', 'index.js'))).toISOString(), port: APP_PORT },
      rig: { port: RIG_PORT, testPort: TEST_PORT },
      user, companies, runs,
      faults, faultsOn: faultSummary(),
      tests: { running: tests.running, kind: tests.kind },
      calls: callSeq,
      presets: PRESETS.map(({ id, label }) => ({ id, label })),
    });
  }
  if (p === '/journey' && m === 'GET') return send(res, 200, JOURNEY);
  if (p === '/calls' && m === 'GET') {
    const since = Number(url.searchParams.get('since') ?? 0);
    return send(res, 200, { last: callSeq, calls: calls.filter((c) => c.id > since) });
  }
  if (p === '/calls' && m === 'DELETE') { calls.length = 0; return send(res, 200, { last: callSeq }); }
  if (p === '/faults' && m === 'POST') {
    const b = await readJson(req);
    if ('delayMs' in b) {
      const v = Math.max(0, Math.min(60_000, Number(b.delayMs) || 0));
      if (v !== faults.delayMs) noteFault(v ? `Delay every API call by ${v} ms: on` : 'Delay: off');
      faults.delayMs = v;
    }
    if ('failNext' in b) { faults.failNext = !!b.failNext; noteFault(`Fail the next API call with 500: ${faults.failNext ? 'on' : 'off'}`); }
    if ('failMatch' in b) {
      const fm = b.failMatch;
      if (fm && String(fm.text ?? '').trim()) {
        const status = Math.max(400, Math.min(599, Number(fm.status) || 500));
        faults.failMatch = { text: String(fm.text).trim(), status };
        noteFault(`Fail every API call whose path contains "${faults.failMatch.text}" with ${status}: on`);
      } else if (faults.failMatch) { faults.failMatch = null; noteFault('Fail calls by path: off'); }
    }
    if ('endSession' in b) { faults.endSession = !!b.endSession; noteFault(`End the session at the next API call: ${faults.endSession ? 'on' : 'off'}`); }
    return send(res, 200, { faults, faultsOn: faultSummary() });
  }
  if (p === '/restart' && m === 'POST') {
    log('Restarting the back end.');
    await restartApp();
    log('Back end restarted.');
    return send(res, 200, { ok: true, startedAt: app?.startedAt });
  }
  if (p === '/reset' && m === 'POST') {
    const c = new Ctx(req.headers.cookie);
    await c.reset();
    return send(res, 200, { ok: true }, c.setCookie ? { 'set-cookie': c.setCookie } : {});
  }
  const pm = p.match(/^\/presets\/([\w-]+)$/);
  if (pm && m === 'POST') {
    const preset = PRESETS.find((x) => x.id === pm[1]);
    if (!preset) return send(res, 404, { error: 'No such state.' });
    const c = new Ctx(req.headers.cookie);
    try {
      const go = await preset.run(c);
      return send(res, 200, { ok: true, go }, c.setCookie ? { 'set-cookie': c.setCookie } : {});
    } catch (e) {
      return send(res, e.status ?? 500, { error: e.message }, c.setCookie ? { 'set-cookie': c.setCookie } : {});
    }
  }
  if (p === '/marks' && m === 'GET') return send(res, 200, { session, totals: totals() });
  if (p === '/marks' && m === 'POST') {
    const b = await readJson(req);
    if (!CHECKPOINTS.some((c) => c.id === b.id)) return send(res, 400, { error: 'No such checkpoint.' });
    if (!b.mark && !b.note) delete session.marks[b.id];
    else session.marks[b.id] = { mark: ['pass', 'fail', 'skip'].includes(b.mark) ? b.mark : null, note: String(b.note ?? ''), at: new Date().toISOString() };
    saveSession();
    return send(res, 200, { session, totals: totals() });
  }
  if (p === '/marks/new-session' && m === 'POST') {
    const name = nextFree('session', '.json');
    fs.writeFileSync(path.join(RESULTS, name), JSON.stringify({ ...session, endedAt: new Date().toISOString() }, null, 2));
    session = newSession();
    saveSession();
    return send(res, 200, { filed: name, session, totals: totals() });
  }
  if (p === '/report' && m === 'POST') {
    const b = await readJson(req);
    const name = writeReport(String(b.tester ?? '').trim());
    return send(res, 200, { file: name, url: `/rig/api/report/${name}`, path: path.join(RESULTS, name) });
  }
  const rm = p.match(/^\/report\/(SICAYA-RIG-TEST-REPORT-[\w-]+\.md)$/);
  if (rm && m === 'GET') return sendFile(res, path.join(RESULTS, rm[1]), { 'content-disposition': `attachment; filename="${rm[1]}"` });
  if (p === '/tests' && m === 'GET') {
    const from = Number(url.searchParams.get('from') ?? 0);
    return send(res, 200, { running: tests.running, kind: tests.kind, startedAt: tests.startedAt, endedAt: tests.endedAt, length: tests.output.length, output: tests.output.slice(from), result: tests.result, testPort: TEST_PORT });
  }
  if (p === '/tests' && m === 'POST') {
    const b = await readJson(req);
    try { startTests(b.kind === 'all' ? 'all' : 'journey'); } catch (e) { return send(res, e.status ?? 500, { error: e.message }); }
    return send(res, 200, { running: true, kind: tests.kind });
  }
  return send(res, 404, { error: 'Not found.' });
}

function stripFrameBlocks(headers) {
  const out = { ...headers };
  delete out['x-frame-options'];
  for (const k of ['content-security-policy', 'content-security-policy-report-only']) {
    if (!out[k]) continue;
    const v = (Array.isArray(out[k]) ? out[k] : [out[k]]).map((s) => String(s).split(';').filter((d) => !/^\s*frame-ancestors\b/i.test(d)).join(';').trim()).filter(Boolean);
    if (v.length) out[k] = v; else delete out[k];
  }
  return out;
}

async function passThrough(req, res, url) {
  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
  const byRig = req.headers['x-rig'] === '1';
  const t0 = Date.now();
  if (appState !== 'running') return send(res, 503, { error: 'The back end is restarting. Try again in a moment.' });

  // Faults apply to /api only, and never to the console's own calls (X-Rig: 1), so that the tester's next click
  // in the app meets the fault, not a call the console makes in the background.
  let fault = null;
  if (isApi && !byRig) {
    if (faults.delayMs > 0) { fault = `delay ${faults.delayMs} ms`; await sleep(faults.delayMs); }
    let answer = null;
    if (faults.endSession) {
      faults.endSession = false;
      noteFault('The session was ended (401) at a call to ' + url.pathname);
      const cookie = sessionCookie(req.headers.cookie);
      if (cookie) { try { await inner('DELETE', '/api/session', { cookie }); } catch { /* app busy */ } }
      fault = [fault, 'session ended'].filter(Boolean).join(', ');
      answer = { status: 401, body: { error: 'Sign in to go on.' }, headers: { 'set-cookie': `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0` } };
    } else if (faults.failNext) {
      faults.failNext = false;
      noteFault('The next-call fault failed ' + req.method + ' ' + url.pathname);
      fault = [fault, 'failed next call (500)'].filter(Boolean).join(', ');
      answer = { status: 500, body: { error: 'Fault switched on in the test rig.' } };
    } else if (faults.failMatch && (url.pathname + url.search).includes(faults.failMatch.text)) {
      fault = [fault, `failed by path (${faults.failMatch.status})`].filter(Boolean).join(', ');
      answer = { status: faults.failMatch.status, body: { error: 'Fault switched on in the test rig.' } };
    }
    if (answer) {
      req.resume();
      const text = JSON.stringify(answer.body);
      record({ at: new Date(t0).toISOString(), method: req.method, path: url.pathname + url.search, status: answer.status, real: null, ms: Date.now() - t0, size: Buffer.byteLength(text), fault, byRig, reqBody: undefined, resBody: answer.body });
      return send(res, answer.status, answer.body, answer.headers ?? {});
    }
  }

  const headers = { ...req.headers, host: `127.0.0.1:${APP_PORT}` };
  delete headers['x-rig'];
  const reqChunks = [];
  let reqSize = 0;
  const up = http.request({ host: '127.0.0.1', port: APP_PORT, method: req.method, path: req.url, headers }, (ans) => {
    const outHeaders = stripFrameBlocks(ans.headers);
    res.writeHead(ans.statusCode ?? 502, outHeaders);
    const resChunks = [];
    let resSize = 0;
    ans.on('data', (c) => { resSize += c.length; if (isApi && resSize <= MAX_BODY) resChunks.push(c); });
    ans.pipe(res);
    ans.on('end', () => {
      if (!isApi) return;
      const real = ans.headers['x-sicaya-status'] ? Number(ans.headers['x-sicaya-status']) : null;
      record({
        at: new Date(t0).toISOString(), method: req.method, path: url.pathname + url.search, status: ans.statusCode, real, ms: Date.now() - t0, size: resSize, fault, byRig,
        reqBody: reqSize <= MAX_BODY ? parseBody(Buffer.concat(reqChunks), req.headers['content-type']) : undefined,
        resBody: resSize <= MAX_BODY ? parseBody(Buffer.concat(resChunks), ans.headers['content-type']) : undefined,
      });
    });
  });
  up.on('error', (e) => {
    if (!res.headersSent) send(res, 502, { error: `The rig could not reach the app: ${e.message}` });
    else res.destroy();
    if (isApi) record({ at: new Date(t0).toISOString(), method: req.method, path: url.pathname + url.search, status: 502, real: null, ms: Date.now() - t0, size: 0, fault, byRig });
  });
  req.on('data', (c) => { reqSize += c.length; if (isApi && reqSize <= MAX_BODY) reqChunks.push(c); });
  req.pipe(up);
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, `http://localhost:${RIG_PORT}`); } catch { return send(res, 400, { error: 'Bad address.' }); }
  try {
    if (url.pathname === '/rig') { res.writeHead(302, { location: '/rig/' }); return res.end(); }
    if (url.pathname.startsWith('/rig/api/')) return await rigApi(req, res, url);
    if (url.pathname.startsWith('/rig/reference/')) {
      const name = decodeURIComponent(url.pathname.slice('/rig/reference/'.length));
      if (!/^[\w.-]+\.png$/.test(name)) return send(res, 404, { error: 'Not found.' });
      return sendFile(res, path.join(REFERENCE, name));
    }
    if (url.pathname.startsWith('/rig/')) {
      const rel = url.pathname === '/rig/' ? 'index.html' : decodeURIComponent(url.pathname.slice('/rig/'.length));
      if (!/^[\w.-]+$/.test(rel)) return send(res, 404, { error: 'Not found.' });
      return sendFile(res, path.join(CONSOLE_DIR, rel));
    }
    return await passThrough(req, res, url);
  } catch (e) {
    log('Error:', e.message);
    if (!res.headersSent) send(res, 500, { error: e.message });
  }
});

// ---------------------------------------------------------------------------------------------------------
// Start and stop
// ---------------------------------------------------------------------------------------------------------
let stopping = false;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  log('Stopping the rig and the app.');
  stopTestsTree();
  server.close();
  await Promise.race([stopApp(), sleep(3000)]);
  process.exit(code);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) process.on(sig, () => shutdown(0));
process.on('exit', () => {
  stopTestsTree();
  if (app) { try { app.proc.kill(); } catch { /* gone */ } }
});

buildIfNeeded();
server.on('error', (e) => { log(`The rig could not listen on 127.0.0.1:${RIG_PORT}: ${e.message}`); shutdown(1); });
try {
  await startApp();
} catch (e) {
  log(e.message);
  await shutdown(1);
}
server.listen(RIG_PORT, '127.0.0.1', () => {
  log(`App running on 127.0.0.1:${APP_PORT} (inner). Rig ready:`);
  log(`  the app:     http://localhost:${RIG_PORT}/`);
  log(`  the console: http://localhost:${RIG_PORT}/rig`);
  log('Press Ctrl+C to stop both.');
  if (args.has('--open')) {
    const target = `http://localhost:${RIG_PORT}/rig`;
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', target], { detached: true, stdio: 'ignore' }).unref();
    else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
  }
});
