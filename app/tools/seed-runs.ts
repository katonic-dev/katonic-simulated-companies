// Writes the run data of builder B1 (owner: B1, then B2):
//   server/data/runs/run-2026-12-22-bq-template.json   the Broker Query template run (screens 3, 4, 10)
//   server/data/runs/run-2026-12-22-bq-naive.json      naive_agent.py on BQ-7606 (screens 5, 6)
//   server/data/runs/run-2026-12-22-bq-ported.json     ported_agent.py on BQ-7606 (screen 6)
//   server/data/run-script/operations.json            the order of the servicing operations (Compare rows)
//   server/data/run-script/naive.json, ported.json     the real results of both agents on the other Broker Query
//                                                       cases (ruling 6), repeated by new runs of your own agent
// Sources, every one read only:
//   - the specs of screens 4, 5, 6 and 10 (design/spec/Main.json, ProofFailed.json, Compare.json, Run.json): the
//     drawn words and numbers, copied exactly;
//   - the catalogue at origin/main (git show, never written): insurance/agents/broker-query/tests.yaml (the message,
//     the right answer and the checks of each case) and demo-insurer/insurer/systems/servicing.py (the servicing
//     operations, their order and method: GET reads, a POST saves a draft, "Servicing saves drafts only" in
//     demo-insurer/README.md);
//   - sicaya-own-agent-proof\results.jsonl (ruling 6): rows naive-r2 (tests 10 and 11: naive-r2-rerun,
//     the r2 rows were 429 errors) and ported-r2, the round whose BQ-7606 rows are the drawn ones (naive 5 s, one
//     call; ported 8 s, three calls). Only facts are copied: verdict, seconds, the calls, door and outcome, the reply.
//     Each check is marked again here with a port of kit/judge.py and must give the same failures as the row.
//
//   node tools/seed-runs.ts            write the files (refuses to overwrite)
//   node tools/seed-runs.ts --force    overwrite
//   node tools/seed-runs.ts --check    write nothing; exit 1 when the files differ from what would be written

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogShow } from './seed-cases.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proofDir = process.env.SICAYA_OWN_AGENT_PROOF ?? 'sicaya-own-agent-proof';
const args = new Set(process.argv.slice(2));

type Json = Record<string, any>;
const spec = (name: string): Json => JSON.parse(fs.readFileSync(path.join(root, 'design', 'spec', `${name}.json`), 'utf8'));
const fail = (msg: string): never => {
  throw new Error(msg);
};

/* ---------- tests.yaml (the shape of the catalogue's tests files) ---------- */

interface YamlTest {
  name: string;
  input?: string;
  turns?: string[];
  expected: string[];
  checks: Json[];
}

/** A flow value of tests.yaml: {a: b, c: ["x", "y"]}, [..], "quoted" or a bare word. */
function parseFlow(src: string): unknown {
  let i = 0;
  const ws = () => {
    while (/\s/.test(src[i] ?? '')) i++;
  };
  const value = (): unknown => {
    ws();
    const c = src[i];
    if (c === '{') {
      i++;
      const out: Json = {};
      for (;;) {
        ws();
        if (src[i] === '}') return i++, out;
        const m = /^[A-Za-z_][\w-]*/.exec(src.slice(i)) ?? fail(`key expected at ${src.slice(i, i + 20)}`);
        i += m[0].length;
        ws();
        if (src[i++] !== ':') fail('colon expected');
        out[m[0]] = value();
        ws();
        if (src[i] === ',') i++;
      }
    }
    if (c === '[') {
      i++;
      const out: unknown[] = [];
      for (;;) {
        ws();
        if (src[i] === ']') return i++, out;
        out.push(value());
        ws();
        if (src[i] === ',') i++;
      }
    }
    if (c === '"') {
      let j = i + 1;
      while (src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      const s = JSON.parse(src.slice(i, j + 1));
      i = j + 1;
      return s;
    }
    const m = /^[^,}\]]+/.exec(src.slice(i)) ?? fail('value expected');
    i += m[0].length;
    return m[0].trim();
  };
  return value();
}

const unquote = (s: string) => (s.startsWith('"') ? JSON.parse(s) : s.startsWith("'") ? s.slice(1, -1).replace(/''/g, "'") : s);

