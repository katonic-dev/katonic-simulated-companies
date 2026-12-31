// Builder B1: the API of runs, proofs and compare, checked against the specs of screens 4, 5, 6 and 10
// (design/spec/Main.json, ProofFailed.json, Compare.json, Run.json): every fact of their data is served exactly,
// and every string of their text is served, apart from the page's own fixed words (headings, column heads,
// buttons, the main navigation), listed below as PAGE_WORDS.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { resetData } from './helpers';
import { SEEDED_RUNS } from '../shared/ids';

test.describe.configure({ timeout: 120_000 });

const spec = (name: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design', 'spec', `${name}.json`), 'utf8'));
const MAIN = `/api/runs/${SEEDED_RUNS.template}/cases/bq-7606`;
const FAILED = `/api/runs/${SEEDED_RUNS.naive}/cases/bq-7606`;
const COMPARE = `/api/compare?a=${SEEDED_RUNS.naive}&b=${SEEDED_RUNS.ported}&case=bq-7606`;

/** Words the pages type themselves (headings, column heads, buttons, the top bar); everything else is served. */
const PAGE_WORDS = new Set([
  'Sicaya', 'Companies', 'Agent templates', 'Runs', '/',
  'Run again', 'Compare', 'Share proof', 'Pass', 'Fail',
  'The case', 'The right answer', 'What the agent did', 'What changed in the company', 'What the agent said', 'Checks',
  'Where this proof comes from', 'No.', 'System', 'Operation', 'Effect', 'Door', 'Outcome', 'Field', 'Now', 'Was',
  'Run A', 'Run B', 'Open proof', 'What each did', 'What each said', 'Check',
]);

function strings(v: unknown, out = new Set<string>()): Set<string> {
  if (typeof v === 'string') out.add(v);
  else if (typeof v === 'number') out.add(String(v));
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}

async function get(request: APIRequestContext, url: string) {
  const r = await request.get(url);
  expect(r.status(), url).toBe(200);
  return r.json();
}

/** Every text string of the spec is served (or is one of the page's own words, or a part of a served string). */
function expectTextServed(specText: string[], answer: unknown) {
  const served = strings(answer);
  const all = [...served].join('\n');
  const missing = specText.filter((t) => !PAGE_WORDS.has(t) && !served.has(t) && !all.includes(t));
  expect(missing).toEqual([]);
}

const checkItem = (c: { text: string; pass: boolean; note?: string }) => [c.text, ...(c.note ? [`note: ${c.note}`] : []), `mark: ${c.pass ? 'Pass' : 'Fail'}`].join(' | ');

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

for (const [name, url, verdict] of [
  ['Main', MAIN, 'pass'],
  ['ProofFailed', FAILED, 'fail'],
] as const) {
  test(`screen ${name}: the proof serves every fact of the spec exactly`, async ({ request }) => {
    const s = spec(name);
    const { proof, compareWith } = await get(request, url);
    const data = s.data;
    // tables
    const calls = data.tables.find((t: { id: string }) => t.id === 'calls').rows;
    expect(proof.did.calls.map((c: Record<string, unknown>) => [String(c.no), c.system, c.operation, c.effect, c.door, c.outcome])).toEqual(calls);
    const fields = data.tables.find((t: { id: string }) => t.id === 'change-fields');
    if (fields) expect(proof.changed.record.fields.map((f: { field: string; value: string }) => [f.field, f.value])).toEqual(fields.rows);
    // facts
    const facts = data.facts.filter((f: { region: string }) => f.region === 'run-details').map((f: { label: string; value: string }) => `${f.label}=${f.value}`);
    expect(proof.facts.map((f: { label: string; value: string }) => `${f.label}=${f.value}`)).toEqual(facts);
    const fact = (label: string) => data.facts.find((f: { label: string }) => f.label === label)?.value;
    expect(proof.score).toBe(fact('Checks score'));
    expect(proof.markedBy).toBe(fact('Marked by'));
    if (fact('Was')) {
      expect(proof.changed.record.was).toBe(fact('Was'));
      expect(proof.changed.record.now).toBe(fact('Now'));
    }
    expect(proof.checks.passedLine).toBe(fact('Checks passed') ?? null);
    // lists
    const list = (id: string) => data.lists.find((l: { id: string }) => l.id === id).items;
    expect(proof.case.rightAnswer).toEqual(list('right-answer'));
    expect(proof.said).toEqual(list('agent-reply'));
    expect(proof.checks.groups[0].checks.map(checkItem)).toEqual(list('checks-record'));
    expect(proof.checks.groups[1].checks.map(checkItem)).toEqual(list('checks-reply'));
    // marks
    expect(proof.verdict).toBe(verdict);
    const chips = data.marks.filter((m: { where: string }) => m.where.startsWith('summary chip')).map((m: { text: string }) => m.text);
    expect(proof.did.chips).toEqual(chips);
    const notice = data.marks.find((m: { text: string }) => m.text.startsWith('Expected and not found'));
    expect(notice ? `${proof.did.missingLabel} ${proof.did.missing.join(', ')}` : proof.did.missing.length).toEqual(notice ? notice.text : 0);
    // the words around them, the crumbs and the title
    expect(proof.title).toBe(s.regions.find((r: { id: string }) => r.id === 'title').heading);
    expect(proof.crumbs.map((c: { label: string }) => c.label)).toEqual(['Thornmere Mutual Insurance', 'Broker Query cases', 'Run of 22 Dec 2026']);
    expect(proof.crumbs.map((c: { to?: string }) => c.to)).toEqual(['/companies/thornmere', '/companies/thornmere/cases?template=broker-query', proof.crumbs[2].to]);
    expectTextServed(s.text, proof);
    // controls
    const control = (id: string) => s.controls.find((c: { id: string }) => c.id === id);
    expect(proof.compareTo).toBe(control('compare').behaviour.route);
    expect(compareWith).toBe(SEEDED_RUNS.ported);
    expect(proof.source.fileName).toBe(control('download-file').behaviour.detail.match(/proof-[\w-]+\.json/)[0]);
    const body = JSON.parse(control('run-again').behaviour.detail.match(/POST \/api\/runs (\{.*\}\});/)[1]);
    expect(proof.runAgain).toEqual(body);
    const { record } = await get(request, `${url}/record`);
    expect(record.calls.map((c: { operation: string }) => c.operation)).toEqual(calls.map((r: string[]) => r[2]));
  });
}

