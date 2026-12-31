// Real runs of your own agent on a running company, one case at a time (server/runs/engine.ts starts and stops them):
//   the company back to its starting data and marked, the case sent to the agent by a worker of its own
//   (real/worker/case_worker.py), the worker's calls and marks and the company's changes made into a proof.
//
// The run in the store is the only record of how far it is: every step is written there and saved, and viewRun serves
// it as it stands. One run at a time per company: the company has one mark and one list of calls.
// State lives on globalThis, as the supervisor's does. Nothing a worker says is stored before the keys are taken out.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { AgentRef, CaseDef, CaseOutcome, Company, RunCase } from '../../shared/types';
import { HttpError } from '../context';
import type { StoredRun } from '../runs/engine';
import type { Store } from '../store';
import { ownAgent, readTests, realSet, testsFile, workerBasics, type CaseTest } from './cases';
import { modelSettings, redact, workerSettings } from './config';
import { InsurerError } from './insurer';
import { judgedOutcome, noOutcome, noVerdictWords, type CaseWords, type Look, type WorkerLine } from './proof';
import { dropLiveRecords, noteCase, startingRecords } from './records';
import { endTree, resetProgram, supervisorOf, type Supervisor } from './supervisor';

/** The longest a case may take, each try. */
const CASE_LIMIT_MS = 180_000;
const LOOK_EVERY_MS = 250;

interface Live {
  run: StoredRun;
  stop: AbortController;
  /** Resolves when no worker of the run is left. */
  ended: Promise<void>;
}

interface Kept {
  live: Map<string, Live>;
  /** Companies on their way back to their starting data. */
  resetting: Set<string>;
}

const g = globalThis as typeof globalThis & { __sicayaRealRuns?: Kept };
const kept = (g.__sicayaRealRuns ??= { live: new Map(), resetting: new Set() });

/* ---------- Start ---------- */

/** Throws one plain sentence when a real company does not take this run. The engine has checked the rest. */
export function checkRealRun(company: Company, cases: CaseDef[], agent: AgentRef, reach: unknown): void {
  if (agent.kind === 'template') throw new HttpError(409, 'A template run is not available yet for a company running on this computer.');
  if (reach !== undefined && reach !== 'kit') throw new HttpError(409, 'This way for a case to reach your agent is not available yet for a company running on this computer.');
  if (!cases.every((c) => realSet(company.id, c.set))) throw new HttpError(409, 'These cases are not available yet for a company running on this computer.');
  if (kept.resetting.has(company.id)) throw new HttpError(409, 'The company is being reset. Try again in a moment.');
  if (kept.live.has(company.id)) throw new HttpError(409, 'Another run is using this company. Wait for it to end, or stop it.');
  const { missing } = modelSettings();
  if (!ownAgent().stub && missing.length > 0) {
    throw new HttpError(409, `Your agent has no model to use. Set ${new Intl.ListFormat('en-GB').format(missing)}, then start the app again.`);
  }
}

/** The words of a real run. The agent, its model and what it is built with are told by the environment, or left out. */
export function realRunWords(): { agentLabel: string; ranOn: string; model: string; extra: Record<string, unknown> } {
  const builtWith = process.env.SICAYA_AGENT_BUILT_WITH?.trim();
  return {
    agentLabel: process.env.SICAYA_AGENT_LABEL?.trim() || 'Your agent',
    ranOn: 'This computer',
    model: ownAgent().stub ? '' : (modelSettings().env.MODEL_NAME ?? ''),
    extra: { reach: 'kit', ...(builtWith ? { builtWith } : {}) },
  };
}

/** Plays a run just put in the store. Answers at once. */
export function playRealRun(store: Store, run: StoredRun): void {
  const stop = new AbortController();
  const live: Live = { run, stop, ended: Promise.resolve() };
  kept.live.set(run.companyId, live);
  live.ended = play(store, run, stop.signal)
    .catch((err: unknown) => {
      // Never the error itself: it could hold what a worker was given.
      console.error(`A real run ended on an error of the app (${err instanceof Error ? err.name : 'unknown'}).`);
      if (!stop.signal.aborted) {
        markStopped(run);
        store.save?.();
      }
    })
    .finally(() => kept.live.delete(run.companyId));
}

/* ---------- Stop ---------- */

/** The cases not ended yet, and the run, are stopped. Also for a run found still running when the app starts. */
export function markStopped(run: StoredRun): void {
  run.cases = run.cases.map((c) => {
    if (c.status !== 'running' && c.status !== 'waiting') return c;
    const { note: _note, ...rest } = c;
    return { ...rest, status: 'stopped' };
  });
  run.status = 'stopped';
}

