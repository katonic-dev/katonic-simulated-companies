// A hand check of real mode by its API: start Thornmere, read Connect, run one case, read its proof,
// look at the changed record, reset, stop. It needs the app in real mode already running:
//
//   npm run dev:real                 in one shell (add SICAYA_OWN_AGENT=<...>/real/worker/stub_agent.py:draft for no model)
//   node tools/real-smoke.mjs        in another; --base http://localhost:8872 for another port, --case bq-7601 for another case
//
// It prints one line per step and ends with 1 when a step fails. A case that ends with no result is a failed step.
// It never prints the company key.
// It sets Thornmere back to its starting data and stops it at the end, also when you had it running.
// Ctrl+C stops the company too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg('base', 'http://localhost:8870');
const caseId = arg('case', 'bq-7606');
const user = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'users.json'), 'utf8')).find((u) => u.demo);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
let failed = 0;
let interrupted = false;
// After Ctrl+C only the handler goes on: every other request waits for ever, and the handler ends the process.
const hold = () => new Promise(() => {});
async function api(method, url, body, fromHandler = false) {
  if (interrupted && !fromHandler) await hold();
  const res = await fetch(`${base}/api${url}`, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  if (interrupted && !fromHandler) await hold();
  return { status: res.status, json };
}
function step(name, ok, note = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
}

// Ctrl+C half way: the company is not left running. Before the sign in nothing was started, so there is nothing to stop.
process.once('SIGINT', async () => {
  interrupted = true;
  if (!cookie) process.exit(1);
  const stopped = await api('POST', '/companies/thornmere/stop', undefined, true).catch(() => undefined);
  console.log(stopped?.status === 200 ? 'Interrupted. The company is stopped.' : 'Interrupted. The company could not be stopped.');
  process.exit(1);
});

try {
  const mode = await api('GET', '/session/mode');
  step('real mode is on for thornmere', mode.json?.companies?.includes('thornmere'), JSON.stringify(mode.json?.companies));
  if (!mode.json?.companies?.includes('thornmere')) throw new Error('Start the app with npm run dev:real first.');
  const signIn = await api('POST', '/session', { email: user.email, password: user.password });
  step('sign in', signIn.status < 300, String(signIn.status));

  await api('POST', '/companies/thornmere/start');
  let company;
  for (let i = 0; i < 600; i++) {
    company = (await api('GET', '/companies/thornmere')).json?.company;
    if (company?.real?.state === 'running' || company?.real?.state === 'failed') break;
    await wait(500);
  }
  step('the company starts', company?.real?.state === 'running', company?.real?.reason ?? company?.real?.state);
  if (company?.real?.state !== 'running') throw new Error('The company did not start.');

  const connection = (await api('GET', '/companies/thornmere/connection')).json;
  const address = JSON.stringify(connection).match(/http:\/\/127\.0\.0\.1:\d+\/[a-z_]+\/mcp/)?.[0];
  step('Connect gives a live address and a key', !!address && typeof connection?.key === 'string' && connection.key.length > 10, address ?? '');
  if (address) {
    const health = await fetch(new URL('/health', address)).then((r) => r.json()).catch(() => undefined);
    step('the company answers /health', !!health, health ? `company date ${health.insurer_date}` : 'no answer');
  }

  const started = await api('POST', '/runs', { companyId: 'thornmere', caseIds: [caseId], agent: { kind: 'own' } });
  step('a run starts', started.status === 201, started.json?.id ?? started.json?.error);
  if (started.status === 201) {
    let run;
    for (let i = 0; i < 1200; i++) {
      run = (await api('GET', `/runs/${started.json.id}`)).json?.run;
      if (run?.status !== 'running') break;
      await wait(500);
    }
    const c = run?.cases?.[0];
    step('the case gets a result', ['pass', 'fail'].includes(c?.status), `${c?.status === 'none' ? 'no result' : c?.status}${c?.outcome?.tookSeconds ? `, ${c.outcome.tookSeconds} s` : ''}`);
    const proof = (await api('GET', `/runs/${started.json.id}/cases/${caseId}`)).json?.proof;
    if (proof?.none) step('the proof says why there is no result', !!proof.noneText, proof.noneText);
    else step('the proof holds calls and checks', proof?.did?.calls?.length > 0 && proof?.checks?.groups?.length > 0, `${proof?.did?.calls?.length} calls, ${proof?.checks?.passedLine ?? 'all checks passed'}`);
    const records = (await api('GET', '/companies/thornmere/records')).json;
    console.log(`     Look inside: ${records?.changed} changed`);
  }

  const reset = await api('POST', '/companies/thornmere/reset');
  const after = (await api('GET', '/companies/thornmere/records')).json;
  step('reset brings the changed count to zero', reset.status === 200 && after?.changed === 0, String(after?.changed));
  const stopped = await api('POST', '/companies/thornmere/stop');
  step('the company stops', stopped.status === 200 && stopped.json?.company?.status !== 'running', stopped.json?.company?.status);
} catch (e) {
  failed++;
  console.log(`FAIL ${e instanceof Error ? e.message : e}`);
  // A step threw half way: the company is not left running. Before the sign in nothing was started.
  if (cookie) {
    const stopped = await api('POST', '/companies/thornmere/stop').catch(() => undefined);
    if (stopped?.status !== 200) console.log('FAIL the company could not be stopped');
  }
}
console.log(failed ? `${failed} step(s) failed.` : 'All steps passed.');
process.exit(failed ? 1 : 0);