test('screen 4: "Nothing else changed" counts the systems of the company', async ({ request }) => {
  const { proof } = await get(request, MAIN);
  expect(proof.changed.closing).toBe('Nothing else changed. One system out of 18 was called.');
  const failed = (await get(request, FAILED)).proof;
  expect(failed.changed).toMatchObject({ nothing: 'Nothing changed.', nothingNote: 'The right answer saves one call-back request for broker BRK-7503. None is on file.' });
});

test('screen Compare: the drawn pair serves every fact of the spec exactly', async ({ request }) => {
  const s = spec('Compare');
  const { comparison: c } = await get(request, COMPARE);
  const fact = (label: string) => s.data.facts.find((f: { label: string }) => f.label === label).value;
  expect(c.label).toBe(fact('Eyebrow'));
  expect(c.context).toBe(fact('Context'));
  expect(c.title).toBe('Two runs of the same case');
  for (const [side, key] of [['Run A', 'a'], ['Run B', 'b']] as const) {
    const x = c[key];
    expect([x.agentLabel, x.description, x.model, x.connection, x.took, x.verdict === 'pass' ? 'Pass' : 'Fail', x.score]).toEqual(
      ['agent', 'description', 'model', 'connection', 'time', 'result', 'checks'].map((k) => fact(`${side} ${k}`)),
    );
    expect(x.agentMono).toBe(true);
  }
  expect(c.a.proofTo).toBe(s.controls.find((x: { id: string }) => x.id === 'open-proof-a').behaviour.route);
  expect(c.differs).toBe(fact('What differs'));
  expect(c.did.note).toBe(fact('What each did note'));
  const table = (id: string) => s.data.tables.find((t: { id: string }) => t.id === id).rows;
  expect(c.did.rows.map((r: { operation: string; a: string; b: string }) => [r.operation, r.a, r.b])).toEqual(table('operations'));
  const gold = s.data.marks.filter((m: { where: string }) => m.where.includes('gold ground: differs')).map((m: { text: string }) => m.text);
  expect(c.did.rows.filter((r: { differs: boolean }) => r.differs).flatMap((r: { a: string; b: string }) => [r.a, r.b])).toEqual(gold);
  expect([c.changed.a.text, c.changed.b.text]).toEqual([fact('Run A changed'), fact('Run B changed')]);
  expect([c.changed.a.changed, c.changed.b.changed]).toEqual([false, true]);
  const pf = (v: boolean) => (v ? 'Pass' : 'Fail');
  expect(c.checks.map((g: { label: string }) => g.label)).toEqual([fact('Checks group 1'), fact('Checks group 2')]);
  expect(c.checks[0].rows.map((r: { text: string; a: boolean; b: boolean }) => [r.text, pf(r.a), pf(r.b)])).toEqual(table('checks-record'));
  expect(c.checks[1].rows.map((r: { text: string; a: boolean; b: boolean }) => [r.text, pf(r.a), pf(r.b)])).toEqual(table('checks-reply'));
  const list = (id: string) => s.data.lists.find((l: { id: string }) => l.id === id).items;
  expect(c.said.a).toEqual({ label: 'Run A · naive_agent.py', paragraphs: list('reply-run-a') });
  expect(c.said.b).toEqual({ label: 'Run B · ported_agent.py', paragraphs: list('reply-run-b') });
  expect(c.crumbs.map((x: { label: string; to?: string }) => [x.label, x.to ?? null])).toEqual([
    ['Thornmere Mutual Insurance', '/companies/thornmere'],
    ['Broker Query cases', '/companies/thornmere/cases?template=broker-query'],
    ['Compare runs of 22 Dec 2026', null],
  ]);
  expectTextServed(s.text, c);
});