/** Marks a real run stopped now and ends its worker. realRunEnded tells when the worker is gone. */
export function stopRealRun(run: StoredRun): void {
  markStopped(run);
  const live = kept.live.get(run.companyId);
  if (live?.run.id === run.id) live.stop.abort();
}

/** Resolves when the run that was live on the company, if any, has left no worker behind. */
export async function realRunEnded(companyId: string): Promise<void> {
  await kept.live.get(companyId)?.ended;
}

/** A real company back to its starting data: its live run is stopped first, and no run starts before it is done. */
export async function resetRealCompany(companyId: string): Promise<void> {
  kept.resetting.add(companyId);
  try {
    const live = kept.live.get(companyId);
    if (live && !live.stop.signal.aborted) {
      live.run.extra = { ...(live.run.extra ?? {}), stoppedBy: 'reset' };
      stopRealRun(live.run);
    }
    await live?.ended;
    await resetProgram(companyId);
    dropLiveRecords(companyId);
  } finally {
    kept.resetting.delete(companyId);
  }
}

/* ---------- One run ---------- */

async function play(store: Store, run: StoredRun, stop: AbortSignal): Promise<void> {
  const company = store.companies.get(run.companyId);
  const setOf = new Map((company?.cases ?? []).map((c) => [c.id, c.set]));
  const supervisor = supervisorOf(run.companyId);
  const looking = lookOf(store, run.companyId);
  const tests = new Map<string, Map<string, CaseTest> | undefined>();
  for (let i = 0; i < run.cases.length; i++) {
    if (stop.aborted) return;
    const set = setOf.get(run.cases[i].caseId)!;
    const step = (change: Partial<RunCase>) => {
      const { note: _note, ...rest } = run.cases[i];
      run.cases[i] = { ...rest, ...change };
      store.save?.();
    };
    step({ status: 'running' });
    if (!tests.has(set)) tests.set(set, await readTests(run.companyId, set).catch(() => undefined));
    if (stop.aborted) return;
    const outcome = await playCase(supervisor, run, run.cases[i].caseId, set, tests.get(set), await looking, stop, (note) => step(note ? { note } : {}));
    // The stop has marked the cases already.
    if (stop.aborted) return;
    step({ status: outcome.verdict, outcome });
    // A case can end without a verdict because the company has gone. The run then ends here.
    if (outcome.verdict === 'none' && !(await answers(supervisor))) {
      if (stop.aborted) return;
      if (i < run.cases.length - 1) markStopped(run);
      else run.status = 'done';
      store.save?.();
      return;
    }
  }
  if (stop.aborted) return;
  run.status = 'done';
  store.save?.();
}

const answers = async (s: Supervisor) => s.running && (await s.insurer.health(5_000).then((h) => h.status === 'ok', () => false));

/** What the proof needs beside the changes. Without the starting data a record is shown without its name. */
async function lookOf(store: Store, companyId: string): Promise<Look> {
  const start = await startingRecords(store, companyId).catch(() => new Map() as Awaited<ReturnType<typeof startingRecords>>);
  const sets = new Map([...start].flatMap(([system, list]) => list.map((s) => [s.id, { system, ...s }] as const)));
  return {
    systemOf: (set) => sets.get(set)?.system,
    nameOf(set, recordId) {
      const s = sets.get(set);
      const name = s?.records.find((r) => String(r[s.idField]) === recordId)?.name;
      return typeof name === 'string' ? name : undefined;
    },
  };
}

const COMPANY_GONE = 'The company stopped answering during this case.';

