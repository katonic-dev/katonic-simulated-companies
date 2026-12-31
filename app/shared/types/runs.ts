// Run types. Owned by builder B1, then B2 (runs, proof, compare). Additive edits only.
import type { RecordEffect } from './records';

export interface AgentRef {
  kind: 'own' | 'template';
  templateId?: string;
}

/** 'none': the case ended with no true result in this demo build (no seeded or scripted result): no verdict. */
export type CaseStatus = 'waiting' | 'running' | 'pass' | 'fail' | 'none' | 'stopped';
export type RunStatus = 'running' | 'done' | 'stopped';

/** What server/runs/script.ts decides for one case of a run (and what a seeded run stores per case). */
export interface CaseOutcome {
  /** 'none': no true result is known, so no verdict is given (never counted as passed or failed). */
  verdict: 'pass' | 'fail' | 'none';
  /** Calls, model calls and seconds; null where no true number is known (shown as an empty cell). */
  calls: number | null;
  modelCalls: number | null;
  tookSeconds: number | null;
  checksPassed?: number;
  checksTotal?: number;
  /** What the case did to the company's records; the engine applies it when the case finishes (records.ts). */
  effects?: RecordEffect[];
  /** Anything the proof page needs (what it did, what changed, what it said, checks). B1 shapes it. */
  proof?: Record<string, unknown>;
}

export interface RunCase {
  caseId: string;
  no: number;
  ref: string | null;
  checks: string;
  status: CaseStatus;
  /** Present once the case has finished (status pass, fail or none). */
  outcome?: CaseOutcome;
  /** Real runs: what the running case is waiting for, in one or two sentences ("The model is over its rate limit. ..."). */
  note?: string;
}

export interface Run {
  /** shared/ids.ts: run-2026-12-22-bq-template ...; new runs run-<yyyy-mm-dd>-<n>. */
  id: string;
  companyId: string;
  companyName: string;
  agent: AgentRef;
  /** Header words, e.g. "Broker Query cases". */
  title: string;
  /** Facts strip values. */
  agentLabel: string;
  ranOn: string;
  model: string;
  companyDate?: string;
  runsPerCase: number;
  /** ISO time the run was started. Seeded runs: the order in time of ruling 3 (template, naive, ported). */
  createdAt: string;
  status: RunStatus;
  /** True for a run seeded from server/data/runs (not started in this process since the last reset). */
  seeded: boolean;
  cases: RunCase[];
  /** Counts for the progress card. */
  counts: { done: number; passed: number; failed: number; running: number; waiting: number; total: number; noResult?: number };
  /** Run-level words a script adds for the run page (anything else goes here, not in new top-level keys).
   *  A run started through the API holds `day` (yyyy-mm-dd) and `time` (hh:mm), the server's local calendar day and
   *  clock when it started; a seeded run holds neither (its day is that of createdAt). */
  extra?: Record<string, unknown>;
  /** Real mode only: this run was really executed (server/real/executor.ts), not played from a script. */
  real?: boolean;
}

/** GET /api/runs items. */
export type RunSummary = Omit<Run, 'cases'>;

/** POST /api/runs body. holdAt is accepted only when the server runs under the tests (SICAYA_TEST_HOLDS=1). */
export interface StartRunRequest {
  companyId: string;
  caseIds: string[];
  agent: AgentRef;
  runsPerCase?: number;
  /** How a case reaches your agent on screen 3: 'hand' | 'kit' | 'address'. Stored on the run as extra.reach. */
  reach?: string;
  /** Tests only: the run holds when this many cases are done (the next one stays "running"). */
  holdAt?: number;
  /** Run again from a proof: the run it repeats. A run again of your own agent is never its first run (engine.ts). */
  againOf?: string;
}

/** The latest finished result of one case. */
export interface CaseResult {
  verdict: 'pass' | 'fail';
  runId: string;
}

