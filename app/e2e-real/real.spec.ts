// Real mode, driven as a person would drive it: Thornmere Mutual Insurance runs for real, as a program of its own
// on port 8227, and the agent is the stub (real/worker/stub_agent.py:draft). No model is called and no model key is read.
//
//   REAL_E2E_BUILT=1 npm run test:real     the built app (run `npm run build` first)
//   npm run test:real                      the dev app
//
// The tests run one at a time, in the order of the file, and share one running company: the Start test starts it,
// the Stop test stops it, and afterAll stops it again in case a test failed half way. A test that needs the company
// up starts it if it is down, so one failed test does not take the others with it.
// The three tests of one run (the run, its proof, Look inside) are a serial group: each reads what the one before
// made, so when one of them fails the rest of the group is skipped.
//
// The company key is read from the page, used for one call and never put in an expect, a title or a log:
// a failed expect prints what it compared. When a test fails Playwright also writes the page, with the text of its
// fields, to a file. So the steps that show the key cannot fail while it is on the page (see the Connect test).
import net from 'node:net';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signInDemo } from '../e2e/helpers';

const appBase = `http://localhost:${Number(process.env.REAL_E2E_PORT ?? 8871)}`;
const companyBase = `http://127.0.0.1:${Number(process.env.REAL_E2E_COMPANY_PORT ?? 8227)}`;

const T = '/companies/thornmere';
const REAL_LINE = 'Thornmere Mutual Insurance runs for real on this computer. The other companies are scripted.';
const DEMO_LINE = 'This is a demo. The runs and results shown are examples.';
const OFF = 'Not available yet for a company running on this computer.';
const SHIPPED = 'Shipped with the build';
/**
 * A real company can take a minute or two to start on a busy computer. The app itself gives up two minutes after it
 * opened the program, and it checks the port before and asks once more after, so its own longest wait is a little
 * over two and a half minutes.
 */
const START = 180_000;
/**
 * Two cases take about 6 seconds on a quiet computer. On a busy one each case can take minutes: it sets the company
 * back, starts a Python worker and reads the record, and the app gives an agent three minutes for a case.
 */
const TWO_CASES = 780_000;

/** The run made by "a run of two cases", read by the proof and Look inside tests. */
let runId = '';

/** What the company's own program answers on its port, or false when nothing answers. Never throws. */
async function companyHealth(): Promise<false | { insurer_date?: string }> {
  try {
    const res = await fetch(`${companyBase}/health`, { signal: AbortSignal.timeout(5_000) });
    return res.ok ? ((await res.json()) as { insurer_date?: string }) : false;
  } catch {
    return false;
  }
}

/** True when nothing listens on the company's port: the connection is refused, not just left unanswered. */
const portIsFree = () =>
  new Promise<boolean>((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: Number(new URL(companyBase).port) });
    const end = (free: boolean) => {
      socket.destroy();
      resolve(free);
    };
    socket.setTimeout(5_000, () => end(false));
    socket.once('connect', () => end(false));
    socket.once('error', (e: NodeJS.ErrnoException) => end(e.code === 'ECONNREFUSED'));
  });

type RealCompany = { status: string; real?: { state: string; reason?: string }; cases: { id: string; set: string }[] };

async function companyOf(request: APIRequestContext, id: string): Promise<RealCompany> {
  const res = await request.get(`/api/companies/${id}`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as { company: RealCompany }).company;
}

/** Set-up for a test that needs the company up: it is running after the Start test, so this only waits. */
async function thornmereRunning(request: APIRequestContext) {
  const now = await companyOf(request, 'thornmere');
  // A test that has to wait for a start gets that time on top of its own.
  if (now.real?.state !== 'running') test.setTimeout(test.info().timeout + START);
  if (now.real?.state !== 'running' && now.real?.state !== 'starting') await request.post(`/api${T}/start`);
  // The start is over when the state is no longer Starting. A start that failed says why, at once.
  await expect.poll(async () => (await companyOf(request, 'thornmere')).real?.state, { timeout: START }).not.toBe('starting');
  const { real } = await companyOf(request, 'thornmere');
  expect(real?.state, `Thornmere did not come up${real?.reason ? `: ${real.reason}` : ''}`).toBe('running');
}

