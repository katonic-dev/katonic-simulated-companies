// The run engine. Owned by builder B1 (then B2) from now on; the contract below (lead) stays: holdAt for tests,
// firstOwnRun for the script, effects applied when a case finishes, the id scheme of shared/ids.ts.
//
// A new run is scripted in full when it starts (script.ts) and then revealed over time: case 1 runs for STEP ms,
// then case 2, and so on. Statuses are worked out on every read, so nothing runs in the background. A seeded run
// (server/data/runs/*.json) is finished (ruling 2) and shown as stored.
//
// Effects: when a case finishes, its outcome.effects change the company's records (server/records.ts). Nothing
// runs in the background, so settleRuns(store) applies every case that has finished since the last call, in the
// order they finished; every route that reads records or runs calls it first. Seeded runs apply theirs, in the
// order of their createdAt, when the store is created or reset.
//
// A real run (server/real, real mode only) has no plan: the executor writes each case into the store as it ends, and it
// is shown as stored. Its changes are in the running company itself, so settleRuns has nothing to apply for it.
//
// Hold (ruling 2): POST /api/runs { holdAt: n } holds a new run when n cases are done; case n+1 stays "running"
// until the run is stopped. Accepted only when the server runs under the tests (SICAYA_TEST_HOLDS=1, set by
// playwright.config.ts); otherwise 400.

import type { AgentRef, CaseDef, CaseResult, CaseResults, Company, OwnCaseResult, Run, RunCase, RunStatus } from '../../shared/types';
import { HttpError } from '../context';
import { checkRealRun, playRealRun, realRunWords, stopRealRun } from '../real/executor';
import { isReal } from '../real/mode';
import { liveCompany } from '../real/supervisor';
import { applyEffects } from '../records';
import type { Store } from '../store';
import { caseSet, scriptCase, scriptRun } from './script';

export const STEP_MS = Number(process.env.SICAYA_RUN_STEP_MS ?? 700);
/** The most runs per case a run may ask for. Screen 3 offers only 1. */
export const MAX_RUNS_PER_CASE = 1;
/** holdAt is accepted only under the tests. */
export const TEST_HOLDS = process.env.SICAYA_TEST_HOLDS === '1';
const REACH = ['hand', 'kit', 'address'];

/** A run as kept in the store. `plan` is set on runs started through the API. */
export type StoredRun = Omit<Run, 'counts' | 'status' | 'seeded'> & {
  status?: RunStatus;
  plan?: { startedAt: number; stepMs: number; stoppedAt?: number; holdAt?: number };
  seeded?: boolean;
  /** Order of creation, to break ties of createdAt (newest first). */
  seq?: number;
  /** Indexes of the cases whose effects have been applied to the company's records. */
  applied?: number[];
};

export interface StartRunBody {
  companyId?: unknown;
  caseIds?: unknown;
  agent?: unknown;
  runsPerCase?: unknown;
  reach?: unknown;
  holdAt?: unknown;
  againOf?: unknown;
}

let counter = 0;

/** The time of the last "Reset to starting data" of each company (POST /api/companies/:id/reset). */
function resets(store: Store) {
  return store.slot('companyResets', () => new Map<string, string>());
}

/**
 * "Reset to starting data" (the route settles the runs first, then puts the records back, then calls this). A run of
 * the company still playing is stopped here, as POST /runs/:id/stop does, with extra.stoppedBy "reset" so the run
 * page can say why; no case of it changes a record after the reset. Its cases that ended up to now count as applied:
 * their effects were settled before the reset (or are wiped by it), never applied after it.
 */