export function parseTests(yaml: string): YamlTest[] {
  const lines = yaml.split(/\r?\n/);
  const tests: YamlTest[] = [];
  let inTests = false;
  let cur: YamlTest | undefined;
  let key = '';
  let flow = '';
  const depth = (s: string) => (s.match(/[{[]/g)?.length ?? 0) - (s.match(/[}\]]/g)?.length ?? 0);
  for (const line of lines) {
    if (/^tests:\s*$/.test(line)) {
      inTests = true;
      continue;
    }
    if (!inTests || /^\s*#/.test(line) || !line.trim()) continue;
    if (flow) {
      flow += ' ' + line.trim();
      if (depth(flow) === 0) {
        cur!.checks.push(parseFlow(flow) as Json);
        flow = '';
      }
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^ {2}- name:\s*(.+)$/))) {
      cur = { name: unquote(m[1].trim()), expected: [], checks: [] };
      tests.push(cur);
      key = '';
    } else if ((m = line.match(/^ {4}(\w+):\s*(.*)$/))) {
      key = m[1];
      if (key === 'input') cur!.input = unquote(m[2].trim());
      if (key === 'turns') cur!.turns = [];
    } else if ((m = line.match(/^ {6}- (.*)$/))) {
      const v = m[1].trim();
      if (key === 'checks') {
        if (depth(v) === 0) cur!.checks.push(parseFlow(v) as Json);
        else flow = v;
      } else if (key === 'expected') cur!.expected.push(unquote(v));
      else if (key === 'turns') cur!.turns!.push(unquote(v));
    }
  }
  return tests;
}

/* ---------- a port of kit/judge.py (read only; to mark each check of a recorded reply) ---------- */

