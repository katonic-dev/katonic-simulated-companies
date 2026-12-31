// From what the worker and the company gave for one case to the outcome and the proof the app stores. Pure functions:
// nothing here asks, reads or saves anything. Checked by tools/check-real-proof.ts.
import type { CaseOutcome, ProofCheck, ProofRecordChange, RecordEffect, StoredProof } from '../../shared/types';
import { callRow, effectWord } from './catalogue';
import type { CaseTest } from './cases';
import type { ChangesAnswer, InsurerCall } from './insurer';
import { checkWords, noteWords, type CheckSpec } from './words';

/** The one line of real/worker/case_worker.py. */
export interface WorkerLine {
  verdict: 'pass' | 'fail' | 'undecided' | 'error';
  checks: { check: string; result: 'pass' | 'fail' | 'undecided'; why: string; spec: CheckSpec }[];
  /** Read before the judge read any record; null when they could not be read. */
  calls: InsurerCall[] | null;
  reply: string;
  seconds: number;
  error: string | null;
  rate_limit: boolean;
}

/** What the changes alone do not tell. */
export interface Look {
  /** The system a record set belongs to. */
  systemOf(set: string): string | undefined;
  /** The name of a record in the starting data. */
  nameOf(set: string, recordId: string): string | undefined;
}

export interface CaseWords {
  id: string;
  askedLabel: string;
  test: CaseTest;
}

const sentence = (s: string) => {
  const t = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.?!]$/.test(t) ? t : `${t}.`;
};

const caseOf = ({ askedLabel, test }: CaseWords): StoredProof['case'] => ({ askedLabel, asked: test.turns, rightAnswer: test.expected.map(sentence) });

