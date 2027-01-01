// Self-check of the Sicaya test rig. Starts the rig as a child on 8855 (app 8852, tests 8881), drives the console
// with Playwright (installed Edge, headless) and prints one PASS or FAIL line per check. Results go to
// rig/results/selfcheck/ (screenshots) and rig/results/selfcheck/run/ (the marks and reports of this check only,
// so the tester's own session is untouched).
//
//   node rig/selfcheck.mjs [--skip-tests]
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const RIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(RIG_DIR, '..');
const OUT = path.join(RIG_DIR, 'results', 'selfcheck');
const RUN = path.join(OUT, 'run');
const RIG_PORT = 8855, APP_PORT = 8852, TEST_PORT = 8881;
const BASE = `http://127.0.0.1:${RIG_PORT}`;
const skipTests = process.argv.includes('--skip-tests');

fs.rmSync(RUN, { recursive: true, force: true });
fs.mkdirSync(RUN, { recursive: true });

const results = [];
function line(ok, name, detail = '') {
  results.push({ ok, name });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
async function check(name, fn) {
  try {
    const detail = await fn();
    line(true, name, typeof detail === 'string' ? detail : '');
  } catch (e) {
    line(false, name, String(e.message ?? e).split('\n')[0].slice(0, 300));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error(msg); }
async function until(fn, msg, ms = 15000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await sleep(200);
  }
  throw new Error(msg + (last instanceof Error ? `: ${last.message}` : ''));
}
function listening(ports) {
  const out = execFileSync('netstat', ['-ano'], { encoding: 'utf8' });
  return ports.filter((p) => out.split('\n').some((l) => new RegExp(`:${p}\\s`).test(l) && /LISTEN/.test(l)));
}

// ------------------------------------------------------------------ start the rig
const busyAlready = listening([RIG_PORT, APP_PORT, TEST_PORT]);
if (busyAlready.length) { console.log(`FAIL  ports already in use: ${busyAlready.join(', ')}`); process.exit(1); }

const rigLog = fs.createWriteStream(path.join(OUT, 'rig-output.log'));
const rig = spawn(process.execPath, [path.join(RIG_DIR, 'server.mjs')], {
  cwd: ROOT,
  env: { ...process.env, RIG_PORT: String(RIG_PORT), RIG_APP_PORT: String(APP_PORT), RIG_TEST_PORT: String(TEST_PORT), RIG_RESULTS: RUN },
  stdio: ['pipe', 'pipe', 'pipe'],
});
rig.stdout.pipe(rigLog);
rig.stderr.pipe(rigLog);
let browser;
const stopAll = async () => {
  try { await browser?.close(); } catch { /* closed */ }
  if (rig.exitCode === null) { rig.kill(); await new Promise((r) => rig.once('exit', r)); }
};
process.on('SIGINT', async () => { await stopAll(); process.exit(130); });

try {
  await until(async () => (await fetch(`${BASE}/rig/api/state`)).ok, 'the rig did not start', 180_000);

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await context.newPage();
  page.on('dialog', (d) => d.accept());
  const app = page.frameLocator('#frame');
  const framePath = () => page.evaluate(() => { const l = document.getElementById('frame').contentWindow.location; return l.pathname + l.search; });
  const api = async (method, p, data) => {
    const r = await page.request.fetch(`${BASE}/api${p}`, { method, data });
    let json = null; try { json = await r.json(); } catch { /* none */ }
    return { status: r.status(), json, headers: r.headers() };
  };
  const tab = (name) => page.locator(`.tabs [data-tab=${name}]`).click();
  const shot = (name) => page.screenshot({ path: path.join(OUT, name) });

  // 1. /rig loads; sign in
  await check('/rig loads and the frame shows the sign-in page', async () => {
    await page.goto(`${BASE}/rig`);
    await app.getByRole('heading', { name: 'Sign in', level: 1 }).waitFor({ timeout: 20000 });
    assert((await framePath()).startsWith('/sign-in'), 'frame not on /sign-in: ' + (await framePath()));
    await page.getByText('Test rig. Not part of the product.').waitFor();
  });
  await check('"Sign in as the demo account" lands the frame on Companies', async () => {
    await tab('state');
    await page.locator('#sign-in').click();
    await app.getByRole('heading', { name: 'Simulated companies', level: 1 }).waitFor({ timeout: 20000 });
    assert((await framePath()) === '/companies', 'frame at ' + (await framePath()));
    await until(async () => (await page.locator('#state-facts').textContent()).includes('Local user'), 'State does not show Local user');
  });
  await shot('01-state-tab-signed-in.png');

  // 2. A short walk through the rig's address
  await check('a walk through the rig: Thornmere, Cases, run your own agent to the end, open a proof', async () => {
    const main = app.getByRole('main');
    await main.getByRole('link', { name: 'Thornmere Mutual Insurance' }).click();
    await app.getByRole('navigation', { name: 'Company' }).getByRole('link', { name: 'Cases', exact: true }).click();
    await app.locator('#case-set').selectOption('broker-query');
    await main.getByRole('button', { name: 'Run 11 cases' }).click();
    await app.locator('main h1').filter({ hasText: 'Ran 11 cases' }).waitFor({ timeout: 60000 });
    await main.getByRole('link', { name: 'Proof of case BQ-7606' }).click();
    await app.locator('main .verdict').filter({ hasText: 'Fail' }).waitFor({ timeout: 15000 });
    const p = await framePath();
    assert(/^\/runs\/run-\d{4}-\d{2}-\d{2}-\d+\/cases\/bq-7606$/.test(p), 'frame at ' + p);
    await until(async () => (await page.locator('#addr').inputValue()) === p, 'the address field does not follow the frame');
    return p;
  });

  // 3. Journey: Go, marks survive a reload, new session files the old one
  await tab('journey');
  await check('"Go" on a checkpoint moves the frame', async () => {
    await page.locator('#cp-07 .go').click();
    await until(async () => (await framePath()) === '/companies/thornmere', 'frame not on /companies/thornmere');
    await app.getByRole('heading', { name: 'Thornmere Mutual Insurance', level: 1 }).waitFor();
  });
  await check('a mark with a note survives a reload', async () => {
    await page.locator('#cp-04 .mark.fail').click();
    await page.locator('#cp-04 textarea').fill('Selfcheck note: row count wrong');
    await page.locator('#cp-04 textarea').blur();
    await until(async () => JSON.parse(fs.readFileSync(path.join(RUN, 'session-current.json'), 'utf8')).marks['04']?.note === 'Selfcheck note: row count wrong', 'mark not saved');
    await page.reload();
    await page.locator('#cp-04.fail').waitFor({ timeout: 10000 });
    assert((await page.locator('#cp-04 textarea').inputValue()) === 'Selfcheck note: row count wrong', 'note lost');
    assert((await page.locator('#count').textContent()).startsWith('1 of 38 marked'), 'count: ' + (await page.locator('#count').textContent()));
  });
  await check('"Start a new test session" files the old one', async () => {
    await page.locator('#new-session').click();
    await until(async () => (await page.locator('#count').textContent()).startsWith('0 of 38'), 'count not reset');
    const filed = fs.readdirSync(RUN).filter((f) => /^session-\d{4}-\d{2}-\d{2}-\d+\.json$/.test(f));
    assert(filed.length === 1, 'filed: ' + filed.join(', '));
    const old = JSON.parse(fs.readFileSync(path.join(RUN, filed[0]), 'utf8'));
    assert(old.marks['04']?.mark === 'fail', 'filed session lacks the mark');
    assert(!(await page.locator('#cp-04').getAttribute('class')).includes('fail'), 'new session still shows the mark');
    return filed[0];
  });

  // 4. Every "Put the app in this state" button
  await tab('state');
  const preset = async (id) => {
    await page.locator(`[data-preset=${id}]`).click();
    await until(async () => /^(Done|Failed)/.test((await page.locator('#state-msg').textContent()) ?? ''), `preset ${id} did not end`, 120000);
    const msg = await page.locator('#state-msg').textContent();
    assert(msg.startsWith('Done'), msg);
    await sleep(300);
  };
  const atPage = async (re) => until(async () => re.test(await framePath()), `frame not at ${re}`, 15000);
  const companies = async () => (await api('GET', '/companies')).json.companies;
  const started = async () => (await companies()).filter((c) => c.status === 'running').map((c) => c.id).sort().join(',');
  const runsCount = async () => (await api('GET', '/runs')).json.runs.length;

  const presetChecks = {
    'signed-in': async () => {
      await atPage(/^\/companies$/);
      assert((await api('GET', '/session')).json.user?.name === 'Local user', 'not signed in');
      assert((await started()) === 'thornmere', 'started: ' + (await started()));
      assert((await runsCount()) === 3, 'runs ' + (await runsCount()));
      await app.getByRole('heading', { name: 'Simulated companies' }).waitFor();
    },
    started: async () => {
      await atPage(/^\/companies$/);
      assert((await started()) === 'larkstone,thornmere', 'started: ' + (await started()));
      await app.locator('tbody tr', { hasText: 'Larkstone Telecom' }).filter({ hasText: 'Running' }).waitFor();
    },
    'connect-two': async () => {
      await atPage(/^\/companies\/thornmere\/connect$/);
      const c = (await api('GET', '/companies/thornmere/connection')).json;
      assert(c.chosen.join(',') === 'claims,servicing', 'chosen ' + c.chosen);
      await app.getByText(/^2 of 18 chosen/).waitFor({ timeout: 20000 });
    },
    'own-first': async () => {
      await atPage(/^\/runs\/run-[\w-]+$/);
      const id = (await framePath()).split('/').pop();
      const { run } = (await api('GET', `/runs/${id}`)).json;
      assert(run.status === 'done' && run.counts.done === 11 && run.agent.kind === 'own', `run ${run.status} ${run.counts.done} ${run.agent.kind}`);
      assert((await runsCount()) === 4, 'runs ' + (await runsCount()));
      await app.locator('main h1').filter({ hasText: 'Ran 11 cases' }).waitFor();
      await app.locator('section[aria-label="Run details"]').filter({ hasText: 'naive_agent.py' }).waitFor();
    },
    'own-compare': async () => {
      await atPage(/^\/compare\?a=run-[\w-]+&b=run-[\w-]+&case=bq-7606$/);
      const q = new URLSearchParams((await framePath()).split('?')[1]);
      for (const id of [q.get('a'), q.get('b')]) assert((await api('GET', `/runs/${id}`)).json.run.status === 'done', id + ' not done');
      assert((await runsCount()) === 5, 'runs ' + (await runsCount()));
      const cmp = (await api('GET', `/compare?a=${q.get('a')}&b=${q.get('b')}&case=bq-7606`)).json.comparison;
      assert(cmp.b, 'compare has no b');
      await app.getByRole('region', { name: 'Run A' }).getByRole('heading').filter({ hasText: 'ported_agent.py' }).waitFor();
      await app.getByRole('region', { name: 'Run B' }).getByRole('heading').filter({ hasText: 'naive_agent.py' }).waitFor();
    },
    held: async () => {
      await atPage(/^\/runs\/run-[\w-]+$/);
      const id = (await framePath()).split('/').pop();
      await sleep(1500);
      const { run } = (await api('GET', `/runs/${id}`)).json;
      assert(run.status === 'running' && run.counts.done === 8 && run.counts.total === 11, `run ${run.status} ${run.counts.done}/${run.counts.total}`);
      await app.getByText('8 of 11 done').first().waitFor();
      // Stop it, so it does not hold the next checks.
      await api('POST', `/runs/${id}/stop`);
    },
    'template-proof': async () => {
      await atPage(/^\/runs\/run-[\w-]+\/cases\/bq-7606$/);
      const id = (await framePath()).split('/')[2];
      const { run } = (await api('GET', `/runs/${id}`)).json;
      assert(run.status === 'done' && run.agent.kind === 'template', `run ${run.status} ${run.agent.kind}`);
      await app.locator('main .verdict').filter({ hasText: 'Pass' }).waitFor();
      await app.getByText('9 seconds, 4 model calls').waitFor();
    },
    'own-company': async () => {
      await atPage(/^\/companies\/harrow-mutual$/);
      const list = await companies();
      assert(list[0].id === 'harrow-mutual' && list.length === 21, 'first ' + list[0].id + ', ' + list.length);
      await app.getByRole('heading', { name: 'The 17 systems' }).waitFor();
    },
    'inside-changed': async () => {
      await atPage(/^\/companies\/thornmere\/inside\?system=servicing&set=sv_brokers&record=BRK-7503$/);
      const r = (await api('GET', '/companies/thornmere/records/servicing/sv_brokers/BRK-7503')).json;
      assert(r.change, 'no change on BRK-7503');
      await app.getByRole('link', { name: 'See the proof' }).waitFor();
    },
    'empty-runs': async () => {
      await atPage(/^\/companies\/meridian\/runs$/);
      assert((await api('GET', '/runs?companyId=meridian')).json.runs.length === 0, 'meridian has runs');
      await app.getByText('No runs yet.').waitFor();
    },
    'empty-compare': async () => {
      await atPage(/^\/compare\?a=run-2026-12-22-bq-template&case=bq-7601$/);
      assert((await api('GET', '/compare?a=run-2026-12-22-bq-template&case=bq-7601')).json.comparison.b === null, 'compare has a b');
      await app.getByText('No other run of this case yet.').waitFor();
    },
    'empty-filter': async () => {
      await atPage(/^\/companies\?product=gong$/);
      assert((await api('GET', '/companies?product=gong')).json.companies.length === 0, 'gong matches companies');
      await app.getByText('No company matches.').waitFor();
    },
  };
  for (const [id, fn] of Object.entries(presetChecks)) {
    const label = await page.locator(`[data-preset=${id}]`).textContent();
    await check(`state: ${label}`, async () => { await preset(id); await fn(); });
    if (id === 'held') await shot('02-held-run-state-tab.png');
  }

  // 5. Calls
  await check('Calls lists the calls with the right status; the console\'s own calls are tagged', async () => {
    await page.evaluate(() => { document.getElementById('frame').contentWindow.location.href = '/companies/no-such-company'; });
    await app.getByText(/not found|could not be found|no such/i).first().waitFor({ timeout: 15000 }).catch(() => {});
    await sleep(1500);
    await tab('calls');
    await page.locator('#hide-rig').uncheck();
    const rows = page.locator('#calls tr');
    await until(async () => (await rows.count()) > 5, 'too few rows');
    const quiet = rows.filter({ hasText: 'GET /api/companies/no-such-company' }).first();
    await until(async () => /200 \(404 quiet\)/.test(await quiet.locator('.status').textContent()), 'the not-found read is not shown as 200 (404 quiet)');
    const okRow = rows.filter({ hasText: 'GET /api/session' }).filter({ hasNot: page.locator('.tag.rig') }).first();
    assert((await okRow.locator('.status').textContent()) === '200', 'GET /api/session not 200');
    const rigRow = rows.filter({ hasText: 'POST /api/reset' }).first();
    assert(await rigRow.locator('.tag.rig').count() === 1, 'the console\'s reset call is not tagged');
    await page.locator('#hide-rig').check();
    assert(await page.locator('#calls .tag.rig').count() === 0, 'hiding the console\'s calls does not hide them');
    await quiet.click().catch(async () => { await page.locator('#hide-rig').uncheck(); await rows.filter({ hasText: 'GET /api/companies/no-such-company' }).first().click(); });
    await page.locator('#call-detail pre').first().waitFor();
    assert((await page.locator('#call-detail').textContent()).includes('No such company') || (await page.locator('#call-detail').textContent()).includes('error'), 'detail lacks the answer');
  });
  await shot('03-calls-tab.png');

  // 6. Faults
  await tab('faults');
  const raw = (p, init = {}) => page.evaluate(async ([p, init]) => {
    const t0 = performance.now();
    const r = await fetch(p, init);
    return { status: r.status, ms: performance.now() - t0, text: await r.text() };
  }, [p, init]);
  const bar = page.locator('#fault-bar');
  const lastCall = async () => (await (await fetch(`${BASE}/rig/api/calls`)).json()).calls.filter((c) => !c.byRig).pop();
  await check('fault: delay every call', async () => {
    await page.locator('#delay').fill('1500');
    await page.locator('#delay-set').click();
    await until(async () => (await bar.isVisible()) && (await bar.textContent()).includes('delayed by 1500 ms'), 'no bar');
    const r = await raw('/api/session');
    assert(r.ms >= 1400 && r.status === 200, `took ${Math.round(r.ms)} ms, ${r.status}`);
    const c = await lastCall();
    assert(c.fault?.includes('delay'), 'not marked: ' + c.fault);
    await page.locator('#delay-off').click();
    await until(async () => !(await bar.isVisible()), 'bar stays');
    const r2 = await raw('/api/session');
    assert(r2.ms < 1000, `still slow: ${Math.round(r2.ms)} ms`);
    return `${Math.round(r.ms)} ms, then ${Math.round(r2.ms)} ms`;
  });
  await check('fault: fail the next call', async () => {
    await page.locator('#fail-next').click();
    await until(async () => (await bar.isVisible()) && (await bar.textContent()).includes('next API call fails'), 'no bar');
    await shot('04-fault-bar.png');
    const r = await raw('/api/companies');
    assert(r.status === 500 && JSON.parse(r.text).error === 'Fault switched on in the test rig.', `${r.status} ${r.text}`);
    assert((await lastCall()).fault?.includes('500'), 'not marked');
    const r2 = await raw('/api/companies');
    assert(r2.status === 200, 'second call ' + r2.status);
    await until(async () => !(await bar.isVisible()), 'bar stays after the fault was used');
    await page.locator('#fail-next').click();
    await until(async () => bar.isVisible(), 'no bar');
    await page.locator('#fail-next-off').click();
    await until(async () => !(await bar.isVisible()), 'switching off leaves the bar');
    assert((await raw('/api/companies')).status === 200, 'switched off, still fails');
  });
  await check('fault: fail every call whose path contains a text', async () => {
    await page.locator('#match-text').fill('/runs');
    await page.locator('#match-status').selectOption('503');
    await page.locator('#match-set').click();
    await until(async () => (await bar.isVisible()) && (await bar.textContent()).includes('"/runs" fail with 503'), 'no bar');
    assert((await raw('/api/runs')).status === 503, '/api/runs not 503');
    assert((await lastCall()).fault?.includes('503'), 'not marked');
    assert((await raw('/api/companies')).status === 200, '/api/companies faulted');
    await page.locator('#match-off').click();
    await until(async () => !(await bar.isVisible()), 'bar stays');
    assert((await raw('/api/runs')).status === 200, 'still fails after off');
  });
  await check('fault: end the session now', async () => {
    await page.locator('#end-session').click();
    await until(async () => (await bar.isVisible()) && (await bar.textContent()).includes('session ends'), 'no bar');
    await page.evaluate(() => { document.getElementById('frame').contentWindow.location.href = '/companies'; });
    await until(async () => (await framePath()).startsWith('/sign-in'), 'the app did not go to sign in: ' + (await framePath()), 20000);
    const calls = (await (await fetch(`${BASE}/rig/api/calls`)).json()).calls;
    const ended = calls.filter((c) => c.fault?.includes('session ended'));
    assert(ended.length === 1 && ended[0].status === 401, 'not marked 401');
    assert((await api('GET', '/session')).json.user === null, 'still signed in');
    await until(async () => !(await bar.isVisible()), 'bar stays after the session was ended');
    // On, then off, changes nothing.
    await page.locator('#end-session').click();
    await until(async () => bar.isVisible(), 'no bar');
    await page.locator('#end-session-off').click();
    await until(async () => !(await bar.isVisible()), 'bar stays');
    return `the app went to ${await framePath()}`;
  });

  // 7. Reset and restart
  await tab('state');
  await check('"Reset the data" puts the data back', async () => {
    await page.locator('#sign-in').click();
    await atPage(/^\/companies$/);
    assert((await api('POST', '/companies/larkstone/start')).status === 200, 'could not start larkstone');
    assert((await started()).includes('larkstone'), 'larkstone not started');
    await page.locator('#reset').click();
    await until(async () => (await page.locator('#state-msg').textContent()).startsWith('The data is back'), 'reset did not end');
    assert((await started()) === 'thornmere', 'started after reset: ' + (await started()));
    assert((await runsCount()) === 3, 'runs after reset ' + (await runsCount()));
    assert((await api('GET', '/session')).json.user, 'reset signed out');
  });
  await check('"Restart the back end" ends the session', async () => {
    const before = (await (await fetch(`${BASE}/rig/api/state`)).json()).app.startedAt;
    await page.locator('#restart').click();
    await until(async () => (await page.locator('#state-msg').textContent()).startsWith('The back end was restarted'), 'restart did not end', 60000);
    const after = (await (await fetch(`${BASE}/rig/api/state`)).json()).app.startedAt;
    assert(after !== before, 'same start time');
    assert((await api('GET', '/session')).json.user === null, 'still signed in after restart');
    await app.getByRole('heading', { name: 'Sign in', level: 1 }).waitFor({ timeout: 20000 });
    await page.locator('#sign-in').click();
    await atPage(/^\/companies$/);
  });

  // 8. Sizes
  await check('a size choice changes the frame\'s width; 1440 is scaled when the window is smaller', async () => {
    const box = () => page.evaluate(() => {
      const b = document.getElementById('frame-box'); const f = document.getElementById('frame');
      return { css: b.offsetWidth, shown: b.getBoundingClientRect().width, inner: f.contentWindow.innerWidth, stage: document.getElementById('stage').clientWidth, scale: Number(b.dataset.scale) };
    });
    await page.locator('[data-size="1024"]').click();
    let b = await box();
    assert(b.css === 1024 && b.inner === 1024 && b.scale === 1, JSON.stringify(b));
    await page.locator('[data-size="390"]').click();
    b = await box();
    assert(b.inner === 390, JSON.stringify(b));
    await page.locator('[data-size="1440"]').click();
    b = await box();
    assert(b.inner === 1440 && b.scale < 1 && Math.abs(b.shown - b.stage) < 2 + b.stage * 0, JSON.stringify(b));
    const label = await page.locator('#scale').textContent();
    assert(/Scaled to \d+ %/.test(label), label);
    await shot('05-size-1440-scaled.png');
    await page.locator('[data-size="fit"]').click();
    b = await box();
    assert(b.css === b.stage && b.scale === 1, JSON.stringify(b));
    return `1440 shown at ${label}`;
  });

  // 9. Reference
  await check('a reference screenshot opens', async () => {
    await tab('journey');
    await page.locator('#cp-10 .ref').click();
    await page.locator('#ref-view').waitFor({ state: 'visible' });
    await until(async () => page.locator('#ref-img').evaluate((i) => i.complete && i.naturalWidth > 1000), 'image not loaded');
    await shot('06-reference-open.png');
    await page.locator('#ref-close').click();
    await page.locator('#ref-view').waitFor({ state: 'hidden' });
  });

  // 10. Report
  await check('"Save the report" writes the file and it holds the marks', async () => {
    await page.locator('#cp-01 .mark.pass').click();
    await page.locator('#cp-02 .mark.fail').click();
    await page.locator('#cp-02 textarea').fill('Selfcheck: error text not shown');
    await page.locator('#cp-02 textarea').blur();
    await page.locator('#cp-03 .mark.skip').click();
    await until(async () => JSON.parse(fs.readFileSync(path.join(RUN, 'session-current.json'), 'utf8')).marks['02']?.note === 'Selfcheck: error text not shown', 'note not saved');
    await tab('report');
    await page.locator('#tester').fill('Selfcheck');
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator('#save-report').click()]);
    const name = download.suggestedFilename();
    assert(/^SICAYA-RIG-TEST-REPORT-\d{4}-\d{2}-\d{2}-\d+\.md$/.test(name), 'name ' + name);
    const text = fs.readFileSync(path.join(RUN, name), 'utf8');
    for (const s of ['Tester: Selfcheck', 'Passed 1, failed 1, skipped 1, not marked 35', '**02 A wrong password shows an error**: Selfcheck: error text not shown', '| 01 | A | The sign-in page | Pass |', 'Fail the next API call with 500: on'])
      assert(text.includes(s), 'report lacks: ' + s);
    return name;
  });
  await shot('07-report-tab.png');

  // 11. The journey test
  if (skipTests) line(true, '"Run the journey test" (skipped by --skip-tests)');
  else await check('"Run the journey test" runs and shows its result', async () => {
    await tab('tests');
    await page.locator('#run-journey').click();
    await until(async () => (await page.locator('#test-result').textContent()).startsWith('Running'), 'did not start');
    await until(async () => /PASSED|FAILED/.test(await page.locator('#test-result').textContent()), 'no result within 5 minutes', 300_000);
    const res = await page.locator('#test-result').textContent();
    await shot('08-tests-tab.png');
    assert(res.includes('PASSED: 1 passed'), res);
    return res;
  });

  await browser.close();
  browser = null;
} catch (e) {
  line(false, 'the self-check itself', e.message);
} finally {
  await stopAll();
}

// 12. Nothing left listening
await sleep(2500);
const left = listening([RIG_PORT, APP_PORT, TEST_PORT]);
line(left.length === 0, `after the rig is stopped, nothing listens on ${RIG_PORT}, ${APP_PORT} or ${TEST_PORT}`, left.length ? 'still: ' + left.join(', ') : '');

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