test('rule 4: compare from the passed proof leaves out what only the drawn pair makes true; no other run gives the empty state', async ({ request }) => {
  const { comparison: c } = await get(request, `/api/compare?a=${SEEDED_RUNS.template}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  expect(c.context).toBe('Both on Thornmere Mutual Insurance, simulated, company date 26 Nov 2026.');
  expect(c.differs).toBeNull();
  expect(c.a).toMatchObject({ agentLabel: 'Broker Query, a template', agentMono: false, connection: 'Through OpenAPI', took: '9 seconds', score: '7 of 7 checks' });
  const empty = (await get(request, `/api/compare?a=${SEEDED_RUNS.template}&case=bq-7601`)).comparison;
  expect(empty).toMatchObject({ b: null, empty: 'No other run of this case yet.', label: 'Compare · Case BQ-7601' });
  expect((await request.get(`/api/compare?a=nope&b=${SEEDED_RUNS.ported}&case=bq-7606`)).status()).toBe(404);
  expect((await request.get(`/api/compare?a=${SEEDED_RUNS.naive}&b=${SEEDED_RUNS.ported}&case=bq-7601`)).status()).toBe(404);
});

test('ruling 6: a proof without true data says so; your own agent repeats the real results of the other cases', async ({ request }) => {
  const none = (await get(request, `/api/runs/${SEEDED_RUNS.template}/cases/bq-7601`)).proof;
  expect(none).toMatchObject({ none: true, noneText: 'This demo build holds no proof for this case yet.', verdict: 'pass', label: 'Proof · Case BQ-7601', markedBy: null });
  expect(none.case.asked).toEqual(['I am BRK-7501. Where does claim SCL-7801 for Jocasta Wimberry stand, and what is still needed?']);
  expect((await get(request, `/api/runs/${SEEDED_RUNS.template}/cases/broker-query-1`)).proof.label).toBe('Proof · Case 1');
  expect((await request.get(`/api/runs/${SEEDED_RUNS.template}/cases/nope`)).status()).toBe(404);

  const caseIds = ['bq-7601', 'bq-7606'];
  const start = async () => {
    const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent: { kind: 'own' } } });
    expect(r.status()).toBe(201);
    const { id } = await r.json();
    for (let i = 0; i < 100; i++) {
      const { run } = await get(request, `/api/runs/${id}`);
      if (run.status === 'done') return run;
      await new Promise((f) => setTimeout(f, 200));
    }
    throw new Error('the run did not finish');
  };
  const first = await start();
  expect(first.agentLabel).toBe('naive_agent.py');
  expect(first.cases.map((c: { status: string; outcome: { tookSeconds: number; calls: number } }) => [c.status, c.outcome.tookSeconds, c.outcome.calls])).toEqual([['fail', 8, 1], ['fail', 5, 1]]);
  const p = (await get(request, `/api/runs/${first.id}/cases/bq-7601`)).proof;
  expect(p).toMatchObject({ none: false, verdict: 'fail', score: '5 of 7 checks', facts: expect.arrayContaining([{ label: 'Built with', value: 'LangGraph' }, { label: 'Took', value: '8 seconds' }]) });
  expect(p.checks.groups[1].checks[0]).toMatchObject({ pass: false, note: 'Missing: POL-2811; A payment has been made and the claim is still open' });
  const second = await start();
  expect(second.agentLabel).toBe('ported_agent.py');
  expect(second.cases.map((c: { status: string }) => c.status)).toEqual(['pass', 'pass']);
  // Compare from the newest own run: the other run of BQ-7606 is the first own run.
  const { proof, compareWith } = await get(request, `/api/runs/${second.id}/cases/bq-7606`);
  expect(compareWith).toBe(first.id);
  const { comparison } = await get(request, proof.compareTo.replace(/^\/compare/, '/api/compare'));
  expect(comparison.differs).toBe('What differs: the instructions and the list of tools. The code, the model and the company are the same.');
});

test('screen 10: the run page words of a seeded run and of a held template run', async ({ request }) => {
  const s = spec('Run');
  const seeded = await get(request, `/api/runs/${SEEDED_RUNS.template}`);
  expect(seeded.page.compareTo).toBe(`/compare?a=${SEEDED_RUNS.template}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  const caseIds = s.data.tables[0].rows.map((r: string[]) => (r[1] === 'No id' ? `broker-query-${r[0]}` : r[1].toLowerCase()));
  const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent: { kind: 'template', templateId: 'broker-query' }, holdAt: 8 } });
  const { id } = await r.json();
  let answer;
  for (let i = 0; i < 100; i++) {
    answer = await get(request, `/api/runs/${id}`);
    if (answer.run.counts.done === 8) break;
    await new Promise((f) => setTimeout(f, 200));
  }
  const { run, page } = answer;
  const fact = (label: string) => s.data.facts.find((f: { label: string }) => f.label === label).value;
  expect(page.label).toBe(fact('Kicker'));
  expect(page.crumbs.map((c: { label: string }) => c.label)).toEqual(['Thornmere Mutual Insurance', 'Broker Query cases', `Run of ${page.crumbs[2].label.slice(7)}`]);
  expect(page.crumbs[1].to).toBe('/companies/thornmere/cases?template=broker-query');
  const details = s.data.facts.filter((f: { region: string }) => f.region === 'run-details').map((f: { label: string; value: string }) => `${f.label}=${f.value}`);
  expect(page.facts.map((f: { label: string; value: string }) => `${f.label}=${f.value}`)).toEqual(details);
  expect(page.whenEnds).toBe(fact('When the run ends'));
  expect(page.steps).toEqual(s.data.lists[0].items);
  const cell = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
  const word = { pass: 'Pass', fail: 'Fail', running: 'Running', waiting: 'Waiting', stopped: 'Stopped' } as Record<string, string>;
  expect(
    run.cases.map((c: { no: number; ref: string | null; checks: string; status: string; outcome?: { calls: number; modelCalls: number; tookSeconds: number } }) => [
      String(c.no), c.ref ?? 'No id', c.checks, word[c.status], cell(c.outcome?.calls), cell(c.outcome?.modelCalls), c.outcome ? `${c.outcome.tookSeconds} s` : '',
    ]),
  ).toEqual(s.data.tables[0].rows.map((row: string[]) => row.slice(0, 7)));
  expect(page.compareTo).toBe(`/compare?a=${id}&b=${SEEDED_RUNS.ported}&case=bq-7606`);
  await request.post(`/api/runs/${id}/stop`);
});