export function markCompanyReset(store: Store, companyId: string, now = Date.now()) {
  resets(store).get().set(companyId, new Date(now).toISOString());
  for (const run of store.runs.values()) {
    if (run.companyId !== companyId || !run.plan || viewRun(run, now).status !== 'running') continue;
    run.plan.stoppedAt = now;
    run.extra = { ...(run.extra ?? {}), stoppedBy: 'reset' };
    const view = viewRun(run, now);
    const applied = new Set(run.applied ?? []);
    view.cases.forEach((c, i) => {
      if (c.status === 'pass' || c.status === 'fail' || c.status === 'none') applied.add(i);
    });
    run.applied = [...applied].sort((a, b) => a - b);
  }
}

/** Runs of your own agent on a company, started (not seeded) since its last reset, newest first. */
export function ownRunsSinceReset(store: Store, companyId: string, now = Date.now()): Run[] {
  const since = resets(store).get().get(companyId) ?? '';
  return listRuns(store, now).filter((r) => r.companyId === companyId && r.agent.kind === 'own' && !r.seeded && r.createdAt >= since);
}

const pad = (n: number) => String(n).padStart(2, '0');
/** The server's local calendar day (yyyy-mm-dd) and clock (hh:mm) at a time: what a run started then is dated by. */
export function localDay(now: number): { day: string; time: string } {
  const d = new Date(now);
  return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

function newRunId(store: Store, now: number): string {
  const { day } = localDay(now);
  const head = `run-${day}-`;
  // One past the highest number of the day, and never less than one past how many runs the day has. Where old runs are
  // dropped (a hosted copy, server/limits.ts) counting alone would give a number again that a dropped run had, and an
  // old link, or the mark "changed by run ..." on a record, would then point at another run. The newest run is never
  // the one dropped, so the highest number of the day is always still there.
  let n = 1;
  let highest = 0;
  for (const id of store.runs.keys()) {
    if (!id.startsWith(head)) continue;
    n++;
    const tail = id.slice(head.length);
    if (/^[0-9]{1,9}$/.test(tail)) highest = Math.max(highest, Number(tail));
  }
  n = Math.max(n, highest + 1);
  while (store.runs.has(`${head}${n}`)) n++;
  return `${head}${n}`;
}

export function startRun(store: Store, body: StartRunBody, now = Date.now()): StoredRun {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new HttpError(400, 'Choose a company.');
  if (typeof body.companyId !== 'string' || !body.companyId) throw new HttpError(400, 'Choose a company.');
  const company = store.companies.get(body.companyId);
  if (!company) throw new HttpError(404, 'There is no such company.');
  if (liveCompany(store, company).status !== 'running') throw new HttpError(409, 'Start the company first.');
  const sent = body.agent as AgentRef | undefined;
  if (!sent || (sent.kind !== 'own' && sent.kind !== 'template')) throw new HttpError(400, 'Choose an agent.');
  // An own agent never carries a templateId, whatever was sent.
  const agent: AgentRef = sent.kind === 'template' ? { kind: 'template', templateId: sent.templateId } : { kind: 'own' };
  if (agent.kind === 'template' && typeof agent.templateId !== 'string') throw new HttpError(400, 'Choose a template.');
  if (agent.kind === 'template') {
    const template = store.templates.get(agent.templateId!);
    if (!template) throw new HttpError(400, 'There is no such template.');
    if (template.companyId !== company.id && template.companyId !== company.startsFrom) {
      throw new HttpError(400, 'This template is not built for this company.');
    }
  }
  const runsPerCase = body.runsPerCase === undefined ? 1 : body.runsPerCase;
  if (typeof runsPerCase !== 'number' || !Number.isInteger(runsPerCase) || runsPerCase < 1 || runsPerCase > MAX_RUNS_PER_CASE) {
    throw new HttpError(
      400,
      MAX_RUNS_PER_CASE === 1 ? 'Each case runs once in this demo build.' : `Runs per case must be a whole number from 1 to ${MAX_RUNS_PER_CASE}.`,
    );
  }
  if (body.reach !== undefined && (typeof body.reach !== 'string' || !REACH.includes(body.reach))) {
    throw new HttpError(400, 'Choose how a case reaches your agent.');
  }
  if (!Array.isArray(body.caseIds) || body.caseIds.length === 0) throw new HttpError(400, 'Choose at least one case.');
  if (new Set(body.caseIds as unknown[]).size !== body.caseIds.length) throw new HttpError(400, 'Choose each case only once.');
  const all = company.cases ?? [];
  if (all.length === 0) throw new HttpError(400, 'This demo build holds no cases for this company yet.');
  const cases = (body.caseIds as unknown[]).map((id) => {
    const c = all.find((x) => x.id === id);
    if (!c) throw new HttpError(400, `There is no case ${String(id)} in this company.`);
    return c;
  });
  let holdAt: number | undefined;
  if (body.holdAt !== undefined) {
    if (!TEST_HOLDS) throw new HttpError(400, 'A hold is only for the tests.');
    if (typeof body.holdAt !== 'number' || !Number.isInteger(body.holdAt) || body.holdAt < 0 || body.holdAt >= cases.length) {
      throw new HttpError(400, 'A hold must be a whole number of cases, fewer than the cases of the run.');
    }
    holdAt = body.holdAt;
  }
  if (isReal(store, company.id)) return startRealRun(store, liveCompany(store, company), cases, agent, body.reach, now);

  const priorRuns = listRuns(store, now);
  // Run again from the proof of an earlier run of your own agent on this company (the failed run that ships with the
  // demo, say) means the agent was changed since: it plays the changed agent, never the first run again.
  const prior = typeof body.againOf === 'string' ? store.runs.get(body.againOf) : undefined;
  const again = !!prior && prior.agent.kind === 'own' && prior.companyId === company.id;
  const firstOwnRun = agent.kind === 'own' && !again && ownRunsSinceReset(store, company.id, now).length === 0;
  const input = { company, cases, agent, priorRuns, firstOwnRun, templates: store.templates };
  const meta = scriptRun(input);
  const runCases: RunCase[] = cases.map((caseDef, i) => ({
    caseId: caseDef.id,
    no: i + 1,
    ref: caseDef.ref,
    checks: caseDef.checks,
    status: 'waiting',
    outcome: scriptCase({ ...input, caseDef, no: i + 1 }),
  }));
  const seq = ++counter;
  const id = newRunId(store, now);
  const extra = { ...(meta.extra ?? {}), ...(body.reach === undefined ? {} : { reach: body.reach as string }), ...localDay(now) };
  const run: StoredRun = {
    ...meta,
    extra,
    id,
    companyId: company.id,
    companyName: company.name,
    agent,
    runsPerCase,
    createdAt: new Date(now).toISOString(),
    cases: runCases,
    plan: { startedAt: now, stepMs: STEP_MS, ...(holdAt !== undefined ? { holdAt } : {}) },
    seq,
  };
  store.runs.set(id, run);
  return run;
}

/** A run that is really executed. Everything startRun checks for any run holds already. */
function startRealRun(store: Store, company: Company, cases: CaseDef[], agent: AgentRef, reach: unknown, now: number): StoredRun {
  checkRealRun(company, cases, agent, reach);
  const { extra, ...words } = realRunWords();
  const set = caseSet(cases);
  const setName = set ? store.templates.get(set)?.name : undefined;
  const run: StoredRun = {
    ...words,
    title: setName ? `${setName} cases` : 'Cases',
    companyDate: company.companyDate,
    extra: { ...extra, ...(set ? { set } : {}), ...localDay(now) },
    id: newRunId(store, now),
    companyId: company.id,
    companyName: company.name,
    agent,
    runsPerCase: 1,
    createdAt: new Date(now).toISOString(),
    real: true,
    status: 'running',
    cases: cases.map((c, i) => ({ caseId: c.id, no: i + 1, ref: c.ref, checks: c.checks, status: 'waiting' })),
    seq: ++counter,
  };
  store.runs.set(run.id, run);
  playRealRun(store, run);
  return run;
}

export function stopRun(store: Store, id: string, now = Date.now()): StoredRun {
  const run = store.runs.get(id);
  if (!run) throw new HttpError(404, 'There is no such run.');
  settleRuns(store, now);
  if (viewRun(run, now).status !== 'running') return run;
  if (run.real) stopRealRun(run);
  else if (run.plan) run.plan.stoppedAt = now;
  else {
    // A seeded run stored part way (none should be, ruling 2): stop it on the store copy; POST /api/reset brings the seed back.
    run.status = 'stopped';
    run.cases = run.cases.map((c) => (c.status === 'running' || c.status === 'waiting' ? { ...c, status: 'stopped' } : c));
  }
  return run;
}

/** Time into a planned run, held and stopped as asked. */
function elapsed(plan: NonNullable<StoredRun['plan']>, now: number): number {
  const t = (plan.stoppedAt ?? now) - plan.startedAt;
  return plan.holdAt === undefined ? t : Math.min(t, plan.holdAt * plan.stepMs);
}

/**
 * Until when the view of a run still changes with the clock; 0 when it no longer does (no plan, or stopped). From
 * that moment on viewRun(run, now) gives the same answer at every later `now`.
 */
export function movesUntil(run: StoredRun): number {
  const plan = run.plan;
  if (!plan || plan.stoppedAt !== undefined) return 0;
  const steps = plan.holdAt === undefined ? run.cases.length : Math.min(plan.holdAt, run.cases.length);
  return plan.startedAt + steps * plan.stepMs;
}

/** The run as it stands at `now`. */
export function viewRun(run: StoredRun, now = Date.now()): Run {
  let cases: RunCase[];
  let status: RunStatus;
  if (run.plan) {
    const { stepMs, stoppedAt } = run.plan;
    const t = elapsed(run.plan, now);
    cases = run.cases.map((c, i) => {
      const start = i * stepMs;
      const end = start + stepMs;
      if (t >= end) return { ...c, status: c.outcome!.verdict };
      const { outcome: _hidden, ...rest } = c;
      if (stoppedAt !== undefined) return { ...rest, status: 'stopped' };
      return { ...rest, status: t >= start ? 'running' : 'waiting' };
    });
    const finished = t >= run.cases.length * stepMs;
    status = finished ? 'done' : stoppedAt !== undefined ? 'stopped' : 'running';
  } else {
    cases = run.cases;
    status = run.status ?? (cases.some((c) => c.status === 'running' || c.status === 'waiting') ? 'running' : 'done');
  }
  const { plan: _plan, seeded, seq: _seq, applied: _applied, _source: _src, ...rest } = run as StoredRun & { _source?: string };
  const count = (s: RunCase['status']) => cases.filter((c) => c.status === s).length;
  const passed = count('pass');
  const failed = count('fail');
  const noResult = count('none');
  return {
    ...rest,
    status,
    seeded: seeded === true,
    cases,
    counts: {
      done: passed + failed + noResult,
      passed,
      failed,
      running: count('running'),
      waiting: count('waiting'),
      total: cases.length,
      noResult,
    },
  };
}

/** Every run, newest first (by createdAt, then by order of creation). */
export function listRuns(store: Store, now = Date.now()): Run[] {
  return [...store.runs.values()]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : (b.seq ?? 0) - (a.seq ?? 0)))
    .map((r) => viewRun(r, now));
}