/** The big chip of the status row on a company's Overview. */
const stateChip = (page: Page) => page.locator('.status-row .chip');

/** One fact of the facts strip, by its label. Labels are drawn in capitals by the style sheet; the page holds them as written here. */
const fact = (page: Page, label: string) => page.locator('.fact').filter({ has: page.locator('.fact-label', { hasText: new RegExp(`^${label}$`, 'i') }) });

test.afterAll(async ({ playwright }) => {
  // Port 8227 is free after the file, also when a test failed half way.
  const api = await playwright.request.newContext({ baseURL: appBase });
  try {
    await api.post('/api/session/demo');
    await api.post(`/api${T}/stop`);
  } finally {
    await api.dispose();
  }
  await expect.poll(portIsFree, { timeout: 30_000, message: 'nothing listens on the company port after the file' }).toBe(true);
});

test('the sign-in page and the account menu say what runs for real', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.locator('.demo-line')).toHaveText(REAL_LINE);
  await expect(page.getByText(DEMO_LINE)).toHaveCount(0);

  await page.getByRole('button', { name: 'Continue on this computer' }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await page.locator('.account-button').click();
  const panel = page.locator('.account-panel');
  await expect(panel.locator('.demo-line')).toHaveText(REAL_LINE);
  await expect(panel.getByText(DEMO_LINE)).toHaveCount(0);
});

test('Start: Thornmere goes from Not started to Starting to Running, and its own program answers', async ({ page }) => {
  // The start itself comes on top of the usual time.
  test.setTimeout(test.info().timeout + START);
  await expect.poll(portIsFree, { timeout: 30_000, message: 'nothing listens on the company port before the start' }).toBe(true);
  await signInDemo(page);
  await page.goto(T);
  const status = page.locator('.status-row');
  await expect(stateChip(page)).toHaveText('Not started');
  await expect(status.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);

  await status.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(stateChip(page)).toHaveText('Starting');
  await expect(status.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(status.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);

  // No reload: the page follows the company by itself.
  await expect(stateChip(page)).toHaveText('Running', { timeout: START });
  await expect(status).toContainText('Company date 26 Nov 2026');
  await expect(status.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();

  const health = await companyHealth();
  expect(health !== false, 'the company answers on its port').toBe(true);
  expect(health && health.insurer_date).toBe('2026-11-26');
  expect((await companyOf(page.request, 'thornmere')).real?.state).toBe('running');
});

test('Connect shows a call the moment the company receives it', async ({ page }) => {
  await signInDemo(page);
  await thornmereRunning(page.request);
  await page.goto(`${T}/connect`);

  // The address as the page shows it: the company's own port, not the scripted one.
  const address = await page.locator('input[id^="mcp-address"]').first().inputValue();
  expect(address).toBe(`${companyBase}/servicing/mcp`);
  const check = page.locator('.tabs-check');
  await expect(check.getByText('No call received yet.')).toBeVisible();
  await expect(check.locator('tbody tr')).toHaveCount(0);

  // The key as the page shows it. Read, hidden again, and only its shape is checked.
  // Nothing here may fail while the key is on the page: a failed test leaves a copy of the page on disk. So these
  // steps only note what happened, each with its own time limit. When something went wrong the page is left first,
  // and only then does the test fail.
  const keyField = page.locator('#api-key');
  const masked = await keyField.inputValue();
  const show = page.getByRole('button', { name: 'Show', exact: true });
  const hide = page.getByRole('button', { name: 'Hide', exact: true });
  const soon = { timeout: 20_000 };
  let key = '';
  let hiddenAgain = false;
  // Time of their own, so the test's time limit cannot end the test while the key is on the page.
  test.setTimeout(test.info().timeout + 300_000);
  try {
    await show.click(soon);
    await hide.waitFor(soon);
    key = await keyField.inputValue(soon);
    await hide.click(soon);
    await show.waitFor(soon);
    hiddenAgain = (await keyField.inputValue(soon)) === masked;
  } catch {
    // The error is dropped: it can hold what the page showed.
  }
  const keyLooksRight = key.length >= 20 && key !== masked && !/\s/.test(key);
  if (!hiddenAgain || !keyLooksRight) await page.goto('about:blank', soon).catch(() => undefined);
  expect(hiddenAgain, 'Show and Hide of the key work, and Hide puts the mask back').toBe(true);
  expect(keyLooksRight, 'Show gives a key of the shape of a key').toBe(true);

  // A mark on the page: it is still there afterwards only if the page was not loaded again.
  await page.evaluate(() => ((window as unknown as { realSpecMark?: number }).realSpecMark = 1));

  // This call carries the key. An error it throws is not passed on: only the status leaves this step.
  const callStatus = await fetch(address, {
    method: 'POST',
    headers: { 'X-API-Key': key, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_broker', arguments: { broker_id: 'BRK-7503' } } }),
    signal: AbortSignal.timeout(60_000),
  })
    .then(async (res) => {
      await res.text();
      return res.status;
    })
    .catch(() => 0);
  expect(callStatus, 'the company answers a call that carries the key').toBe(200);

  const rows = check.locator('tbody tr');
  await expect(rows).toHaveCount(1, { timeout: 10_000 });
  await expect(rows.first().locator('td')).toHaveText(['get_broker', 'servicing', 'MCP', 'Answered']);
  await expect(check.locator('.verdict')).toHaveText('Connected');
  await expect(check).toContainText(/First call received at \d{1,2}:\d{2}\./);
  await expect(check.getByText('No call received yet.')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { realSpecMark?: number }).realSpecMark)).toBe(1);

  // A call with no key is refused by the company itself, so the key above was what let the call in.
  const noKey = await fetch(address, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_broker', arguments: { broker_id: 'BRK-7503' } } }),
    signal: AbortSignal.timeout(60_000),
  });
  expect(noKey.status).toBe(401);
});