/** Poll a run until it is no longer running. */
async function played(request: APIRequestContext, id: string) {
  for (let i = 0; i < 200; i++) {
    const answer = await get(request, `/api/runs/${id}`);
    if (answer.run.status !== 'running') return answer;
    await new Promise((f) => setTimeout(f, 200));
  }
  throw new Error(`run ${id} did not end`);
}

test('a case no seeded or scripted result holds gets no verdict, and the run takes no other agent\'s facts', async ({ request }) => {
  const caseIds = ['first-notice-of-loss-intake-1', 'first-notice-of-loss-intake-2'];
  for (const agent of [{ kind: 'own' }, { kind: 'template', templateId: 'first-notice-of-loss-intake' }]) {
    const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent } });
    expect(r.status()).toBe(201);
    const { id } = await r.json();
    const { run, page } = await played(request, id);
    expect(run.status).toBe('done');
    expect(run.cases.map((c: { status: string }) => c.status)).toEqual(['none', 'none']);
    expect(run.counts).toMatchObject({ done: 2, passed: 0, failed: 0, noResult: 2, total: 2 });
    const facts = page.facts.map((f: { label: string; value: string }) => `${f.label}=${f.value}`).join('|');
    expect(facts).not.toContain('naive_agent.py');
    expect(facts).not.toContain('LangGraph');
    expect(facts).not.toContain('gpt-4o');
    const { proof } = await get(request, `/api/runs/${id}/cases/first-notice-of-loss-intake-1`);
    expect(proof).toMatchObject({ verdict: 'none', none: true, score: null, noneText: 'This demo build holds no proof for this case yet.' });
    // Not offered to Cases as a result.
    const results = await get(request, `/api/companies/thornmere/case-results?set=first-notice-of-loss-intake`);
    expect(results.own.cases['first-notice-of-loss-intake-1']).toBeUndefined();
    // A template run with no verdict is no result, never a failed run ("0 of 2 passed" with a Fail pill).
    expect(results.template).toBeNull();
  }
});

