// THE SCRIPT OF RUNS. Owned by builder B1 (then B2).
// The run engine (engine.ts) calls these two functions when a run starts, and plays the results out over a few
// seconds. Nothing here touches the store: return values only.
//
// Rule 5 (design/build/rulings.md): a template run repeats the template's seeded results; the first run of your
// own agent on a company (input.firstOwnRun, worked out by the engine, back to true after a reset) repeats the
// naive agent's results; a later run of your own agent repeats the ported agent's.
//   - The seeded runs (server/data/runs/*.json) hold the drawn cases: the template run all 11 Broker Query cases
//     (BQ-7606 with its proof, screen 4), the naive and the ported run BQ-7606 (screens 5 and 6).
//   - Ruling 6: the real results of both agents on the other Broker Query cases are in server/data/run-script/
//     naive.json and ported.json (tools/seed-runs.ts, from sicaya-own-agent-proof). A new own run
//     takes a case from the seeded run first, then from that file.
//   - A case no seeded run and no script file holds: no verdict (verdict 'none', status "No result", counted
//     neither passed nor failed), every number empty (null), proof `none` ("This demo build holds no proof for
//     this case yet."). No verdict and no number is made up.
// Words of a run: the seeded run's (agent, ran on, model, built with ...) only when that run or its script file
// holds at least one of the run's cases; else "Your agent" or "<template>, a template" with nothing taken from
// another agent. The title from its cases' set ("Broker Query cases"), else "Cases".

import type { AgentRef, CaseDef, CaseOutcome, Company, Run, Template } from '../../shared/types';
import { SEEDED_RUNS } from '../../shared/ids';
import { readSeedIfExists } from '../data';

export interface RunScriptInput {
  company: Company;
  cases: CaseDef[];
  agent: AgentRef;
  /** Every run already in the store (seeded and started), newest first. */
  priorRuns: Run[];
  /** True when this is a run of your own agent and none has been started on this company since its last reset. */
  firstOwnRun: boolean;
  /** The templates of the store, to name a case set (optional: older callers do not pass it). */
  templates?: Map<string, Template>;
}

/** The words of a run: its header and facts strip. */
export interface RunMeta {
  title: string;
  agentLabel: string;
  ranOn: string;
  model: string;
  companyDate?: string;
  /** Anything else the run page needs; served as run.extra. */
  extra?: Record<string, unknown>;
}

export interface CaseScriptInput extends RunScriptInput {
  caseDef: CaseDef;
  /** 1-based position of the case in the run. */
  no: number;
}

/** server/data/run-script/<name>.json (tools/seed-runs.ts). */
interface ScriptFile {
  repeats: string;
  cases: Record<string, CaseOutcome>;
}

/** The seeded run a new run repeats (rule 5), if there is one. */
export function repeatedRun(input: RunScriptInput): Run | undefined {
  const seeded = input.priorRuns.filter((r) => r.seeded && (r.companyId === input.company.id || r.companyId === input.company.startsFrom));
  if (input.agent.kind === 'template') return seeded.find((r) => r.agent.kind === 'template' && r.agent.templateId === input.agent.templateId);
  return seeded.find((r) => r.id === (input.firstOwnRun ? SEEDED_RUNS.naive : SEEDED_RUNS.ported));
}

/** The script file of your own agent's results that a new own run repeats (ruling 6), when it fits the company. */
function ownScript(input: RunScriptInput): ScriptFile | undefined {
  if (input.agent.kind !== 'own') return undefined;
  const file = readSeedIfExists<ScriptFile>(`run-script/${input.firstOwnRun ? 'naive' : 'ported'}.json`);
  if (!file) return undefined;
  const like = input.priorRuns.find((r) => r.id === file.repeats);
  return like && (like.companyId === input.company.id || like.companyId === input.company.startsFrom) ? file : undefined;
}

/** The case set of the run's cases, when they all belong to one. */
export function caseSet(cases: CaseDef[]): string | undefined {
  const sets = new Set(cases.map((c) => c.set));
  const [only] = [...sets];
  return sets.size === 1 && typeof only === 'string' ? only : undefined;
}

/** True when the seeded run (or, for your own agent, its script file) holds a result for this case. */
function holdsCase(input: RunScriptInput, caseId: string): boolean {
  if (repeatedRun(input)?.cases.some((c) => c.caseId === caseId)) return true;
  return !!ownScript(input)?.cases[caseId];
}

export function scriptRun(input: RunScriptInput): RunMeta {
  // The words of the repeated run only when it speaks for at least one of these cases (no naive_agent.py facts
  // on a run of First Notice of Loss Intake cases).
  const like = input.cases.some((c) => holdsCase(input, c.id)) ? repeatedRun(input) : undefined;
  const set = caseSet(input.cases);
  const setName = set ? input.templates?.get(set)?.name : undefined;
  const title = setName ? `${setName} cases` : (like?.title ?? 'Cases');
  const extra = { ...(like?.extra ?? {}), ...(set ? { set } : {}) };
  if (like) {
    return { title, agentLabel: like.agentLabel, ranOn: like.ranOn, model: like.model, companyDate: input.company.companyDate, extra };
  }
  const template = input.agent.kind === 'template' ? input.templates?.get(input.agent.templateId ?? '') : undefined;
  return {
    title,
    agentLabel: template ? `${template.name}, a template` : 'Your agent',
    ranOn: template ? 'The open runner' : '',
    model: '',
    companyDate: input.company.companyDate,
    extra,
  };
}

/** The result of one case: the seeded result of the same case in the run it repeats, else your own agent's real result, else empty. */
export function scriptCase(input: CaseScriptInput): CaseOutcome {
  const seeded = repeatedRun(input)?.cases.find((c) => c.caseId === input.caseDef.id)?.outcome;
  if (seeded) return structuredClone(seeded);
  const scripted = ownScript(input)?.cases[input.caseDef.id];
  if (scripted) {
    const { _source: _s, ...outcome } = scripted as CaseOutcome & { _source?: string };
    return structuredClone(outcome);
  }
  return { verdict: 'none', calls: null, modelCalls: null, tookSeconds: null, proof: { none: true } };
}