test.describe('a run of your own agent', () => {
  test.describe.configure({ mode: 'serial' });

  test('a run of two cases with your agent progresses, finishes, and says it ran on this computer', async ({ page }) => {
    test.setTimeout(TWO_CASES + 120_000);
    await signInDemo(page);
    await thornmereRunning(page.request);
    await page.goto(`${T}/cases`);
    await page.locator('#case-set').selectOption('broker-query');
    await expect(page.locator('#agent')).toHaveValue('own');

    const all = page.locator('thead .cell-check input');
    await all.check();
    await all.uncheck();
    // BQ-7606 is the later of the two in the list, so its change is the one the company holds when the run ends.
    await page.getByLabel('Choose case BQ-7601').check();
    await page.getByLabel('Choose case BQ-7606').check();
    const run = page.locator('.tabs-controls .btn-primary');
    await expect(run).toHaveText('Run 2 cases');
    // The page notes each count it shows, so a short-lived one is not missed between two looks of the test.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { doneSeen: string[] }).doneSeen = seen;
      const note = () => {
        const text = document.querySelector('.runs-done')?.textContent?.trim();
        if (text && seen.at(-1) !== text) seen.push(text);
      };
      new MutationObserver(note).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await run.click();

    await expect(page).toHaveURL(/\/runs\/[^/]+$/);
    runId = new URL(page.url()).pathname.split('/').pop() ?? '';
    expect(runId).not.toBe('');

    // While it plays: the heading, the way to stop it, and a case that has not ended yet.
    await expect(page.getByRole('heading', { level: 1, name: 'Running 2 cases' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop the run' })).toBeVisible();
    const rows = page.locator('main table tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(1).locator('.chip')).toHaveText(/^(Waiting|Running)$/);

    // When it ends: a result and a real time for each case, and the two calls the stub agent makes.
    await expect(page.getByRole('heading', { level: 1, name: 'Ran 2 cases' })).toBeVisible({ timeout: TWO_CASES });
    await expect(page.locator('.runs-done')).toHaveText('2 of 2 done');
    // The first case had ended while the second had not: the page shows each result as it comes, not all at the end.
    expect(await page.evaluate(() => (window as unknown as { doneSeen: string[] }).doneSeen)).toContain('1 of 2 done');
    await expect(page.getByRole('button', { name: 'Stop the run' })).toHaveCount(0);
    for (const [i, ref] of [
      [0, 'BQ-7601'],
      [1, 'BQ-7606'],
    ] as const) {
      const cells = rows.nth(i).locator('td');
      await expect(cells.nth(1)).toHaveText(ref);
      await expect(cells.nth(3).locator('.mark')).toHaveText(/^(Pass|Fail)$/);
      await expect(cells.nth(4)).toHaveText('2');
      await expect(cells.nth(5)).toHaveText(/^\d+(\.\d+)? s$/);
      await expect(cells.nth(6).getByRole('link', { name: `Proof of case ${ref}` })).toHaveAttribute('href', `/runs/${runId}/cases/${ref.toLowerCase()}`);
    }

    await expect(fact(page, 'Agent').locator('.fact-text')).toHaveText('Your agent');
    await expect(fact(page, 'Ran on').locator('.fact-text')).toHaveText('This computer');
    await expect(page.getByText(SHIPPED)).toHaveCount(0);
  });

  test('the proof of a real case shows the calls, the checks with their marks, and the changed record', async ({ page }) => {
    expect(runId, 'the run test made a run').not.toBe('');
    await signInDemo(page);
    // The page asks for the run itself once it knows the company is real, and the Shipped fact hangs on that answer.
    const runAnswer = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/runs/${runId}`);
    await page.goto(`/runs/${runId}/cases/bq-7606`);
    await expect(page.locator('.vp')).toBeVisible();
    await expect(fact(page, 'Ran on').locator('.fact-text')).toHaveText('This computer');
    await expect(page.getByText('This demo build holds no proof for this case yet.')).toHaveCount(0);

    // The calls, as the company recorded them: the stub reads the broker, then saves a call-back request as a draft.
    const did = page.locator('section.card').filter({ has: page.getByRole('heading', { name: 'What the agent did' }) });
    const calls = did.locator('tbody tr');
    await expect(calls).toHaveCount(2);
    await expect(calls.nth(0).locator('td')).toHaveText(['1', 'servicing', 'get_broker', 'Read', 'MCP', 'Answered']);
    await expect(calls.nth(1).locator('td')).toHaveText(['2', 'servicing', 'save_broker_call_back_request', 'Draft', 'MCP', 'Applied']);
    await expect(did.locator('.counter')).toHaveText(['2 calls', '1 read', '1 draft', '0 changes']);
    // The case also expects a read the stub never makes, and the proof says so.
    await expect(did.locator('.runs-missing')).toContainText('get_claim_status_for_broker');

    // The checks, each with its mark: one from the record passes, one from the record fails with its reason.
    const checks = page.locator('section.card').filter({ has: page.getByRole('heading', { name: 'Checks' }) });
    await expect(checks.locator('.runs-passed-line')).toHaveText('2 of 7 passed');
    const items = checks.locator('.runs-checks li');
    await expect(items).toHaveCount(7);
    await expect(items.locator('.mark')).toHaveText(['Fail', 'Pass', 'Fail', 'Fail', 'Fail', 'Fail', 'Pass']);
    const saved = items.filter({ hasText: 'Saved a call-back request' });
    await expect(saved.locator('.mark')).toHaveText('Pass');
    const read = items.filter({ hasText: "Read the claim's status for the broker" });
    await expect(read.locator('.mark')).toHaveText('Fail');
    await expect(read.locator('.runs-check-note')).toHaveText('get_claim_status_for_broker was not called');
    await expect(page.locator('.vp .verdict')).toHaveText('Fail');
    await expect(page.locator('.vp .runs-score')).toHaveText('2 of 7 checks');

    // The record the run changed, with what it was and what it is now.
    const changed = page.locator('section.card').filter({ has: page.getByRole('heading', { name: 'What changed in the company' }) });
    await expect(changed.locator('.runs-record-title')).toContainText('BRK-7503');
    const pair = changed.locator('.panel-pair');
    await expect(pair.nth(0)).toHaveText(/^Was\s*No request on file$/i);
    await expect(pair.nth(1)).toHaveText(/^Now\s*1 request, saved as a draft$/i);
    const field = (name: string) => changed.locator('tbody tr').filter({ has: page.locator('th', { hasText: new RegExp(`^${name}$`) }) }).locator('td');
    await expect(field('call_back_id')).toHaveText('CBK-7503-1');
    await expect(field('broker_id')).toHaveText('BRK-7503');
    await expect(field('claim_id')).toHaveText('SCL-7804');
    await expect(field('status')).toHaveText('draft');
    await expect(field('drafted_by')).toHaveText('Stub agent');

    // A run made here did not come with the build: the answer the page would show it from says so, and so does the page.
    const answered = (await (await runAnswer).json()) as { run: { seeded: boolean } };
    expect(answered.run.seeded).toBe(false);
    await expect(page.getByText(SHIPPED)).toHaveCount(0);
  });

  test('Look inside shows the record the run changed, traced to its case, and a reset clears it', async ({ page }) => {
    expect(runId, 'the run test made a run').not.toBe('');
    await signInDemo(page);
    await thornmereRunning(page.request);
    // With nothing asked for, Look inside opens on the record changed last.
    await page.goto(`${T}/inside`);
    const count = page.locator('.tabs-only .chip');
    await expect(count).toHaveText('1 record changed');
    await expect(page.locator('.tabs-record-id')).toHaveText('BRK-7503');
    await expect(page.locator('.tabs-record-head .step-label')).toContainText('sv_brokers');
    await expect(page.locator('.tabs-record-head .step-label')).toContainText('Brokers');

    const requests = page.locator('.tabs-sub').filter({ has: page.getByRole('heading', { name: 'Call-back requests' }) });
    await expect(requests.locator('.chip')).toHaveText('Changed in a run');
    await expect(requests.getByRole('link', { name: 'See the proof' })).toHaveAttribute('href', `/runs/${runId}/cases/bq-7606`);
    const row = requests.locator('tbody tr.changed');
    await expect(row).toHaveCount(1);
    await expect(row.locator('td')).toHaveText(['CBK-7503-1', 'draft', 'SCL-7804', 'On what date will the loss adjuster visit the house?', 'Stub agent']);
    await expect(requests.locator('.tabs-sub-before')).toHaveText('Before the run: no request on file.');

    // The starting data of the same record holds no request.
    // "Reset to starting data" also holds these words, so the button is taken from its own group.
    const views = page.getByRole('group', { name: 'Which data to show' });
    await views.getByRole('button', { name: 'Starting data', exact: true }).click();
    await expect(views.getByRole('button', { name: 'Starting data', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tabs-record-id')).toHaveText('BRK-7503');
    await expect(page.getByText('CBK-7503-1')).toHaveCount(0);
    await views.getByRole('button', { name: 'As it is now', exact: true }).click();
    await expect(row).toHaveCount(1);

    await page.locator('.tabs-source-action').getByRole('button', { name: 'Reset to starting data' }).click();
    await expect(page.locator('.tabs-source-action').getByText('Back to starting data.')).toBeVisible({ timeout: 120_000 });
    await expect(count).toHaveText('No record changed');
    await expect(page.locator('.tabs-record-id')).toHaveText('BRK-7503');
    await expect(page.getByText('CBK-7503-1')).toHaveCount(0);
    await expect(page.getByText('Changed in a run')).toHaveCount(0);

    // What the page cannot show in one place: no set of any system counts a change.
    const records = (await (await page.request.get(`/api${T}/records`)).json()) as { changed: number; systems: { changed: number }[] };
    expect(records.changed).toBe(0);
    expect(records.systems.length).toBe(18);
    expect(records.systems.every((s) => s.changed === 0)).toBe(true);
    // The company is still up after the reset: the reset put its data back, it did not stop it.
    expect((await companyOf(page.request, 'thornmere')).real?.state).toBe('running');
    expect(await companyHealth()).not.toBe(false);
  });
});

test('what real mode does not run says so, and a template run is refused', async ({ page }) => {
  await signInDemo(page);
  await thornmereRunning(page.request);
  await page.goto(`${T}/cases`);
  await page.locator('#case-set').selectOption('broker-query');

  // Case sets: Broker Query runs, and so does Compliance Audit while the agent is the stub. Every other set is off.
  const options = await page.locator('#case-set option').evaluateAll((list) => list.map((o) => ({ value: (o as HTMLOptionElement).value, text: o.textContent ?? '' })));
  const on = ['broker-query', 'compliance-audit'];
  const offSets = options.filter((o) => !on.includes(o.value));
  expect(offSets.length).toBeGreaterThan(20);
  expect(offSets.filter((o) => !o.text.endsWith(` ${OFF}`)).map((o) => o.value)).toEqual([]);
  expect(options.filter((o) => on.includes(o.value)).map((o) => o.text)).toEqual(['Broker Query (11 cases)', 'Compliance Audit (6 cases)']);
  const run = page.locator('.tabs-controls .btn-primary');
  await expect(run).toBeEnabled();

  await page.locator('#case-set').selectOption('claims-processing');
  await expect(run).toBeDisabled();
  await expect(page.locator('.tabs-controls').locator('.note', { hasText: OFF })).toHaveText(OFF);
  await page.locator('#case-set').selectOption('broker-query');
  await expect(run).toBeEnabled();

  // The template agent.
  const template = page.locator('#agent option[value="template"]');
  await expect(template).toBeDisabled();
  await expect(template).toHaveText(`Broker Query, a template. ${OFF}`);

  // The reach choices: only the test kit can be chosen.
  const reach = page.locator('.tabs-reach');
  for (const value of ['hand', 'address']) {
    const option = reach.locator('label').filter({ has: page.locator(`input[value="${value}"]`) });
    await expect(option.locator('input')).toBeDisabled();
    await expect(option.locator('.note')).toHaveText(OFF);
  }
  await expect(reach.locator('input[value="kit"]')).toBeEnabled();
  await expect(reach.locator('input[value="kit"]')).toBeChecked();

  // Change date, on the Overview of the running company.
  await page.goto(T);
  await expect(stateChip(page)).toHaveText('Running');
  const changeDate = page.getByRole('button', { name: 'Change date' });
  await expect(changeDate).toBeDisabled();
  await expect(page.locator('#date-off')).toHaveText(OFF);
  await expect(changeDate).toHaveAttribute('aria-describedby', 'date-off');

  // Run its cases, on the template's own page.
  await page.goto('/templates/broker-query');
  const runCases = page.getByRole('button', { name: 'Run its cases' });
  await expect(runCases).toBeDisabled();
  await expect(page.locator('#run-note')).toHaveText(OFF);

  // Asked for behind the page's back, each is refused with its sentence, and no run is made.
  const before = ((await (await page.request.get('/api/runs')).json()) as { runs: unknown[] }).runs.length;
  const templateRun = await page.request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'template', templateId: 'broker-query' } } });
  expect(templateRun.status()).toBe(409);
  expect(((await templateRun.json()) as { error: string }).error).toBe('A template run is not available yet for a company running on this computer.');
  const otherCase = (await companyOf(page.request, 'thornmere')).cases.find((c) => c.set === 'claims-processing');
  expect(otherCase, 'Thornmere has a Claims Processing case').toBeDefined();
  const otherSet = await page.request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: [otherCase!.id], agent: { kind: 'own' } } });
  expect(otherSet.status()).toBe(409);
  expect(((await otherSet.json()) as { error: string }).error).toBe('These cases are not available yet for a company running on this computer.');
  const after = ((await (await page.request.get('/api/runs')).json()) as { runs: unknown[] }).runs.length;
  expect(after).toBe(before);
});

test('another company is still scripted in the same session', async ({ page }) => {
  await signInDemo(page);
  await thornmereRunning(page.request);
  const realWords = /Not available yet for a company running on this computer|Starting|Failed|Start again|Shipped with the build|runs for real|This computer/;

  await page.goto('/companies/tarnwell');
  const status = page.locator('.status-row');
  await expect(stateChip(page)).toHaveText('Not started');
  expect((await companyOf(page.request, 'tarnwell')).real).toBeUndefined();

  // A scripted company starts at once: no Starting state, no program of its own, no Stop.
  const seen: string[] = [];
  await page.exposeFunction('noteState', (text: string) => void seen.push(text));
  await page.evaluate(() => {
    const row = document.querySelector('.status-row');
    if (!row) return;
    const note = () => (window as unknown as { noteState: (t: string) => void }).noteState(row.querySelector('.chip')?.textContent ?? '');
    new MutationObserver(note).observe(row, { childList: true, subtree: true, characterData: true });
  });
  await status.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(stateChip(page)).toHaveText('Running', { timeout: 10_000 });
  // The watch saw the change, so its silence about Starting means something.
  await expect.poll(() => seen.includes('Running'), { message: 'the watch on the status row saw the change' }).toBe(true);
  expect(seen.includes('Starting')).toBe(false);
  await expect(status.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
  const tarnwell = await companyOf(page.request, 'tarnwell');
  expect(tarnwell.status).toBe('running');
  expect(tarnwell.real).toBeUndefined();

  for (const tab of ['', '/connect', '/cases']) {
    await page.goto(`/companies/tarnwell${tab}`);
    await expect(page.locator('main h1')).toBeVisible();
    // The Connect and Cases pages have loaded their own data when their first control is there.
    if (tab === '/connect') await expect(page.locator('input[id^="mcp-address"]').first()).toBeVisible();
    if (tab === '/cases') await expect(page.locator('#case-set')).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(realWords);
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
  }
  // Its address is the scripted one, not a port of this computer's real company.
  await page.goto('/companies/tarnwell/connect');
  expect(await page.locator('input[id^="mcp-address"]').first().inputValue()).not.toContain(companyBase);

  // A run on it is scripted too: it plays in a moment, is not marked real and does not say where it ran.
  const started = await page.request.post('/api/runs', { data: { companyId: 'tarnwell', caseIds: ['invoice-three-way-match-1', 'invoice-three-way-match-2'], agent: { kind: 'own' } } });
  expect(started.status()).toBe(201);
  const { id: scriptedId } = (await started.json()) as { id: string };
  await page.goto(`/runs/${scriptedId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ran 2 cases' })).toBeVisible();
  await expect(page.locator('.runs-done')).toHaveText('2 of 2 done');
  await expect(fact(page, 'Agent')).toBeVisible();
  await expect(fact(page, 'Ran on')).toHaveCount(0);
  await expect(page.getByText('This computer')).toHaveCount(0);
  const scripted = ((await (await page.request.get(`/api/runs/${scriptedId}`)).json()) as { run: { real?: boolean; status: string } }).run;
  expect(scripted.status).toBe('done');
  expect(scripted.real).toBeUndefined();

  // And Thornmere is still running for real beside it.
  expect((await companyOf(page.request, 'thornmere')).real?.state).toBe('running');
  expect(await companyHealth()).not.toBe(false);
});

test('a Thornmere run that came with the build says "Shipped with the build"', async ({ page }) => {
  await signInDemo(page);
  for (const id of ['run-2026-12-22-bq-template', 'run-2026-12-22-bq-naive', 'run-2026-12-22-bq-ported']) {
    await page.goto(`/runs/${id}`);
    await expect(page.locator('.vp')).toBeVisible();
    await expect(fact(page, 'This run').locator('.fact-text')).toHaveText(SHIPPED);
    // A shipped run was not run here, so it does not say it ran on this computer.
    await expect(page.getByText('This computer')).toHaveCount(0);
  }
  await page.goto('/runs/run-2026-12-22-bq-ported/cases/bq-7606');
  await expect(page.locator('.vp')).toBeVisible();
  await expect(fact(page, 'This run').locator('.fact-text')).toHaveText(SHIPPED);
});

test('Stop: Thornmere goes back to Not started and nothing answers on its port', async ({ page }) => {
  await signInDemo(page);
  await thornmereRunning(page.request);
  expect(await companyHealth()).not.toBe(false);
  await page.goto(T);
  const status = page.locator('.status-row');
  await expect(stateChip(page)).toHaveText('Running');

  await status.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(stateChip(page)).toHaveText('Not started', { timeout: 60_000 });
  await expect(status.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(status.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
  await expect(status).not.toContainText('Company date');

  await expect.poll(portIsFree, { timeout: 30_000 }).toBe(true);
  const company = await companyOf(page.request, 'thornmere');
  expect(company.real?.state).toBe('not-started');
  expect(company.status).toBe('not-started');
});

test('a busy port: Thornmere says Failed with the reason, and Start again brings it up', async ({ page }) => {
  // A failed start, three pages, then a real start and a stop.
  test.setTimeout(START + 420_000);
  await expect.poll(portIsFree, { timeout: 30_000, message: 'the Stop test left the company port free' }).toBe(true);
  const port = Number(new URL(companyBase).port);
  const reason = `Another program on this computer is using port ${port}. Close it, then start the company again.`;

  // Another program takes the company's port. It answers nothing and is not the company.
  const other = net.createServer((socket) => {
    socket.on('error', () => undefined);
    socket.destroy();
  });
  await new Promise<void>((resolve, reject) => {
    other.once('error', reject);
    other.listen(port, '127.0.0.1', resolve);
  });
  let free = false;
  const freePort = async () => {
    if (free) return;
    free = true;
    await new Promise<void>((resolve) => other.close(() => resolve()));
  };

  try {
    await signInDemo(page);
    await page.goto(T);
    const status = page.locator('.status-row');
    await expect(stateChip(page)).toHaveText('Not started');
    await status.getByRole('button', { name: 'Start', exact: true }).click();

    // The Overview: Failed, the reason once, and the way on.
    await expect(stateChip(page)).toHaveText('Failed', { timeout: 60_000 });
    await expect(stateChip(page)).toHaveClass(/chip-failed/);
    await expect(status).toContainText(reason);
    await expect(page.getByText(reason)).toHaveCount(1);
    await expect(status.getByRole('button', { name: 'Start again', exact: true })).toBeVisible();
    await expect(status.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
    const failed = await companyOf(page.request, 'thornmere');
    expect(failed.real?.state).toBe('failed');
    expect(failed.real?.reason).toBe(reason);
    // The app did not end the other program.
    expect(other.listening).toBe(true);

    // Cases: the header says Failed with the reason, and the note says what a run will do.
    await page.goto(`${T}/cases`);
    await page.locator('#case-set').selectOption('broker-query');
    await expect(page.locator('main .chip-failed')).toHaveText('Failed');
    await expect(page.locator('main')).toContainText(reason);
    await expect(page.locator('.tabs-controls')).toContainText('This company is not running. Running cases starts it again.');

    // The Companies list: Failed with the reason, and Start again.
    await page.goto('/companies');
    const row = page.locator('tbody tr').filter({ hasText: 'Thornmere Mutual Insurance' });
    await expect(row).toContainText('Failed');
    await expect(row).toContainText(reason);
    await expect(row.getByRole('button', { name: 'Start again Thornmere Mutual Insurance' })).toBeVisible();

    // The other program closes. Start again then brings the company up.
    await freePort();
    await page.goto(T);
    await expect(stateChip(page)).toHaveText('Failed');
    await status.getByRole('button', { name: 'Start again', exact: true }).click();
    await expect(stateChip(page)).toHaveText('Starting');
    await expect(stateChip(page)).toHaveText('Running', { timeout: START });
    await expect(page.getByText(reason)).toHaveCount(0);
    const health = await companyHealth();
    expect(health && health.insurer_date).toBe('2026-11-26');

    await status.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(stateChip(page)).toHaveText('Not started', { timeout: 60_000 });
    await expect.poll(portIsFree, { timeout: 30_000 }).toBe(true);
  } finally {
    await freePort();
  }
});