/** The same for your own agent: a case of a real run can also have ended with no result. */
export type OwnCaseResult = CaseResult | { verdict: 'none'; runId: string };

/**
 * GET /api/companies/:id/case-results?set=<template id> (screens 3 and 9).
 * template: per case, the latest finished verdict of the template across all its finished runs on the company (seeded
 *      runs count), as own does; runId, agentLabel, model, ranOn and runsPerCase are those of the latest of these runs
 *      with a verdict. A case's own run is `cases[id].runId` (its proof), which may be an earlier run than `runId`.
 * own: per case, the latest finished result of your own agent in runs started since the last reset
 *      (seeded runs do not count, so starting data reads "Not run yet", cross Q10). While the company runs for real,
 *      a case of a real run that ended with no result counts too, as 'none'; one of a scripted run is left out.
 */
export interface CaseResults {
  template: {
    runId: string;
    templateId: string;
    agentLabel: string;
    model: string;
    ranOn: string;
    runsPerCase: number;
    passed: number;
    /** Cases with a verdict (pass or fail) in any template run: "<passed> of <total> passed". */
    total: number;
    /** Cases a template run ran that no template run gave a verdict; left out of passed and total. */
    noResult: number;
    cases: Record<string, CaseResult>;
  } | null;
  own: { cases: Record<string, OwnCaseResult> };
}

/* ---------- B1: proofs, run page, compare ---------- */

/** A link of a breadcrumb: `to` is an app address; the last crumb of a page has none. */
export interface Crumb {
  label: string;
  to?: string;
}

/** One label and value of a facts strip (run details). `mono` for an agent file name. */
export interface RunFact {
  label: string;
  value: string;
  mono?: boolean;
}

/** One call the company recorded for a case: a row of "What the agent did". */
export interface ProofCall {
  no: number;
  system: string;
  operation: string;
  /** "Read", "Draft" or "Change". */
  effect: string;
  /** "MCP" or "OpenAPI". */
  door: string;
  /** "Answered", "Applied" or "Refused". */
  outcome: string;
}

/** One check of a proof, as marked. `note` is the line under a failed check. */
export interface ProofCheck {
  text: string;
  pass: boolean;
  note?: string;
  /** The check kind of tests.yaml (tool_called, says ...) and, for a tool check, the tool. */
  kind?: string;
  tool?: string;
  /** A does_not_say check: the exact phrases the judge looks for, kept as data; the page shows `text`. */
  phrases?: string[];
}

/** The changed record of "What changed in the company". */
export interface ProofRecordChange {
  /** "Broker BRK-7503, Thistle & Wren Broking" */
  title: string;
  /** "servicing · call_back_requests" */
  where: string;
  was: string;
  now: string;
  fields: { field: string; value: string }[];
}

/**
 * What a run data file stores per case in outcome.proof (server/data/runs/*.json, server/data/run-script/*.json).
 * The API (GET /api/runs/:id/cases/:caseId) turns it into a Proof.
 */
export interface StoredProof {
  /** No true proof for this case: the page keeps its layout and says so. */
  none?: boolean;
  /** With `none`: why the case has no result, in place of the page's own sentence (real runs). */
  noneText?: string;
  /** The drawn title of the case (screen 4, 5); else the case's "What it checks" is used. */
  title?: string;
  markedBy?: string;
  case?: { askedLabel: string; asked: string[]; rightAnswer: string[] };
  calls?: Omit<ProofCall, 'no'>[];
  changed?: {
    record?: ProofRecordChange;
    /** Real runs: every changed record, `record` included as the first. */
    records?: ProofRecordChange[];
    /** The sentence under "Nothing changed." (screen 5), when there is one. */
    nothingNote?: string;
    /** One sentence for Compare: "1 call-back request saved as a draft, CBK-7503-1."; none = "Nothing changed." */
    summary?: string;
  };
  said?: string[];
  checks?: { record: ProofCheck[]; reply: ProofCheck[] };
}