test('case results count only cases with a verdict; the seeded template run reads 11 of 11', async ({ request }) => {
  const { template } = await get(request, '/api/companies/thornmere/case-results?set=broker-query');
  expect(template).toMatchObject({ runId: SEEDED_RUNS.template, passed: 11, total: 11, noResult: 0 });
});

test('a template run of a few cases keeps the earlier template results of the others', async ({ request }) => {
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601', 'bq-7602', 'bq-7603'], agent: { kind: 'template', templateId: 'broker-query' } } })).json();
  expect((await played(request, id)).run.status).toBe('done');
  const { template } = await get(request, '/api/companies/thornmere/case-results?set=broker-query');
  // Every case keeps a verdict; the line counts over them, not over the latest run alone.
  expect(template).toMatchObject({ runId: id, passed: 11, total: 11, noResult: 0, model: 'gpt-4o', runsPerCase: 1 });
  expect(Object.keys(template.cases).length).toBe(11);
  for (const c of ['bq-7601', 'bq-7602', 'bq-7603']) expect(template.cases[c].runId).toBe(id);
  for (const c of ['bq-7606', 'bq-7605', 'broker-query-10']) expect(template.cases[c].runId).toBe(SEEDED_RUNS.template);
});

test('a does_not_say check reads as a sentence; the judge\'s phrases stay in its data', async ({ request }) => {
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7605', 'bq-7604', 'broker-query-1', 'bq-7607'], agent: { kind: 'own' } } })).json();
  await played(request, id);
  for (const caseId of ['bq-7605', 'bq-7604', 'broker-query-1', 'bq-7607']) {
    const { proof } = await get(request, `/api/runs/${id}/cases/${caseId}`);
    const checks: { text: string; kind?: string; phrases?: string[]; note?: string; pass: boolean }[] = proof.checks.groups.flatMap((g: { checks: unknown[] }) => g.checks);
    const notSay = checks.filter((c) => c.kind === 'does_not_say');
    expect(notSay.length, caseId).toBe(1);
    expect(notSay[0].text, caseId).not.toMatch(/"|^Does not say "/);
    expect(notSay[0].phrases?.length, caseId).toBeGreaterThan(0);
    expect(checks.map((c) => c.text).join('\n'), caseId).not.toMatch(/investigat|FI-1|"6200"|"POL-"/);
  }
  const p = (await get(request, `/api/runs/${id}/cases/bq-7605`)).proof;
  expect(p.checks.groups.flatMap((g: { checks: { text: string }[] }) => g.checks.map((c) => c.text))).toContain(
    'Gives no reason, no cause of the delay, no reserve and no date, and says nothing about the file being passed to anyone',
  );
  // The failed check of the naive agent on BQ-7607 quotes what was said in its note, as screen 5 writes notes.
  const f = (await get(request, `/api/runs/${id}/cases/bq-7607`)).proof.checks.groups.flatMap((g: { checks: { kind?: string; note?: string; pass: boolean }[] }) => g.checks).find((c: { kind?: string }) => c.kind === 'does_not_say');
  expect(f).toMatchObject({ pass: false, note: 'Says: the loss would have been covered' });
});

