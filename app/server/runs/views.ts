// What the run pages are served: the run page words (screen 10), the proof of one case (screens 4 and 5) and the
// comparison of two runs of one case (screen 6, rule 4). Owned by builder B1, then B2.
// Everything is built from the runs' data (server/data/runs, server/data/run-script, run.outcome.proof), the
// company and the template; the fixed words of the screens are in server/data/run-page.json.

import type {
  CaseRecord,
  Company,
  CompareSide,
  Comparison,
  Crumb,
  Proof,
  ProofCall,
  ProofCheck,
  ProofPath,
  Run,
  RunCase,
  RunFact,
  RunPage,
  StoredProof,
} from '../../shared/types';
import { HttpError } from '../context';
import { readSeed } from '../data';
import type { Store } from '../store';
import { latestOtherRun, viewRun } from './engine';

interface PageWords {
  run: { whenEnds: string; steps: string[] };
  proof: {
    didNote: string;
    missingLabel: string;
    changedNote: string;
    nothing: string;
    groups: { record: string; reply: string };
    source: string;
    openLabel: string;
    downloadLabel: string;
    none: string;
  };
  compare: { title: string; empty: string; didNote: string; cellsNote: string; notCalled: string; nothing: string };
}

const words = (store: Store) => store.slot('runPageWords', () => readSeed<PageWords>('run-page.json')).get();

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "22 Dec 2026" from a day (yyyy-mm-dd) or an ISO time (its UTC day). */
export function dayWords(dayOrIso: string): string {
  const [y, m, d] = dayOrIso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** The visitor's time zone as the page sent it (X-Time-Zone), or undefined when it sent none or one that is not a zone. */
export function zoneOf(header: unknown): string | undefined {
  if (typeof header !== 'string' || header.length > 64) return undefined;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: header });
    return header;
  } catch {
    return undefined;
  }
}
/** The day (yyyy-mm-dd) of a moment in a time zone. */
function dayIn(iso: string, zone: string): string | undefined {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return undefined;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
/** The day a run is dated by. A run started here (it holds extra.day): the visitor's own day when the page sent its
 *  time zone, else the server's local day (extra.day). A seeded run: the day of createdAt. */
export const runDay = (run: { createdAt: string; extra?: Record<string, unknown> }, zone?: string) =>
  dayWords(typeof run.extra?.day === 'string' ? ((zone && dayIn(run.createdAt, zone)) || run.extra.day) : run.createdAt);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export function getRun(store: Store, id: string): Run {
  const stored = store.runs.get(id);
  if (!stored) throw new HttpError(404, 'There is no such run.');
  return viewRun(stored);
}

function companyOf(store: Store, run: Run): Company | undefined {
  return store.companies.get(run.companyId);
}

const companyWords = (run: Run, company: Company | undefined) => `${company?.name ?? run.companyName}${company?.simulated ? ', simulated' : ''}`;

/** The set of the run's cases ("broker-query") and its crumb label ("Broker Query cases"). */
function setOf(store: Store, run: Run): { set?: string; label: string } {
  const set = typeof run.extra?.set === 'string' ? run.extra.set : undefined;
  if (set) return { set, label: store.templates.get(set) ? `${store.templates.get(set)!.name} cases` : run.title };
  // Seeded runs: the set of their cases, read from the company.
  const company = store.companies.get(run.companyId);
  const sets = new Set(run.cases.map((c) => company?.cases?.find((d) => d.id === c.caseId)?.set));
  const [only] = [...sets];
  if (sets.size === 1 && typeof only === 'string') return { set: only, label: store.templates.get(only) ? `${store.templates.get(only)!.name} cases` : run.title };
  return { label: run.title };
}

function runCrumbs(store: Store, run: Run, last: Crumb): Crumb[] {
  const { set, label } = setOf(store, run);
  return [
    { label: run.companyName, to: `/companies/${run.companyId}` },
    { label, to: `/companies/${run.companyId}/cases${set ? `?template=${set}` : ''}` },
    last,
  ];
}

const runLabel = (run: Run, zone?: string) => `Run of ${runDay(run, zone)}`;
const builtWith = (run: Run) => (typeof run.extra?.builtWith === 'string' ? run.extra.builtWith : '');
const ownAgentFile = (run: Run) => run.agent.kind === 'own' && /\.\w+$/.test(run.agentLabel);

/** Agent, Ran on (or Built with), Model, Company, Company date: the run details common to screens 4, 5 and 10. */
function detailFacts(run: Run, company: Company | undefined): RunFact[] {
  const facts: RunFact[] = [{ label: 'Agent', value: run.agentLabel, ...(ownAgentFile(run) ? { mono: true } : {}) }];
  if (run.ranOn) facts.push({ label: 'Ran on', value: run.ranOn });
  // A real run says both.
  if (builtWith(run) && (run.real || !run.ranOn)) facts.push({ label: 'Built with', value: builtWith(run) });
  if (run.model) facts.push({ label: 'Model', value: run.model });
  facts.push({ label: 'Company', value: companyWords(run, company) });
  if (run.companyDate) facts.push({ label: 'Company date', value: run.companyDate });
  return facts;
}

const compareAddress = (a: string, b: string | null, caseId: string) => `/compare?a=${a}${b ? `&b=${b}` : ''}&case=${caseId}`;
const finished = (c: RunCase) => c.status === 'pass' || c.status === 'fail';
/** Ended with or without a verdict: a proof page can be shown. */
const ended = (c: RunCase) => finished(c) || c.status === 'none';
const storedProof = (c: RunCase): StoredProof | undefined => c.outcome?.proof as StoredProof | undefined;
const hasProof = (c: RunCase) => !!storedProof(c) && !storedProof(c)!.none;

/** The case Compare opens from the run page: a finished case with a proof and another run first, then any
 *  ended case. null while no case has ended: Compare never points at a case the API cannot show (409). */
export function compareCase(store: Store, run: Run): { caseId: string; b: string | null } | null {
  const order = [...run.cases].sort((x, y) => Number(hasProof(y)) - Number(hasProof(x)) || x.no - y.no);
  for (const c of order) {
    if (!finished(c)) continue;
    const b = latestOtherRun(store, run.id, c.caseId);
    if (b) return { caseId: c.caseId, b };
  }
  const first = order.find(finished) ?? order.find(ended);
  return first ? { caseId: first.caseId, b: null } : null;
}

/** GET /api/runs/:id -> page */
export function runPage(store: Store, run: Run, zone?: string): RunPage {
  const company = companyOf(store, run);
  const w = words(store).run;
  const pick = compareCase(store, run);
  return {
    crumbs: runCrumbs(store, run, { label: runLabel(run, zone) }),
    label: `Run · ${run.title}`,
    facts: [...detailFacts(run, company), { label: 'Runs per case', value: String(run.runsPerCase) }],
    whenEnds: w.whenEnds,
    compareTo: pick ? compareAddress(run.id, pick.b, pick.caseId) : null,
    steps: w.steps,
    ...(run.status === 'stopped' && run.extra?.stoppedBy === 'reset' ? { stoppedNote: 'Stopped when the company was reset to starting data.' } : {}),
  };
}

function findCase(run: Run, caseId: string): RunCase {
  const c = run.cases.find((x) => x.caseId === caseId);
  if (!c) throw new HttpError(404, 'There is no such case in this run.');
  if (c.status === 'stopped') throw new HttpError(409, 'This case was stopped before it finished.');
  if (!ended(c)) throw new HttpError(409, 'This case has not finished in this run yet.');
  return c;
}

const tookWords = (s: number | null, m: number | null) => (s === null ? null : `${plural(s, 'second')}${m !== null ? `, ${plural(m, 'model call')}` : ''}`);
const scoreWords = (c: RunCase) => (c.outcome?.checksTotal ? `${c.outcome.checksPassed ?? 0} of ${c.outcome.checksTotal} checks` : null);
const caseName = (c: RunCase) => c.ref ?? String(c.no);

/** An agent's reply as plain text: the words stay as the agent wrote them, the markdown markers go (bold and
 *  italic stars or underscores, heading hashes, rule lines such as "---", code ticks, trailing line-break spaces). */
export function plainReply(paragraphs: string[]): string[] {
  return paragraphs
    .map((p) =>
      p
        .split('\n')
        .filter((line) => !/^\s*([-*_])(\s*\1){2,}\s*$/.test(line))
        .map((line) =>
          line
            .replace(/^\s{0,3}#{1,6}\s+/, '')
            .replace(/(\*\*|__)(.+?)\1/g, '$2')
            .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1$2')
            .replace(/`([^`\n]+)`/g, '$1')
            .replace(/\s+$/, ''),
        )
        .join('\n')
        .trim(),
    )
    .filter(Boolean);
}

/** GET /api/runs/:id/cases/:caseId */
export function proofOf(store: Store, runId: string, caseId: string, zone?: string): { proof: Proof; compareWith: string | null } {
  const run = getRun(store, runId);
  const c = findCase(run, caseId);
  const company = companyOf(store, run);
  const w = words(store).proof;
  const sp = storedProof(c) ?? { none: true };
  const outcome = c.outcome!;
  const compareWith = latestOtherRun(store, run.id, caseId);
  const took = tookWords(outcome.tookSeconds, outcome.modelCalls);
  const proof: Proof = {
    runId: run.id,
    caseId: c.caseId,
    ref: c.ref,
    no: c.no,
    companyId: run.companyId,
    crumbs: runCrumbs(store, run, { label: runLabel(run, zone), to: `/runs/${run.id}` }),
    label: `Proof · Case ${caseName(c)}`,
    title: sp.title ?? c.checks,
    verdict: outcome.verdict,
    score: scoreWords(c),
    markedBy: sp.none ? null : (sp.markedBy ?? "Marked from the company's record"),
    facts: [...detailFacts(run, company), ...(took ? [{ label: 'Took', value: took }] : [])],
    runAgain: { companyId: run.companyId, caseIds: [c.caseId], agent: run.agent.kind === 'template' ? { kind: 'template', templateId: run.agent.templateId } : { kind: 'own' } },
    compareTo: compareAddress(run.id, compareWith, c.caseId),
    none: !!sp.none,
    ...(sp.none ? { noneText: sp.noneText ?? w.none } : {}),
    ...(sp.case ? { case: sp.case } : {}),
    source: { text: w.source, openLabel: w.openLabel, downloadLabel: w.downloadLabel, fileName: `proof-${run.id}-${caseName(c)}.json` },
  };
  if (sp.none) return { proof, compareWith };

  const calls: ProofCall[] = (sp.calls ?? []).map((x, i) => ({ no: i + 1, ...x }));
  const counts = {
    calls: calls.length,
    reads: calls.filter((x) => x.effect === 'Read').length,
    drafts: calls.filter((x) => x.effect === 'Draft').length,
    changes: calls.filter((x) => x.effect === 'Change').length,
  };
  const checks = sp.checks ?? { record: [], reply: [] };
  proof.did = {
    note: w.didNote,
    counts,
    chips: [plural(counts.calls, 'call'), plural(counts.reads, 'read'), plural(counts.drafts, 'draft'), plural(counts.changes, 'change')],
    calls,
    missing: checks.record.filter((k) => k.kind === 'tool_called' && !k.pass && k.tool).map((k) => k.tool!),
    missingLabel: w.missingLabel,
  };
  const systems = new Set(calls.map((x) => x.system));
  const total = company?.systemList?.length ?? company?.systems;
  const more = (sp.changed?.records?.length ?? 1) - 1;
  proof.changed = sp.changed?.record
    ? {
        note: w.changedNote,
        record: sp.changed.record,
        ...(more > 0 ? { records: sp.changed.records } : {}),
        ...(total
          ? {
              closing: `${more > 0 ? `${plural(more, 'more record')} changed too.` : 'Nothing else changed.'} ${systemsCalled(systems.size, total)}`,
            }
          : {}),
      }
    : { note: w.changedNote, nothing: w.nothing, ...(sp.changed?.nothingNote ? { nothingNote: sp.changed.nothingNote } : {}) };
  proof.said = plainReply(sp.said ?? []);
  const path = pathOf(store, run, company, calls, proof.did.missing, w.missingLabel, sp.changed?.record ? sp.changed.summary : w.nothing);
  if (path) proof.path = path;
  const all: ProofCheck[] = [...checks.record, ...checks.reply];
  proof.checks = {
    passedLine: outcome.verdict === 'fail' && all.length ? `${all.filter((k) => k.pass).length} of ${all.length} passed` : null,
    // A group with no checks is left out.
    groups: [
      { label: w.groups.record, checks: checks.record },
      { label: w.groups.reply, checks: checks.reply },
    ].filter((g) => g.checks.length > 0),
  };
  return { proof, compareWith };
}

/** "One system out of 18 was called.": the words of the closing line of screen 4, for any count. */
const systemsCalled = (called: number, total: number) =>
  `${NUMBER_WORDS[called] ?? called} system${called === 1 ? '' : 's'} out of ${total} ${called === 1 ? 'was' : 'were'} called.`;

/** The system an operation belongs to, as far as the data tells: from every call the company's runs recorded, then
 *  the operations the servicing system lists (run-script/operations.json). */
function systemOfOperation(store: Store, companyId: string): (operation: string) => string | undefined {
  const known = new Map<string, string>();
  for (const stored of store.runs.values()) {
    if (stored.companyId !== companyId) continue;
    for (const c of stored.cases) for (const call of storedProof(c)?.calls ?? []) known.set(call.operation, call.system);
  }
  const servicing = store.slot('runOperations', () => readSeed<{ order: string[] }>('run-script/operations.json').order).get();
  return (operation) => known.get(operation) ?? (servicing.includes(operation) ? 'servicing' : undefined);
}

/** The outcome of a call that simply went through: a read that was answered, a write that was applied. */
const PLAIN_OUTCOMES = new Set(['Answered', 'Applied']);

/** What the list under the map says of a call: its effect, and its outcome too where that is not the plain one. */
const callNote = (c: ProofCall) => (PLAIN_OUTCOMES.has(c.outcome) ? c.effect : `${c.effect}, ${c.outcome.toLowerCase()}`);

/** The map of the verdict panel: where the case went in the company, and where the checks expected it to go. */
function pathOf(
  store: Store,
  run: Run,
  company: Company | undefined,
  calls: ProofCall[],
  missing: string[],
  missingLabel: string,
  changed: string | undefined,
): ProofPath | undefined {
  const list = company?.systemList;
  if (!list?.length) return undefined;
  const has = (id: string) => list.some((s) => s.id === id);
  const systemOf = systemOfOperation(store, run.companyId);
  const stops: ProofPath['stops'] = [];
  const stop = (system: string) => {
    let s = stops.find((x) => x.system === system);
    if (!s) stops.push((s = { system, calls: [], missing: [] }));
    return s;
  };
  for (const c of calls) if (has(c.system)) stop(c.system).calls.push({ operation: c.operation, effect: c.effect, outcome: c.outcome, note: callNote(c) });
  const unplaced: string[] = [];
  for (const operation of missing) {
    const system = systemOf(operation);
    if (system && has(system)) stop(system).missing.push(operation);
    else unplaced.push(operation);
  }
  const doors = [...new Set(calls.map((c) => c.door))];
  const called = stops.filter((s) => s.calls.length).length;
  return {
    company: company?.name ?? run.companyName,
    systems: list.map((s) => {
      const at = stops.find((x) => x.system === s.id);
      return { id: s.id, operations: s.operations, called: at?.calls.length ?? 0, expected: at?.missing.length ?? 0 };
    }),
    door: doors.length === 1 ? doors[0] : null,
    stops,
    unplaced,
    missingLabel: missingLabel.replace(/:$/, ''),
    caption: [systemsCalled(called, list.length), changed].filter(Boolean).join(' '),
  };
}

/** GET /api/runs/:id/cases/:caseId/record */
export function recordOf(store: Store, runId: string, caseId: string): CaseRecord | null {
  const run = getRun(store, runId);
  const c = findCase(run, caseId);
  const sp = storedProof(c);
  if (!sp || sp.none) return null;
  return {
    runId: run.id,
    caseId: c.caseId,
    ref: c.ref,
    calls: (sp.calls ?? []).map((x, i) => ({ no: i + 1, ...x })),
    changes: c.outcome?.effects ?? [],
  };
}

/** GET /api/compare?a=&b=&case= (rule 4) */
export function compareOf(store: Store, aId: string, bId: string | undefined, caseId: string, zone?: string): Comparison {
  if (!caseId) throw new HttpError(400, 'Choose a case to compare.');
  const w = words(store);
  const ra = getRun(store, aId);
  const rb = bId ? getRun(store, bId) : undefined;
  if (rb && rb.id === ra.id) throw new HttpError(400, 'Choose two different runs.');
  const ca = findCase(ra, caseId);
  const cb = rb ? findCase(rb, caseId) : undefined;
  const ref = ca.ref;

  const side = (run: Run, c: RunCase, name: string): CompareSide => {
    const sp = storedProof(c);
    const doors = [...new Set((sp?.calls ?? []).map((x) => x.door))];
    const door = doors.length === 1 ? doors[0] : typeof run.extra?.door === 'string' ? run.extra.door : null;
    return {
      runId: run.id,
      name,
      agentLabel: run.agentLabel,
      agentMono: ownAgentFile(run),
      description: typeof run.extra?.description === 'string' ? run.extra.description : null,
      model: run.model || null,
      connection: door ? `Through ${door}` : null,
      took: c.outcome?.tookSeconds != null ? plural(c.outcome.tookSeconds, 'second') : null,
      verdict: c.outcome!.verdict,
      score: scoreWords(c),
      proofTo: `/runs/${run.id}/cases/${c.caseId}`,
      none: !sp || !!sp.none,
      ...(!sp || sp.none ? { noneText: sp?.noneText ?? w.proof.none } : {}),
    };
  };
  const a = side(ra, ca, 'Run A');
  const days = [...new Set([ra, rb].filter(Boolean).map((r) => runDay(r!, zone)))];
  const crumbs: Crumb[] = runCrumbs(store, ra, { label: `Compare runs of ${days.join(' and ')}` });
  const base: Comparison = {
    caseId,
    ref,
    crumbs,
    label: `Compare · Case ${caseName(ca)}`,
    title: w.compare.title,
    context: null,
    a,
    b: null,
    differs: null,
  };
  if (!rb || !cb) return { ...base, empty: w.compare.empty };

  const b = side(rb, cb, 'Run B');
  const company = companyOf(store, ra);
  const sentences: string[] = [];
  if (ra.companyId === rb.companyId) {
    const date = ra.companyDate && ra.companyDate === rb.companyDate ? `, company date ${ra.companyDate}` : '';
    sentences.push(`Both on ${companyWords(ra, company)}${date}.`);
  }
  if (builtWith(ra) && builtWith(ra) === builtWith(rb)) sentences.push(`Both built with ${builtWith(ra)}.`);
  const differsOf = (x: Run, y: Run) => {
    const d = x.extra?.differs as { from?: string; text?: string } | undefined;
    return d?.from && d.text && d.from === y.agentLabel ? d.text : null;
  };

  // A side with no true proof holds no data: its cells are empty (null), never "Not called" or "Nothing changed.".
  const pa = a.none ? undefined : storedProof(ca);
  const pb = b.none ? undefined : storedProof(cb);
  const callsA = pa?.calls ?? [];
  const callsB = pb?.calls ?? [];
  const cmp: Comparison = { ...base, b, context: sentences.join(' ') || null, differs: differsOf(rb, ra) ?? differsOf(ra, rb) };
  if (!pa && !pb) return cmp;

  const cell = (p: StoredProof | undefined, calls: Omit<ProofCall, 'no'>[], op: string) => {
    if (!p) return null;
    const of = calls.filter((x) => x.operation === op);
    if (!of.length) return w.compare.notCalled;
    return [...new Set(of.map((x) => `${x.effect}, ${x.outcome.toLowerCase()}`))].join('; ');
  };
  const order = operationOrder(store, [...callsA, ...callsB].map((x) => x.operation));
  const systems = [...new Set([...callsA, ...callsB].map((x) => x.system))];
  cmp.did = {
    note: [w.compare.didNote, systems.length === 1 ? `All calls on the ${systems[0]} system.` : '', w.compare.cellsNote].filter(Boolean).join(' '),
    rows: order.map((op) => {
      const x = cell(pa, callsA, op);
      const y = cell(pb, callsB, op);
      // A row differs only when both sides hold data.
      return { operation: op, a: x, b: y, differs: x !== null && y !== null && x !== y };
    }),
  };
  const changedSide = (p: StoredProof | undefined) =>
    !p ? null : p.changed?.record ? { text: p.changed.summary ?? w.compare.nothing, changed: true } : { text: w.compare.nothing, changed: false };
  cmp.changed = { a: changedSide(pa), b: changedSide(pb) };
  const groupsA = pa?.checks ?? { record: [], reply: [] };
  const groupsB = pb?.checks ?? { record: [], reply: [] };
  const rows = (xs: ProofCheck[], ys: ProofCheck[]) => {
    const texts = [...new Set([...xs.map((k) => k.text), ...ys.map((k) => k.text)])];
    return texts.map((text) => ({ text, a: xs.find((k) => k.text === text)?.pass ?? null, b: ys.find((k) => k.text === text)?.pass ?? null }));
  };
  // A group with no checks on either side is left out.
  cmp.checks = [
    { label: w.proof.groups.record, rows: rows(groupsA.record, groupsB.record) },
    { label: w.proof.groups.reply, rows: rows(groupsA.reply, groupsB.reply) },
  ].filter((g) => g.rows.length > 0);
  cmp.said = {
    a: pa ? { label: `Run A · ${ra.agentLabel}`, paragraphs: plainReply(pa.said ?? []) } : null,
    b: pb ? { label: `Run B · ${rb.agentLabel}`, paragraphs: plainReply(pb.said ?? []) } : null,
  };
  return cmp;
}

/** Operations in the order the system lists them (server/data/run-script/operations.json), then any other in order seen. */
function operationOrder(store: Store, ops: string[]): string[] {
  const known = store.slot('runOperations', () => readSeed<{ order: string[] }>('run-script/operations.json').order).get();
  const seen = [...new Set(ops)];
  return [...known.filter((o) => seen.includes(o)), ...seen.filter((o) => !known.includes(o))];
}
