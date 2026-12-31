// Checks server/real/proof.ts and words.ts against saved rows of the company and the worker:
//   node tools/check-real-proof.ts            says "ok", or what is wrong and ends with 1
//   node tools/check-real-proof.ts --print    also prints each outcome
// tools/real-proof-sample.json holds three cases of the stub agent, as the worker and /admin/changes gave them on
// 24 Dec 2026. Needs no company, no Python and no server; Vite only loads the TypeScript modules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const [callBack, audit, plain] = read('tools/real-proof-sample.json');

const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { changesOf, judgedOutcome, noOutcome, noVerdictWords } = await vite.ssrLoadModule('/server/real/proof.ts');
  const { checkWords } = await vite.ssrLoadModule('/server/real/words.ts');
  const look = {
    systemOf: (set: string) => ({ sv_brokers: 'servicing', cd_audit_samples: 'conduct' })[set],
    nameOf: (_set: string, id: string) => (id === 'BRK-7503' ? 'Thistle & Wren Broking' : undefined),
  };
  const words = (id: string) => ({ id, askedLabel: 'What was asked', test: { n: 1, name: '', turns: ['A question.'], expected: ['says so'], checks: [] } });
  const outcome = (s: typeof callBack, id: string) => judgedOutcome(s.line, s.changes, words(id), look);
  const print = process.argv.includes('--print');

  // BQ-7606: a call-back request saved on a broker.
  const a = outcome(callBack, 'bq-7606');
  if (print) console.log(JSON.stringify(a, null, 2));
  assert.equal(a.verdict, 'fail');
  assert.equal(a.modelCalls, null);
  assert.equal(a.tookSeconds, callBack.line.seconds);
  assert.deepEqual([a.calls, a.checksPassed, a.checksTotal], [2, 2, 7]);
  assert.deepEqual(a.proof.calls, [
    { system: 'servicing', operation: 'get_broker', effect: 'Read', door: 'MCP', outcome: 'Answered' },
    { system: 'servicing', operation: 'save_broker_call_back_request', effect: 'Draft', door: 'MCP', outcome: 'Applied' },
  ]);
  const { record, records, summary } = a.proof.changed;
  assert.equal(records.length, 1);
  assert.deepEqual([record.title, record.where, record.was, record.now], [
    'Broker BRK-7503, Thistle & Wren Broking', 'servicing · call_back_requests', 'No request on file', '1 request, saved as a draft',
  ]);
  assert.ok(record.fields.some((f: { field: string; value: string }) => f.field === 'claim_id' && f.value === 'SCL-7804'));
  assert.equal(summary, '1 call-back request saved as a draft, CBK-7503-1.');
  assert.equal(a.effects[0].fields.call_back_requests[0].call_back_id, 'CBK-7503-1');
  assert.deepEqual(a.proof.case, { askedLabel: 'What was asked', asked: ['A question.'], rightAnswer: ['Says so.'] });
  // The words of its checks are those of the shipped run, so Compare lines the two up.
  const shipped = read('server/data/runs/run-2026-12-22-bq-ported.json').cases[0].outcome.proof.checks;
  const texts = (c: { record: { text: string }[]; reply: { text: string }[] }) => [...c.record, ...c.reply].map((k) => k.text);
  assert.deepEqual(texts(a.proof.checks), texts(shipped));

  // Compliance Audit: a list of drafts, a record_holds check in the record group, none of the judge's own reads.
  const b = outcome(audit, 'compliance-audit-2');
  if (print) console.log(JSON.stringify(b, null, 2));
  assert.deepEqual(b.proof.calls.map((c: { operation: string }) => c.operation), ['get_audit_sample', 'save_audit_record']);
  assert.equal(b.proof.changed.record.now, '1 record, saved as a draft');
  const held = b.proof.checks.record.find((c: { kind: string }) => c.kind === 'record_holds');
  assert.equal(held.pass, false);
  assert.match(held.note, /^drafted_by is /);

  // Nothing changed; the words equal those of the scripted results of the same case.
  const c = outcome(plain, 'bq-7601');
  assert.deepEqual([c.proof.changed, c.effects], [{}, []]);
  assert.deepEqual(texts(c.proof.checks), texts(read('server/data/run-script/ported.json').cases['bq-7601'].proof.checks));

  // Every other kind of change, and several records at once.
  const none = { added: [], removed: [], changed: {} };
  const many = changesOf(
    {
      record_sets: {
        policies: { ...none, added: ['POL-1'], added_records: { 'POL-1': { policy_id: 'POL-1', open: true } } },
        claims: { ...none, removed: ['CLM-1'], changed: { 'CLM-2': { stage: { was: 'open', now: 'closed' }, note: { was: null, now: 'Done' } }, 'CLM-3': { tags: { was: ['a', 'b'], now: ['b'] } } } },
        sv_brokers: { ...none, changed: { 'BRK-1': { call_back_requests: { was: [{ n: 1 }], now: [{ n: 1 }, { n: 2 }, { n: 3 }] } } } },
      },
      changed_by: { policy: ['policies'], claims: ['claims'] },
    },
    look,
  );
  if (print) console.log(JSON.stringify(many, null, 2));
  assert.deepEqual(many.map((x: { effect: { system: string; op: string } }) => `${x.effect.system} ${x.effect.op}`), ['policy create', 'claims update', 'claims update', 'claims delete', 'servicing update']);
  assert.deepEqual(many.map((x: { record: { was: string; now: string } }) => [x.record.was, x.record.now]), [
    ['Not on file', 'Added'],
    ['stage: open; note: Empty', 'stage: closed; note: Done'],
    ['a, b', 'b'],
    ['On file', 'Removed'],
    ['1 request on file', '2 more requests, saved'],
  ]);

  // No verdict.
  const failed = { ...plain.line, verdict: 'error', error: '429 Too Many Requests', rate_limit: true };
  assert.equal(noVerdictWords(failed, 4), 'The model was over its rate limit, 4 times in a row. The message was: 429 Too Many Requests');
  assert.equal(noVerdictWords({ ...failed, rate_limit: false, error: 'ValueError: no' }, 1), 'The agent ended with an error. Its message was: ValueError: no');
  assert.equal(noVerdictWords({ ...failed, rate_limit: false, error: 'The calls could not be read from the company. X' }, 1), 'The calls could not be read from the company. X');
  assert.equal(noVerdictWords({ ...failed, error: null, checks: [{ check: 'x', result: 'undecided', why: 'it needs a reader', spec: { check: 'x' } }] }, 1), 'The checks could not settle this case. It needs a reader.');
  assert.deepEqual(noOutcome('why'), { verdict: 'none', calls: null, modelCalls: null, tookSeconds: null, proof: { none: true, noneText: 'Why.' } });

  // Every Broker Query check of the scripted results has the words it has there.
  for (const file of ['naive', 'ported']) {
    for (const [id, o] of Object.entries<any>(read(`server/data/run-script/${file}.json`).cases)) {
      for (const k of o.proof.checks.reply) if (k.phrases) assert.equal(checkWords({ check: k.kind, any: k.phrases }, id), k.text);
    }
  }
  console.log('real proof: ok');
} finally {
  await vite.close();
}