/**
 * Apply the effects of every case that has finished and is not applied yet, in the order the cases finished.
 * Call it before reading records or runs. Cheap when nothing is new.
 */
export function settleRuns(store: Store, now = Date.now()) {
  const due: { at: number; seq: number; run: StoredRun; i: number }[] = [];
  for (const run of store.runs.values()) {
    if (run.real) continue;
    const view = viewRun(run, now);
    const base = run.plan ? run.plan.startedAt : Date.parse(run.createdAt);
    view.cases.forEach((c, i) => {
      if ((c.status === 'pass' || c.status === 'fail' || c.status === 'none') && !(run.applied ?? []).includes(i)) {
        due.push({ at: run.plan ? base + (i + 1) * run.plan.stepMs : base + i, seq: run.seq ?? 0, run, i });
      }
    });
  }
  due.sort((a, b) => a.at - b.at || a.seq - b.seq || a.i - b.i);
  for (const d of due) {
    (d.run.applied ??= []).push(d.i);
    const c = d.run.cases[d.i];
    const effects = c.outcome?.effects;
    if (effects?.length && store.companies.has(d.run.companyId)) {
      applyEffects(store, d.run.companyId, effects, { runId: d.run.id, caseId: c.caseId, at: new Date(d.at).toISOString() });
    }
  }
}