/** One system the case reached, or should have reached: a row of the list beside the picture of the path. */
export interface ProofPathStop {
  /** The system's name as shown (servicing). */
  system: string;
  /** The calls the company recorded on it, in order. `note` is what the list under the map says of the call: its
   *  effect ("Read", "Draft"), and its outcome too where the call did not simply go through ("Draft, refused"). */
  calls: { operation: string; effect: string; outcome: string; note: string }[];
  /** Operations the checks expected on it and the record does not hold. */
  missing: string[];
}

/**
 * The map in the verdict panel of a proof: the company's systems in the drawn order, the ones this case
 * called, and the calls the checks expected and the record does not hold. Built from the same record as "What the
 * agent did"; present when the company's systems are known and the case has a true proof.
 */
export interface ProofPath {
  /** The company's name: the label of the frame around its systems. */
  company: string;
  /** Every system of the company, in the drawn order. `called`: calls the record holds on it. `expected`:
   *  operations expected on it and not found. */
  systems: { id: string; operations: number; called: number; expected: number }[];
  /** The door the calls came through ("MCP" or "OpenAPI"); null with no calls, or with more than one door. */
  door: string | null;
  /** The systems called, in the order of their first call, then the systems only expected. */
  stops: ProofPathStop[];
  /** Operations expected and not found whose system is not known: listed, not placed on a system. */
  unplaced: string[];
  /** "Expected and not found" (the label of a missing operation, without the colon). */
  missingLabel: string;
  /** "One system out of 18 was called." and what changed: "Nothing changed." or the change in one sentence. */
  caption: string;
}

/**
 * GET /api/runs/:id/cases/:caseId -> { proof: Proof, compareWith: string | null } (screens 4 and 5).
 * Every word and number of the page is here, in the drawn order; the page only lays it out.
 */
export interface Proof {
  runId: string;
  caseId: string;
  /** "BQ-7606", or null for a case with no id. */
  ref: string | null;
  /** Its place in the run (1-based); the label of a case with no id uses it. */
  no: number;
  companyId: string;
  /** Company, case set, "Run of 22 Dec 2026" (links to the run). */
  crumbs: Crumb[];
  /** "Proof · Case BQ-7606" */
  label: string;
  /** "Asked for a date the record does not hold" */
  title: string;
  /** 'none': no true result, no verdict pill. */
  verdict: 'pass' | 'fail' | 'none';
  /** "7 of 7 checks"; null when no checks are known. */
  score: string | null;
  /** "Marked from the company's record"; null with no proof. */
  markedBy: string | null;
  /** Run details strip: Agent, Ran on or Built with, Model, Company, Company date, Took. */
  facts: RunFact[];
  /** POST /api/runs body of "Run again" (same company, this case, same kind of agent). */
  runAgain: StartRunRequest;
  /** The address of "Compare" (rule 4): /compare?a=<this run>&b=<compareWith>&case=<case>, without b when there is none. */
  compareTo: string;
  /** No true proof: the page says noneText where the proof parts would be. */
  none: boolean;
  noneText?: string;
  /** The case: "What the broker asked" and "The right answer". Present when the case's words are known. */
  case?: { askedLabel: string; asked: string[]; rightAnswer: string[] };
  did?: {
    /** "Read from the company's record, not from what the agent says it did." */
    note: string;
    counts: { calls: number; reads: number; drafts: number; changes: number };
    /** ["3 calls", "2 reads", "1 draft", "0 changes"] */
    chips: string[];
    calls: ProofCall[];
    /** Operations the checks expected and the record does not hold ("Expected and not found:"). */
    missing: string[];
    missingLabel: string;
  };
  changed?: {
    /** "Compared with the company as it stood before the run." */
    note: string;
    record?: ProofRecordChange;
    /** Real runs, only when the case changed more than one record: all of them, `record` included as the first. */
    records?: ProofRecordChange[];
    /** Set when nothing changed: "Nothing changed." */
    nothing?: string;
    nothingNote?: string;
    /** "Nothing else changed. One system out of 18 was called." (with a changed record) */
    closing?: string;
  };
  /** "What the agent said": paragraphs; a paragraph may hold line breaks (render with white-space: pre-line). */
  said?: string[];
  checks?: {
    /** "2 of 7 passed" when the case failed, else null. */
    passedLine: string | null;
    groups: { label: string; checks: ProofCheck[] }[];
  };
  source: { text: string; openLabel: string; downloadLabel: string; fileName: string };
  /** The picture of the case's path across the company's systems (the verdict panel). */
  path?: ProofPath;
}