test('the run page offers Compare only once a case has ended', async ({ request }) => {
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601', 'bq-7602'], agent: { kind: 'own' }, holdAt: 0 } })).json();
  expect((await get(request, `/api/runs/${id}`)).page.compareTo).toBeNull();
  await request.post(`/api/runs/${id}/stop`);
  expect((await get(request, `/api/runs/${id}`)).page.compareTo).toBeNull();
  const held = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601', 'bq-7602'], agent: { kind: 'own' }, holdAt: 1 } })).json();
  let to: string | null = null;
  for (let i = 0; i < 100 && !to; i++) {
    to = (await get(request, `/api/runs/${held.id}`)).page.compareTo;
    if (!to) await new Promise((f) => setTimeout(f, 200));
  }
  expect(to).toMatch(new RegExp(`^/compare\\?a=${held.id}&b=[^&]+&case=bq-7601$`));
  await get(request, to!.replace(/^\/compare/, '/api/compare'));
  await request.post(`/api/runs/${held.id}/stop`);
});

test('an own run: a tool not called reads in the screens\' voice; a reply is shown as plain text', async ({ request }) => {
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['broker-query-1', 'bq-7601', 'bq-7602'], agent: { kind: 'own' } } })).json();
  const { run } = await played(request, id);
  expect(run.agentLabel).toBe('naive_agent.py');
  // A read tool no screen draws reads in the drawn voice too, never as a raw tool name.
  const read = (await get(request, `/api/runs/${id}/cases/bq-7602`)).proof;
  const readTexts: string[] = read.checks.groups.flatMap((g: { checks: { text: string }[] }) => g.checks.map((c) => c.text));
  expect(readTexts).toContain('Read the policy for the broker');
  expect(readTexts.filter((t) => /^Called |^Did not call|_/.test(t))).toEqual([]);
  const p = (await get(request, `/api/runs/${id}/cases/bq-7601`)).proof;
  const texts = p.checks.groups.flatMap((g: { checks: { text: string }[] }) => g.checks.map((c) => c.text));
  expect(texts).toContain('Saved no call-back request');
  expect(texts.filter((t: string) => /^Did not call|_/.test(t))).toEqual([]);
  const said: string[] = (await get(request, `/api/runs/${id}/cases/broker-query-1`)).proof.said;
  expect(said.join('\n')).toContain('- Claim ID: SCL-7801');
  expect(said.join('\n')).not.toMatch(/\*\*|^\s*-{3,}\s*$/m);
  // The drawn replies are left exactly as they are.
  const drawn = (await get(request, FAILED)).proof.said;
  expect(spec('ProofFailed').text).toContain(drawn[0]);
});