/** Rule 4: the most recent other finished run (status done) of the same company that holds this case finished. */
export function latestOtherRun(store: Store, runId: string, caseId: string, now = Date.now()): string | null {
  const run = store.runs.get(runId);
  if (!run) return null;
  const other = listRuns(store, now).find(
    (r) => r.id !== runId && r.companyId === run.companyId && r.status === 'done' && r.cases.some((c) => c.caseId === caseId && (c.status === 'pass' || c.status === 'fail')),
  );
  return other?.id ?? null;
}

/** GET /api/companies/:id/case-results?set= (shared/types/runs.ts CaseResults). */
export function caseResults(store: Store, companyId: string, set: string, now = Date.now()): CaseResults {
  const company = store.companies.get(companyId);
  const inSet = new Set((company?.cases ?? []).filter((c) => c.set === set).map((c) => c.id));
  const finished = (s: string) => s === 'pass' || s === 'fail';
  // The template's result per case: the latest finished verdict of the case across every finished template run of
  // the set (as the own column takes it), so a run of a few cases never hides the earlier results of the others.
  // A run whose cases all ended with no result is no result, never a failed run: it gives no verdict.
  const tRuns = listRuns(store, now).filter(
    (r) => r.companyId === companyId && r.status === 'done' && r.agent.kind === 'template' && r.agent.templateId === set,
  );
  const cases: Record<string, CaseResult> = {};
  const ranWithNoResult = new Set<string>();
  for (const r of tRuns) {
    for (const c of r.cases) {
      if (finished(c.status)) cases[c.caseId] ??= { verdict: c.status as CaseResult['verdict'], runId: r.id };
      else ranWithNoResult.add(c.caseId);
    }
  }
  // The run the result line speaks of (agent, model, runs per case, and See a proof): the latest one with a verdict.
  const tRun = tRuns.find((r) => r.cases.some((c) => finished(c.status)));
  let template: CaseResults['template'] = null;
  if (tRun) {
    const verdicts = Object.values(cases);
    template = {
      runId: tRun.id,
      templateId: set,
      agentLabel: tRun.agentLabel,
      model: tRun.model,
      ranOn: tRun.ranOn,
      runsPerCase: tRun.runsPerCase,
      passed: verdicts.filter((v) => v.verdict === 'pass').length,
      total: verdicts.length,
      // Cases a template run ran that no template run gave a verdict.
      noResult: [...ranWithNoResult].filter((id) => !cases[id]).length,
      cases,
    };
  }
  const own: Record<string, OwnCaseResult> = {};
  for (const r of ownRunsSinceReset(store, companyId, now)) {
    for (const c of r.cases) {
      // A case of a real run that ended with no result was run, so it is the latest result as well. Only while the
      // company runs for real: with the switch off this answer is as it always was.
      const ended = finished(c.status) || (r.real && c.status === 'none' && isReal(store, companyId));
      if (inSet.has(c.caseId) && ended && !own[c.caseId]) own[c.caseId] = { verdict: c.status as OwnCaseResult['verdict'], runId: r.id };
    }
  }
  return { template, own: { cases: own } };
}