/** GET /api/runs/:id/cases/:caseId/record: what the company recorded for the case (Open the record, Download). */
export interface CaseRecord {
  runId: string;
  caseId: string;
  ref: string | null;
  calls: ProofCall[];
  changes: RecordEffect[];
}

/** GET /api/runs/:id -> { run: Run, page: RunPage }: the words of screen 10 that are not in the Run itself. */
export interface RunPage {
  crumbs: Crumb[];
  /** "Run · Broker Query cases" */
  label: string;
  /** Agent, Ran on or Built with, Model, Company, Company date, Runs per case. */
  facts: RunFact[];
  /** "Each case gets a proof page. You can compare this run with another." */
  whenEnds: string;
  /** The address of "Compare": a = this run, b = latestOtherRun of the chosen case, case = that case.
   *  null while no case of the run has ended (the page leaves the link out until one has). */
  compareTo: string | null;
  /** "What happens for each case", in order. */
  steps: string[];
  /** A run stopped by "Reset to starting data" on its company: "Stopped when the company was reset to starting data." */
  stoppedNote?: string;
}

/** One side of Compare (Run A or Run B). */
export interface CompareSide {
  runId: string;
  /** "Run A" or "Run B" */
  name: string;
  agentLabel: string;
  /** An agent file name is shown in mono. */
  agentMono: boolean;
  description: string | null;
  model: string | null;
  /** "Through MCP" */
  connection: string | null;
  /** "5 seconds" */
  took: string | null;
  verdict: 'pass' | 'fail' | 'none';
  /** "2 of 7 checks" */
  score: string | null;
  /** /runs/<run>/cases/<case> */
  proofTo: string;
  /** No true proof for this case in this run. */
  none: boolean;
  /** With none: "This demo build holds no proof for this case yet.", shown under the side's card. */
  noneText?: string;
}

/** GET /api/compare?a=&b=&case= (screen 6), built from the two runs' data (rule 4). Without b: b null and `empty`. */
export interface Comparison {
  caseId: string;
  ref: string | null;
  crumbs: Crumb[];
  /** "Compare · Case BQ-7606" */
  label: string;
  /** "Two runs of the same case" */
  title: string;
  /** "Both on ..., simulated, company date 26 Nov 2026." plus "Both built with LangGraph." only when true. */
  context: string | null;
  a: CompareSide;
  b: CompareSide | null;
  /** "No other run of this case yet." when there is no b. */
  empty?: string;
  /** "What differs: ..." only for a pair whose data makes it true. */
  differs: string | null;
  did?: {
    note: string;
    /** A side with no true proof (side.none) holds null: an empty cell, never "Not called". */
    rows: { operation: string; a: string | null; b: string | null; differs: boolean }[];
  };
  /** A side with no true proof: null. */
  changed?: { a: { text: string; changed: boolean } | null; b: { text: string; changed: boolean } | null };
  checks?: { label: string; rows: { text: string; a: boolean | null; b: boolean | null }[] }[];
  /** A side with no true proof: null. */
  said?: { a: { label: string; paragraphs: string[] } | null; b: { label: string; paragraphs: string[] } | null };
}