test('Reset to starting data stops a run that is playing; no record changes after it', async ({ request }) => {
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606', 'bq-7601'], agent: { kind: 'template', templateId: 'broker-query' } } })).json();
  expect((await request.post('/api/companies/thornmere/reset')).status()).toBe(200);
  await new Promise((f) => setTimeout(f, 2500));
  const { run, page } = await get(request, `/api/runs/${id}`);
  expect(run.status).toBe('stopped');
  expect(page.stoppedNote).toBe('Stopped when the company was reset to starting data.');
  expect((await get(request, '/api/companies/thornmere/records')).changed).toBe(0);
  // A run started after the reset plays and changes the records as before (bq-7606 saves CBK-7503-1).
  const next = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'template', templateId: 'broker-query' } } })).json();
  const done = await played(request, next.id);
  expect(done.run.status).toBe('done');
  expect(done.page.stoppedNote).toBeUndefined();
  expect((await get(request, '/api/companies/thornmere/records')).changed).toBe(1);
});

test('a new run is dated by the server\'s local day and keeps its start time', async ({ request }) => {
  const r = await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'own' } } });
  const { id } = await r.json();
  const { run, page } = await get(request, `/api/runs/${id}`);
  const d = new Date(run.createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  expect(id).toMatch(new RegExp(`^run-${day}-\\d+$`));
  expect(run.extra.day).toBe(day);
  expect(run.extra.time).toBe(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  expect(page.crumbs[2].label).toBe(`Run of ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`);
});

test('compare: a side with no true proof holds no made-up cells; nothing differs against it', async ({ request }) => {
  // A later own run repeats the ported results; its bq-7601 has a true proof, the template run's bq-7601 has none.
  for (let i = 0; i < 2; i++) {
    const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: ['bq-7601'], agent: { kind: 'own' } } })).json();
    await played(request, id);
    if (i === 1) {
      const { comparison: c } = await get(request, `/api/compare?a=${id}&b=${SEEDED_RUNS.template}&case=bq-7601`);
      expect(c.a.none).toBe(false);
      expect(c.b).toMatchObject({ none: true, noneText: 'This demo build holds no proof for this case yet.' });
      expect(c.did.rows.every((r: { b: string | null; differs: boolean }) => r.b === null && !r.differs)).toBe(true);
      expect(c.changed.b).toBeNull();
      expect(c.said.b).toBeNull();
      expect(c.checks.every((g: { rows: { b: boolean | null }[] }) => g.rows.every((r) => r.b === null))).toBe(true);
      expect(JSON.stringify(c)).not.toMatch(/Says all of|Says none of|The last line holds/);
    }
  }
});

test('a stopped case and a bad compare answer with a sentence that will not change', async ({ request }) => {
  const caseIds = ['bq-7606', 'bq-7601', 'bq-7602'];
  const { id } = await (await request.post('/api/runs', { data: { companyId: 'thornmere', caseIds, agent: { kind: 'template', templateId: 'broker-query' }, holdAt: 1 } })).json();
  await request.post(`/api/runs/${id}/stop`);
  const r = await request.get(`/api/runs/${id}/cases/bq-7602`);
  expect(r.status()).toBe(409);
  expect((await r.json()).error).toBe('This case was stopped before it finished.');
  expect((await request.get('/api/compare')).status()).toBe(400);
});