/* ---------- Changes ---------- */

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
const singular = (word: string) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one.endsWith('y') ? `${one.slice(0, -1)}ies` : `${one}s`}`;

/** A value in a cell of the proof. The whole of it is in "Open the record". */
function valueWords(v: unknown): string {
  if (isEmpty(v)) return 'Empty';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.some((x) => typeof x === 'object') ? count(v.length, 'item') : v.join(', ');
  const text = isObject(v) ? JSON.stringify(v) : String(v);
  return text.length > 400 ? `${text.slice(0, 400)}...` : text;
}

/** Every field that holds something. */
const fieldRows = (record: Fields, mark = '') =>
  Object.entries(record).filter(([, v]) => !isEmpty(v)).map(([field, v]) => ({ field: field + mark, value: valueWords(v) }));

/** The items added to a list that kept all it had; undefined for any other change. */
function addedItems(was: unknown, now: unknown): Fields[] | undefined {
  const before = was ?? [];
  if (!Array.isArray(before) || !Array.isArray(now) || now.length <= before.length) return undefined;
  const old = new Set(before.map((x) => JSON.stringify(x)));
  const added = now.filter((x) => !old.has(JSON.stringify(x)));
  return added.length === now.length - before.length && added.every(isObject) ? added : undefined;
}

interface Change {
  effect: RecordEffect;
  record: ProofRecordChange;
  /** One sentence for Compare and the map. */
  summary: string;
}

function changeOf(system: string, set: string, recordId: string, look: Look, op: RecordEffect['op'], data: unknown): Change {
  // "sv_brokers" -> "Broker"
  const words = set.replace(/^[a-z]{2}_/, '').split('_');
  const kind = [...words.slice(0, -1), singular(words[words.length - 1])].join(' ');
  const called = `${kind.charAt(0).toUpperCase()}${kind.slice(1)} ${recordId}`;
  const name = look.nameOf(set, recordId);
  const title = name ? `${called}, ${name}` : called;
  const effect: RecordEffect = { system, set, recordId, op };
  const where = `${system} · ${set}`;
  if (op === 'delete') return { effect, record: { title, where, was: 'On file', now: 'Removed', fields: [] }, summary: `${called} was removed.` };
  if (op === 'create') {
    const fields = isObject(data) ? data : { value: data };
    return { effect: { ...effect, fields }, record: { title, where, was: 'Not on file', now: 'Added', fields: fieldRows(fields) }, summary: `${called} was added.` };
  }

  const changed = Object.entries(data as Record<string, { was: unknown; now: unknown }>);
  effect.fields = Object.fromEntries(changed.map(([field, v]) => [field, v.now ?? null]));
  const [field, only] = changed.length === 1 ? changed[0] : ['', undefined];
  const added = only && addedItems(only.was, only.now);
  if (added) {
    // "call_back_requests" -> "call-back request"; "record_drafts" -> "record", saved as a draft
    const thing = singular(field.replace(/_drafts$/, '')).replace(/^call_back/, 'call-back').replace(/_/g, ' ');
    const noun = thing.split(' ').at(-1)!;
    const draft = field.endsWith('_drafts') || added.every((x) => x.status === 'draft');
    const saved = draft ? `saved as ${added.length === 1 ? 'a draft' : 'drafts'}` : 'saved';
    const before = Array.isArray(only.was) ? only.was.length : 0;
    const idField = Object.keys(added[0]).find((k) => k.endsWith('_id') && field.startsWith(k.slice(0, -3)));
    const ids = idField ? added.map((x) => String(x[idField])).join(', ') : '';
    return {
      effect,
      record: {
        title,
        where: `${system} · ${field}`,
        was: before ? `${count(before, noun)} on file` : `No ${noun} on file`,
        now: `${before ? count(added.length, noun).replace(' ', ' more ') : count(added.length, noun)}, ${saved}`,
        fields: added.flatMap((x, i) => fieldRows(x, added.length > 1 ? ` (${i + 1})` : '')),
      },
      summary: `${count(added.length, thing)} ${saved}${ids ? `, ${ids}` : ` on ${recordId}`}.`,
    };
  }
  const listed = (side: 'was' | 'now') => (only ? valueWords(only[side]) : changed.map(([f, v]) => `${f}: ${valueWords(v[side])}`).join('; '));
  return {
    effect,
    record: {
      title,
      where: only ? `${system} · ${field}` : where,
      was: listed('was'),
      now: listed('now'),
      fields: changed.map(([f, v]) => ({ field: f, value: valueWords(v.now) })),
    },
    summary: `${called} was changed.`,
  };
}

/** Every record the case changed, in the order the company gives them. */
export function changesOf(answer: ChangesAnswer, look: Look): Change[] {
  const out: Change[] = [];
  for (const [set, c] of Object.entries(answer.record_sets)) {
    const system = look.systemOf(set) ?? Object.keys(answer.changed_by).find((s) => answer.changed_by[s].includes(set)) ?? '';
    for (const id of c.added) out.push(changeOf(system, set, id, look, 'create', c.added_records?.[id]));
    for (const [id, fields] of Object.entries(c.changed)) out.push(changeOf(system, set, id, look, 'update', fields));
    for (const id of c.removed) out.push(changeOf(system, set, id, look, 'delete', undefined));
  }
  return out;
}

/* ---------- The outcome ---------- */

const RECORD_CHECKS = new Set(['tool_called', 'tool_not_called', 'record_holds']);

function checkOf({ result, why, spec }: WorkerLine['checks'][number], caseId: string): ProofCheck {
  return {
    text: checkWords(spec, caseId),
    pass: result === 'pass',
    ...(result === 'fail' ? { note: noteWords(why) } : result === 'undecided' ? { note: `Not settled: ${why}` } : {}),
    kind: spec.check,
    ...(spec.tool ? { tool: spec.tool } : {}),
    ...(spec.check === 'does_not_say' ? { phrases: spec.any ?? [] } : {}),
  };
}

/** A case the judge gave a verdict: its line says pass or fail. */
export function judgedOutcome(line: WorkerLine, answer: ChangesAnswer, words: CaseWords, look: Look): CaseOutcome {
  const calls = line.calls ?? [];
  const changes = changesOf(answer, look);
  const checks = line.checks.map((c) => ({ record: RECORD_CHECKS.has(c.check), shown: checkOf(c, words.id) }));
  const proof: StoredProof = {
    case: caseOf(words),
    calls: calls.map((c) => {
      const { system, operation, door, outcome } = callRow(c);
      return { system, operation, effect: effectWord(c.effect), door, outcome };
    }),
    changed: changes.length
      ? {
          record: changes[0].record,
          records: changes.map((c) => c.record),
          summary: changes.length === 1 ? changes[0].summary : `${changes.length} records changed. ${changes.map((c) => c.summary).join(' ')}`,
        }
      : {},
    said: line.reply.split(/\r?\n[ \t]*\r?\n/).map((p) => p.trim()).filter(Boolean),
    checks: { record: checks.filter((c) => c.record).map((c) => c.shown), reply: checks.filter((c) => !c.record).map((c) => c.shown) },
  };
  return {
    verdict: line.verdict === 'pass' ? 'pass' : 'fail',
    calls: calls.length,
    modelCalls: null,
    tookSeconds: line.seconds,
    checksPassed: checks.filter((c) => c.shown.pass).length,
    checksTotal: checks.length,
    effects: changes.map((c) => c.effect),
    proof: { ...proof },
  };
}

/** A case with no verdict, and why. The calls and the seconds are given when the worker still told them. */
export function noOutcome(why: string, words?: CaseWords, line?: WorkerLine): CaseOutcome {
  const proof: StoredProof = { none: true, noneText: sentence(why), ...(words ? { case: caseOf(words) } : {}) };
  return { verdict: 'none', calls: line?.calls?.length ?? null, modelCalls: null, tookSeconds: line?.seconds ?? null, proof: { ...proof } };
}

/** Why a line holds no verdict. `tries`: how often the case was run. */
export function noVerdictWords(line: WorkerLine, tries: number): string {
  if (line.error === null) {
    const open = line.checks.find((c) => c.result === 'undecided');
    return `The checks could not settle this case.${open ? ` ${sentence(open.why)}` : ''}`;
  }
  if (line.rate_limit) return `The model was over its rate limit${tries > 1 ? `, ${tries} times in a row` : ''}. The message was: ${line.error}`;
  // The worker's own sentences stand by themselves; anything else is the agent's error.
  return /^The (calls|reply) could not be /.test(line.error) ? line.error : `The agent ended with an error. Its message was: ${line.error}`;
}