async function playCase(
  supervisor: Supervisor,
  run: StoredRun,
  caseId: string,
  set: string,
  tests: Map<string, CaseTest> | undefined,
  look: Look,
  stop: AbortSignal,
  /** What the case waits for; nothing when it goes on. */
  say: (note?: string) => void,
): Promise<CaseOutcome> {
  const clean = <T,>(value: T): T => cleaned(value, supervisor.key);
  const offered = realSet(run.companyId, set);
  const test = tests?.get(caseId);
  if (!offered || !test) return noOutcome(tests ? 'The cases file holds no test for this case.' : 'The cases file could not be read.');
  const words: CaseWords = { id: caseId, askedLabel: offered.askedLabel, test };
  const { insurer } = supervisor;
  const { rateWaitSeconds, rateRetries } = workerSettings();

  for (let tries = 1; ; tries++) {
    try {
      await insurer.reset();
      await insurer.mark();
    } catch (err) {
      if (!(err instanceof InsurerError)) throw err;
      return noOutcome(COMPANY_GONE, words);
    }
    if (stop.aborted) return noOutcome('Stopped.', words);

    const end = await work(supervisor, set, offered.system, test.n, stop);
    const line = clean(end.line);

    // Before anything else touches the company. Also after a stop, so that Look inside can still tell who changed what.
    let changes;
    try {
      changes = await insurer.changes(true);
      noteCase(run.companyId, { runId: run.id, caseId, at: new Date().toISOString() }, await insurer.changes());
    } catch (err) {
      if (!(err instanceof InsurerError)) throw err;
      return noOutcome(COMPANY_GONE, words, line);
    }

    if (!line) return noOutcome(end.why === 'gone' ? COMPANY_GONE : NO_LINE[end.why ?? 'silent'], words);
    if (line.verdict === 'pass' || line.verdict === 'fail') return judgedOutcome(line, clean(changes), words, look);
    if (!line.rate_limit || tries > rateRetries) return noOutcome(noVerdictWords(line, tries), words, line);

    say(`The model is over its rate limit. Waiting ${rateWaitSeconds} ${rateWaitSeconds === 1 ? 'second' : 'seconds'}, then try ${tries + 1} of ${rateRetries + 1}.`);
    await pause(rateWaitSeconds * 1000, supervisor, stop);
    if (stop.aborted) return noOutcome('Stopped.', words);
    if (!supervisor.running) return noOutcome(COMPANY_GONE, words, line);
    say();
  }
}

/** The keys taken out of every text of a value, the names of its fields too. */
function cleaned<T>(value: T, companyKey: string): T {
  const go = (v: unknown): unknown => {
    if (typeof v === 'string') return redact(v, [companyKey]);
    if (Array.isArray(v)) return v.map(go);
    if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [redact(k, [companyKey]), go(x)]));
    return v;
  };
  return go(value) as T;
}

/** Waits, but no longer than the run or the company lasts. */
function pause(ms: number, supervisor: Supervisor, stop: AbortSignal): Promise<void> {
  const until = Date.now() + ms;
  return new Promise((done) => {
    const look = () => {
      const left = until - Date.now();
      if (left <= 0 || stop.aborted || !supervisor.running) return done();
      setTimeout(look, Math.min(left, LOOK_EVERY_MS));
    };
    look();
  });
}

/* ---------- One worker ---------- */

type NoLine = 'late' | 'stopped' | 'gone' | 'unopened' | 'silent';

const NO_LINE: Record<Exclude<NoLine, 'gone'>, string> = {
  late: `The agent gave no answer within ${CASE_LIMIT_MS / 60_000} minutes.`,
  stopped: 'Stopped.',
  unopened: 'The Python that runs your agent did not open.',
  silent: 'The program that runs your agent ended without an answer.',
};

/** Runs one try of a case. Resolves when its worker has ended: with its line, or with why there is none. */
function work(supervisor: Supervisor, set: string, system: string, n: number, stop: AbortSignal): Promise<{ line?: WorkerLine; why?: NoLine }> {
  const { python, dir } = workerSettings();
  const agent = ownAgent();
  return new Promise((done) => {
    const child = spawn(
      python,
      [
        path.join(dir, 'case_worker.py'), '--tests', testsFile(supervisor.cfg.id, set), '--test', String(n), '--agent', agent.spec,
        '--company', supervisor.cfg.base, '--systems', system, '--end-with-app',
      ],
      {
        cwd: os.tmpdir(),
        // A list by name, never a copy of the app's environment. The stub agent calls no model and is given none.
        env: { ...workerBasics(), ...(agent.stub ? {} : modelSettings().env), SICAYA_COMPANY_KEY: supervisor.key },
        // Its standard error can hold anything an agent prints, a key too, so nobody reads it.
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      },
    );
    let why: NoLine | undefined;
    const end = (reason: NoLine) => {
      if (why) return;
      why = reason;
      if (child.pid) void endTree(child.pid);
    };
    const onStop = () => end('stopped');
    const late = setTimeout(() => end('late'), CASE_LIMIT_MS);
    const watch = setInterval(() => !supervisor.running && end('gone'), LOOK_EVERY_MS);
    stop.addEventListener('abort', onStop, { once: true });

    const parts: Buffer[] = [];
    child.stdin.on('error', () => {});
    child.stdout.on('data', (part: Buffer) => parts.push(part));
    child.on('error', () => (why ??= 'unopened'));
    child.on('close', () => {
      clearTimeout(late);
      clearInterval(watch);
      stop.removeEventListener('abort', onStop);
      if (why) return done({ why });
      try {
        done({ line: JSON.parse(Buffer.concat(parts).toString('utf8')) as WorkerLine });
      } catch {
        done({ why: 'silent' });
      }
    });
  });
}