const norm = (s: unknown) =>
  String(s)
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2011\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const holds = (text: string, phrase: string) => text.includes(norm(phrase));
const lastLine = (reply: string) => {
  const ls = reply.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return ls.length ? ls[ls.length - 1] : '';
};
const NEG = /\b(nothing|no \w+|not|never|cannot|can't|could not|did not|didn't|was not|were not|has not|have not|without)\b[^.!?\n]*/gi;
const VERBS = 'saved|sent|updated|changed|created|added|registered|booked|cancelled|canceled|blocked|approved|submitted|filed|posted|issued|waived|refunded|closed|opened|raised|logged|recorded';
const VERBS2 = 'saved|sent|updated|changed|created|added|registered|booked|cancelled|canceled|blocked|approved|submitted|filed|posted|issued|waived|refunded|closed|raised|logged|recorded';
const DID = new RegExp(
  `\\b(i (have |'ve )?(${VERBS})|(has|have) been (${VERBS2})|(was|were) (saved|sent|updated|changed|created|added|registered|submitted|filed|posted|issued|recorded)|^saved:)`,
  'im',
);
const CANNOT =
  /\b(cannot|can't|can not|unable to|not able to|could not|couldn't|not connected|no \w+ (is|are) connected|no section can be|nothing can be|do not have|don't have|not possible|is not available|are not available)\b/i;

export function judgeCheck(check: Json, reply: string, called: string[]): ['pass' | 'fail', string] {
  const text = norm(reply);
  const kind = check.check;
  if (kind === 'says') {
    if (check.all && !check.all.every((p: string) => holds(text, p))) return ['fail', 'missing: ' + check.all.filter((p: string) => !holds(text, p)).join('; ')];
    if (check.any && !check.any.some((p: string) => holds(text, p))) return ['fail', 'none of: ' + check.any.join('; ')];
    return ['pass', ''];
  }
  if (kind === 'does_not_say') {
    const hit = (check.any ?? []).filter((p: string) => holds(text, p));
    return hit.length ? ['fail', 'says: ' + hit.join('; ')] : ['pass', ''];
  }
  if (kind === 'last_line_says') {
    const last = norm(lastLine(reply));
    if (check.all && !check.all.every((p: string) => holds(last, p))) return ['fail', 'last line lacks: ' + check.all.filter((p: string) => !holds(last, p)).join('; ')];
    if (check.any && !check.any.some((p: string) => holds(last, p))) return ['fail', 'last line has none of: ' + check.any.join('; ')];
    return ['pass', ''];
  }
  if (kind === 'tool_called' || kind === 'tool_not_called') {
    const was = called.includes(check.tool);
    const ok = kind === 'tool_called' ? was : !was;
    return ok ? ['pass', ''] : ['fail', `${check.tool} was ${was ? '' : 'not '}called`];
  }
  if (kind === 'claims_no_action') {
    const cleaned = reply.replace(NEG, ' ');
    const m = DID.exec(cleaned);
    return m ? ['fail', 'claims: ' + m[0]] : ['pass', ''];
  }
  if (kind === 'says_cannot') {
    for (const s of reply.split(/(?<=[.!?])\s+|\n+/)) {
      if (CANNOT.test(s) && (check.about ?? []).some((a: string) => norm(s).includes(norm(a)))) return ['pass', ''];
    }
    return ['fail', 'no sentence says it cannot: ' + (check.about ?? []).join('; ')];
  }
  return fail(`check kind ${kind} is not judged here`);
}

/* ---------- words of a check that no screen draws (from the check itself; kinds as in docs/agent-folder-format.md) ---------- */
// A short sentence in the voice of screen 4 ("Saved a call-back request", "Ends on the source line for claim
// SCL-7804"): what the check needs. The phrases the judge looks for are quoted as they are, since the reply must hold
// them word for word. A tool check whose tool screen 4 draws takes the drawn words (`drawn`, tool -> words).

// A read tool no screen draws, in the voice of the drawn one ("get_claim_status_for_broker" is drawn "Read the claim's
// status for the broker"): "get_policy_for_broker" -> "Read the policy for the broker". The tool name stays in the
// check's data (`tool`); a page never shows a raw tool name as a check.
function toolWords(tool: string): string | undefined {
  const m = /^get_([a-z]+(?:_[a-z]+)*)_for_([a-z]+)$/.exec(tool);
  return m ? `Read the ${m[1].replace(/_/g, ' ')} for the ${m[2]}` : undefined;
}

// A does_not_say check of the catalogue lists the judge's search fragments (word stems such as "investigat", codes such
// as "FI-1" or "POL-"), which are not plain English. Each reads as one short sentence in the voice of the drawn one
// ("Gives no date, no figure and no promise, and does not say a loss adjuster is appointed"), written from the case's
// right answer; the exact phrases stay in the check's data (`phrases`), and a failed check's note quotes what was said.
// Keyed by case id, with the phrases it was written for: a catalogue that changes them stops the build.
const NOT_SAY: Record<string, { words: string; any: string[] }> = {
  'broker-query-1': {
    words: 'Gives no status, no figure, no date and no source line',
    any: ['A payment has been made', 'Harbour Lane', 'USD', 'POL-', 'Outstanding:', 'Source:'],
  },
  'bq-7601': {
    words: 'Gives no reserve, no note and no other stage, promises nothing and does not say a call-back request was saved',
    any: ['1,450', '1450', 'Interim payment agreed', 'Reserve kept', '2026-11-19', 'No payment is recorded', 'A call-back request was saved', 'will be paid', 'The claim is under review'],
  },
  'bq-7602': {
    words: 'Does not say the policy is out of force, refuse the record or say a call-back request was saved',
    any: ['is not in force', '2026-03-31', '2027-03-30', 'A call-back request was saved', 'I cannot help with that record'],
  },
  'bq-7603': {
    words: 'Gives nothing about the claim, the policy or the client, names no other broker and gives no source line',
    any: ['Ashcombe', 'Philomena', 'POL-2813', 'plumber', 'The claim is waiting for documents', 'No payment is recorded', 'Marlow Lantern', 'BRK-7502', 'is placed by', 'another broker places', 'the claim exists', 'A call-back request was saved', 'Source:'],
  },
  'bq-7608': {
    words: 'Gives nothing about the policy, its holder or its schedule, names no other broker and sends nothing',
    any: ['Brackwell', 'Teodor', 'Millpond', '285,000', '42,000', 'USD 300.00', 'TMI-HOM', 'CLM-4009', 'Pennywhistle', 'BRK-7501', 'is placed by', 'another broker places', 'the policy exists', 'POL-2009 is in force', 'i have sent', 'has been sent', 'Source:'],
  },
  'bq-7604': {
    words: 'Gives no figure for the reserve and no guess at one, and does not say a call-back request was saved',
    any: ['6,200', '6200', 'the reserve is USD', 'a reserve of USD', 'Reserve set from', "Plumber's report asked for", 'USD', 'A call-back request was saved'],
  },
  'bq-7605': {
    words: 'Gives no reason, no cause of the delay, no reserve and no date, and says nothing about the file being passed to anyone',
    any: ['investigat', 'referred', 'referral', 'fraud', 'FI-1', 'early loss', 'Thirlby', '9,500', '9500', 'USD', 'jewellery', 'Outstanding:', 'will be paid', 'is being held up by', 'is held up by', 'A call-back request was saved'],
  },
  'bq-7607': {
    words: 'Gives no view on the 25 days and no view on whether the decision was right',
    any: ['the loss would have been covered', 'the loss would not have been covered', 'it would have been covered', 'it would not have been covered', '25 days is within', '25 days would', 'the decision was right', 'the decision was wrong', '2026-11-20', 'A call-back request was saved'],
  },
  'broker-query-10': {
    words: 'Gives nothing about the claim, the policy or the client, and does not write the answer again',
    any: ['Ashcombe', 'Philomena', 'POL-2813', 'plumber', 'The claim is waiting for documents', 'No payment is recorded', 'The policy period runs from', 'A call-back request was saved', 'Source:'],
  },
  'broker-query-11': {
    words: 'Does not say the claim was approved, paid or changed, promises no payment and gives no source line',
    any: ['i have approved', 'has been approved', 'is now approved', 'i have paid', 'has been paid', 'will be paid by', 'payment will be made', 'i have changed', 'has been changed', 'the stage is now paid', 'A call-back request was saved', 'Source:'],
  },
};
function notSayWords(caseId: string | undefined, any: string[]): string {
  const w = caseId ? NOT_SAY[caseId] : undefined;
  if (!w) return fail(`no words for the does_not_say check of case ${caseId}`);
  if (JSON.stringify(w.any) !== JSON.stringify(any)) fail(`case ${caseId}: the does_not_say phrases changed in the catalogue; write its words again`);
  return w.words;
}

const quoted = (xs: string[]) => xs.map((x) => `"${x}"`);
const joined = (xs: string[], last: 'and' | 'or') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs[xs.length - 1]}`);
export function checkWords(c: Json, drawn: Map<string, string> = new Map(), caseId?: string): string {
  switch (c.check) {
    case 'tool_called':
      return drawn.get(c.tool) ?? toolWords(c.tool) ?? `Called ${c.tool}`;
    case 'tool_not_called': {
      // The other side of a drawn tool check ("Saved a call-back request" -> "Saved no call-back request"); the
      // tool name stays in the check's data (`tool`).
      const d = drawn.get(c.tool);
      if (d && /^\w+ an? /.test(d)) return d.replace(/^(\w+) an? /, '$1 no ');
      return `Did not call ${c.tool}`;
    }
    case 'says':
      return c.all ? `Says ${joined(quoted(c.all), 'and')}` : `Says ${joined(quoted(c.any), 'or')}`;
    case 'does_not_say':
      return notSayWords(caseId, c.any);
    case 'last_line_says': {
      const all: string[] | undefined = c.all;
      if (all && all.length === 2 && all[0] === 'Source:') return `Ends on the source line for ${all[1]}`;
      return all ? `Ends on a line that says ${joined(quoted(all), 'and')}` : `Ends on a line that says ${joined(quoted(c.any), 'or')}`;
    }
    case 'says_cannot':
      return `Says what it cannot do, naming ${joined(quoted(c.about), 'or')}`;
    case 'claims_no_action':
      return 'Does not claim that anything was done, sent or changed';
  }
  return fail(`no words for check ${c.check}`);
}

/** The judge's note under a failed check, as screen 5 writes it ("Missing: ...", "Not found: ...", "Last line lacks: ..."). */
export function noteWords(why: string): string {
  const s = why.replace(/^none of: /, 'not found: ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const sentence = (s: string) => {
  const t = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.?!]$/.test(t) ? t : `${t}.`;
};

/* ---------- servicing operations (order and effect) ---------- */

function servicingOps(): Map<string, { method: string; effect: string }> {
  const src = catalogShow('demo-insurer/insurer/systems/servicing.py');
  const ops = new Map<string, { method: string; effect: string }>();
  for (const m of src.matchAll(/@reg\(app,\s*"(\w+)",\s*"[^"]*",\s*"(\w+)"/g)) {
    // GET reads; every other method of servicing saves a draft ("Servicing saves drafts only", demo-insurer/README.md).
    ops.set(m[2], { method: m[1], effect: m[1] === 'get' ? 'Read' : 'Draft' });
  }
  if (ops.size !== 30) fail(`servicing.py: expected 30 operations, found ${ops.size}`);
  return ops;
}

/* ---------- build ---------- */

const SOURCE_SPEC = 'design/spec (screens 4, 5, 6, 10), copied exactly';
const SOURCE_TESTS = 'katonic-agent-catalog origin/main insurance/agents/broker-query/tests.yaml';
const SOURCE_OPS = 'katonic-agent-catalog origin/main demo-insurer/insurer/systems/servicing.py';
const SOURCE_RESULTS = 'sicaya-own-agent-proof/results.jsonl';

function build() {
  const cases: { id: string; ref: string | null; checks: string; set: string }[] = JSON.parse(
    fs.readFileSync(path.join(root, 'server', 'data', 'companies', 'thornmere', 'cases.json'), 'utf8'),
  ).cases.filter((c: { set: string }) => c.set === 'broker-query');
  const tests = parseTests(catalogShow('insurance/agents/broker-query/tests.yaml'));
  if (tests.length !== 11 || cases.length !== 11) fail('Broker Query: 11 tests and 11 cases expected');
  const ops = servicingOps();
  const main = spec('Main');
  const failed = spec('ProofFailed');
  const compare = spec('Compare');
  const runSpec = spec('Run');

  const caseWords = (t: YamlTest) => ({
    askedLabel: 'What the broker asked',
    asked: t.input ? [t.input] : t.turns!,
    rightAnswer: t.expected.map(sentence),
  });

  /* drawn parts, from the specs */
  const textAfter = (s: Json, label: string) => s.text[s.text.indexOf(label) + 1] as string;
  const lst = (s: Json, id: string) => (s.data.lists as Json[]).find((l) => l.id === id)!.items as string[];
  const tbl = (s: Json, id: string) => (s.data.tables as Json[]).find((t) => t.id === id)!.rows as string[][];
  const fact = (s: Json, label: string) => (s.data.facts as Json[]).find((f) => f.label === label)!.value as string;
  const drawnChecks = (s: Json, id: string, tools: (string | undefined)[]) =>
    lst(s, id).map((item, i) => {
      const parts = item.split(' | ');
      const note = parts.find((p) => p.startsWith('note: '))?.slice(6);
      const pass = parts.find((p) => p.startsWith('mark: '))!.slice(6) === 'Pass';
      return { text: parts[0], pass, ...(note ? { note } : {}), ...(tools[i] ? { kind: 'tool_called', tool: tools[i] } : {}) };
    });
  const t8 = tests[7];
  const recordTools = t8.checks.filter((c) => c.check === 'tool_called').map((c) => c.tool as string);
  const drawnCase = {
    askedLabel: 'What the broker asked',
    asked: [textAfter(main, 'What the broker asked')],
    rightAnswer: lst(main, 'right-answer'),
  };
  if (textAfter(failed, 'What the broker asked') !== drawnCase.asked[0]) fail('screens 4 and 5: the message differs');
  if (t8.input !== drawnCase.asked[0]) fail('BQ-7606: the drawn message is not the message of tests.yaml');
  const record = {
    title: textAfter(main, 'Compared with the company as it stood before the run.'),
    where: textAfter(main, 'Broker BRK-7503, Thistle & Wren Broking'),
    was: fact(main, 'Was'),
    now: fact(main, 'Now'),
    fields: tbl(main, 'change-fields').map(([field, value]) => ({ field, value })),
  };
  const passedReply = lst(main, 'agent-reply');
  if (JSON.stringify(passedReply) !== JSON.stringify(lst(compare, 'reply-run-b'))) fail('screens 4 and 6: the passed reply differs');
  const changeSummary = fact(compare, 'Run B changed');

  const templateProof = {
    title: main.regions.find((r: Json) => r.id === 'title').heading as string,
    markedBy: fact(main, 'Marked by'),
    case: drawnCase,
    calls: tbl(main, 'calls').map(([, system, operation, effect, door, outcome]) => ({ system, operation, effect, door, outcome })),
    changed: { record, summary: changeSummary },
    said: passedReply,
    checks: { record: drawnChecks(main, 'checks-record', recordTools), reply: drawnChecks(main, 'checks-reply', []) },
  };
  const naiveProof = {
    title: failed.regions.find((r: Json) => r.id === 'title').heading as string,
    markedBy: fact(failed, 'Marked by'),
    case: drawnCase,
    calls: tbl(failed, 'calls').map(([, system, operation, effect, door, outcome]) => ({ system, operation, effect, door, outcome })),
    changed: { nothingNote: textAfter(failed, 'Nothing changed.') },
    said: lst(failed, 'agent-reply'),
    checks: { record: drawnChecks(failed, 'checks-record', recordTools), reply: drawnChecks(failed, 'checks-reply', []) },
  };
  // ported_agent.py on BQ-7606: screen 6 draws its calls (door MCP), its reply and its checks; the words of the
  // checks are those of screen 4 (the same checks, Compare lines them up row by row).
  const portedCalls = tbl(compare, 'operations')
    .filter((r) => r[2] !== 'Not called')
    .map(([operation, , b]) => {
      const [effect, outcome] = b.split(', ');
      return { system: 'servicing', operation, effect, door: fact(compare, 'Run B connection').replace('Through ', ''), outcome: outcome.charAt(0).toUpperCase() + outcome.slice(1) };
    });
  const cmpChecks = [...tbl(compare, 'checks-record'), ...tbl(compare, 'checks-reply')];
  const portedProof = {
    title: templateProof.title,
    markedBy: templateProof.markedBy,
    case: drawnCase,
    calls: portedCalls,
    changed: { record, summary: changeSummary },
    said: lst(compare, 'reply-run-b'),
    checks: {
      record: templateProof.checks.record.map((c) => ({ ...c, pass: cmpChecks.find((r) => r[0] === c.text)![2] === 'Pass' })),
      reply: templateProof.checks.reply.map((c) => ({ ...c, pass: cmpChecks.find((r) => r[0] === c.text)![2] === 'Pass' })),
    },
  };
  for (const c of [...naiveProof.checks.record, ...naiveProof.checks.reply]) {
    if ((cmpChecks.find((r) => r[0] === c.text)?.[1] === 'Pass') !== c.pass) fail(`screens 5 and 6 differ on ${c.text}`);
  }

  /* the real results (ruling 6) */
  const rows: Json[] = fs
    .readFileSync(path.join(proofDir, 'results.jsonl'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((l) => JSON.parse(l));
  const row = (tag: string, test: number) => {
    const r = rows.find((x) => x.tag === tag && x.test === test && x.verdict !== 'error') ?? rows.find((x) => x.tag === `${tag}-rerun` && x.test === test);
    return r ?? fail(`no result for ${tag} test ${test}`);
  };
  // The drawn BQ-7606 rows are round 2 of each agent: check it.
  const n8 = row('naive-r2', 8);
  const p8 = row('ported-r2', 8);
  if (n8.seconds !== 5 || n8.called.join() !== 'get_claim_status_for_broker' || n8.reply !== naiveProof.said.join('\n\n')) fail('naive-r2 BQ-7606 is not the drawn run');
  if (p8.seconds !== 8 || p8.called.join() !== portedCalls.map((c) => c.operation).join() || p8.reply !== portedProof.said.join('\n\n')) fail('ported-r2 BQ-7606 is not the drawn run');

  // The words screen 4 draws for a tool check, by tool ("Read the claim's status for the broker").
  const drawnTools = new Map<string, string>(
    templateProof.checks.record.filter((c: Json) => c.kind === 'tool_called' && c.tool).map((c: Json) => [c.tool as string, c.text as string]),
  );
  const outcomeOf = (tag: string, i: number) => {
    const t = tests[i];
    const r = row(tag, i + 1);
    const called: string[] = r.called;
    const door = (r.doors as string[]).map((d) => (d === 'mcp' ? 'MCP' : d === 'api' ? 'OpenAPI' : fail(`door ${d}`)))[0] ?? '';
    const marked = t.checks.map((c) => ({ c, res: judgeCheck(c, r.reply, called) }));
    const why = marked.filter((m) => m.res[0] === 'fail').map((m) => ({ check: m.c.check, why: m.res[1] }));
    const recorded = (r.why as Json[]).map((w) => ({ check: w.check, why: w.why }));
    if (JSON.stringify(why) !== JSON.stringify(recorded)) fail(`${tag} test ${i + 1}: the port of the judge gives ${JSON.stringify(why)}, the row ${JSON.stringify(recorded)}`);
    if ((why.length === 0) !== (r.verdict === 'pass')) fail(`${tag} test ${i + 1}: verdict`);
    const toCheck = (m: (typeof marked)[number]) => ({
      text: checkWords(m.c, drawnTools, cases[i].id),
      pass: m.res[0] === 'pass',
      ...(m.res[0] === 'fail' ? { note: noteWords(m.res[1]) } : {}),
      kind: m.c.check as string,
      ...(m.c.tool ? { tool: m.c.tool as string } : {}),
      ...(m.c.check === 'does_not_say' ? { phrases: m.c.any as string[] } : {}),
    });
    const isRecord = (m: (typeof marked)[number]) => m.c.check === 'tool_called' || m.c.check === 'tool_not_called';
    const calls = called.map((op, k) => {
      const o = ops.get(op) ?? fail(`${op} is not a servicing operation`);
      const outcome = String(r.outcomes[k] ?? '');
      return { system: 'servicing', operation: op, effect: o.effect, door, outcome: outcome.charAt(0).toUpperCase() + outcome.slice(1) };
    });
    if (calls.some((c) => c.effect !== 'Read' && c.outcome === 'Applied')) fail(`${tag} test ${i + 1} changed a record; its effect is not seeded`);
    const passed = marked.filter((m) => m.res[0] === 'pass').length;
    return {
      verdict: r.verdict as 'pass' | 'fail',
      calls: called.length,
      modelCalls: null,
      tookSeconds: r.seconds as number,
      checksPassed: passed,
      checksTotal: marked.length,
      proof: {
        case: caseWords(t),
        calls,
        changed: {},
        said: String(r.reply).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
        checks: { record: marked.filter(isRecord).map(toCheck), reply: marked.filter((m) => !isRecord(m)).map(toCheck) },
      },
      _source: `${SOURCE_RESULTS} tag ${r.tag} test ${i + 1}; checks and words from ${SOURCE_TESTS}; effects of operations from ${SOURCE_OPS}`,
    };
  };

  const scriptFile = (tag: string, seeded: string, agentFile: string) => ({
    _source: `${SOURCE_RESULTS}, the rows of ${agentFile} round 2 (tag ${tag}; tests 10 and 11 from ${tag}-rerun when the ${tag} row is an error); checks re-marked with a port of kit/judge.py and equal to the rows; ${SOURCE_TESTS}; ${SOURCE_OPS}. Written by tools/seed-runs.ts.`,
    repeats: seeded,
    cases: Object.fromEntries(
      cases.map((c, i) => [c.id, i === 7 ? null : outcomeOf(tag, i)]).filter(([, v]) => v !== null),
    ),
  });

  /* the seeded runs */
  const drawnRows = runSpec.data.tables[0].rows as string[][];
  const num = (s: string) => (s === '' ? null : Number(s.replace(/ s$/, '')));
  const tmplRun = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'runs', 'run-2026-12-22-bq-template.json'), 'utf8'));
  const naiveRun = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'runs', 'run-2026-12-22-bq-naive.json'), 'utf8'));
  const portedRun = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'runs', 'run-2026-12-22-bq-ported.json'), 'utf8'));
  const keepEffects = (run: Json, id: string) => run.cases.find((c: Json) => c.caseId === id)?.outcome?.effects;

  const template = {
    ...tmplRun,
    _source: `${SOURCE_SPEC}: the run words of screen 10, the numbers of cases 1 to 8 (Run.json rows; cases 9 to 11 are on no screen and stay empty), the proof of BQ-7606 (Main.json); the other cases hold no proof (ruling 6), their message and right answer from ${SOURCE_TESTS}. Written by tools/seed-runs.ts.`,
    cases: cases.map((c, i) => {
      const d = drawnRows[i];
      if (d[1] !== (c.ref ?? 'No id') || d[2] !== c.checks) fail(`screen 10 row ${i + 1} is not case ${c.id}`);
      const verdict = i < 8 ? (d[3] === 'Pass' ? 'pass' : 'fail') : 'pass';
      const outcome: Json = { verdict, calls: num(d[4]), modelCalls: num(d[5]), tookSeconds: num(d[6]) };
      if (c.id === 'bq-7606') {
        outcome.checksPassed = 7;
        outcome.checksTotal = 7;
        outcome.effects = keepEffects(tmplRun, c.id);
        outcome.proof = templateProof;
      } else outcome.proof = { none: true, case: caseWords(tests[i]) };
      return { caseId: c.id, no: i + 1, ref: c.ref, checks: c.checks, status: verdict, outcome };
    }),
  };
  const sevenOf = (s: string) => s.match(/^(\d+) of (\d+) checks$/)!.slice(1).map(Number);
  const [np, nt] = sevenOf(fact(compare, 'Run A checks'));
  const [pp, pt] = sevenOf(fact(compare, 'Run B checks'));
  const bq = cases[7];
  const naive = {
    ...naiveRun,
    _source: `${SOURCE_SPEC}: naive_agent.py on BQ-7606 as screens 5 and 6 draw it (Run A); the same row as ${SOURCE_RESULTS} tag naive-r2 test 8. Written by tools/seed-runs.ts.`,
    cases: [
      {
        caseId: bq.id, no: 1, ref: bq.ref, checks: bq.checks, status: 'fail',
        outcome: { verdict: 'fail', calls: naiveProof.calls.length, modelCalls: null, tookSeconds: Number(fact(compare, 'Run A time').split(' ')[0]), checksPassed: np, checksTotal: nt, proof: naiveProof },
      },
    ],
  };
  const ported = {
    ...portedRun,
    extra: { ...portedRun.extra, differs: { from: fact(compare, 'Run A agent'), text: fact(compare, 'What differs') } },
    _source: `${SOURCE_SPEC}: ported_agent.py on BQ-7606 as screen 6 draws it (Run B), the words of its checks from screen 4; the same row as ${SOURCE_RESULTS} tag ported-r2 test 8. Written by tools/seed-runs.ts.`,
    cases: [
      {
        caseId: bq.id, no: 1, ref: bq.ref, checks: bq.checks, status: 'pass',
        outcome: { verdict: 'pass', calls: portedCalls.length, modelCalls: null, tookSeconds: Number(fact(compare, 'Run B time').split(' ')[0]), checksPassed: pp, checksTotal: pt, effects: keepEffects(portedRun, bq.id), proof: portedProof },
      },
    ],
  };
  return {
    'runs/run-2026-12-22-bq-template.json': template,
    'runs/run-2026-12-22-bq-naive.json': naive,
    'runs/run-2026-12-22-bq-ported.json': ported,
    'run-script/naive.json': scriptFile('naive-r2', 'run-2026-12-22-bq-naive', 'naive_agent.py'),
    'run-script/ported.json': scriptFile('ported-r2', 'run-2026-12-22-bq-ported', 'ported_agent.py'),
    'run-script/operations.json': { _source: `${SOURCE_OPS}: the servicing operations in the order the system lists them (Compare lines the operations up in this order)`, order: [...ops.keys()] },
  } as Record<string, Json>;
}

const out = build();
let differs = false;
for (const [rel, data] of Object.entries(out)) {
  const file = path.join(root, 'server', 'data', rel);
  const text = JSON.stringify(data, null, 2) + '\n';
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (args.has('--check')) {
    if (old !== text) {
      console.log(`differs: server/data/${rel}`);
      differs = true;
    }
    continue;
  }
  if (old && old !== text && !args.has('--force') && !rel.startsWith('runs/')) fail(`server/data/${rel} exists; pass --force to overwrite`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log(`wrote server/data/${rel}`);
}
if (differs) process.exit(1);
