// The records of a running company, for Look inside. The state has the shape of the scripted one (server/records.ts),
// so the routes read both the same way:
//   start     the company's own starting data, made by its own program (real/worker/seed_dump.py)
//   now       the same with the company's list of changes laid over it, read afresh at every ask
//   changes   the records changed since the last reset, each traced to a run and case when the executor noted it
//
// The starting data is read once and kept until the company is started or reset (dropLiveRecords). A company that is
// not running has its starting data and no change: a start gives fresh data.
// The state lives on globalThis, as the supervisor does. It holds no key and is never saved.
import { execFile } from 'node:child_process';
import path from 'node:path';
import type { CompanyRecord, RecordChange, RecordSetData } from '../../shared/types';
import { HttpError } from '../context';
import { readStartingRecords, type CompanyRecordsState } from '../records';
import type { Store } from '../store';
import { windowsBasics, workerSettings } from './config';
import { InsurerError, type ChangesAnswer, type SetChanges } from './insurer';
import { supervisorOf } from './supervisor';

type Sets = Map<string, RecordSetData[]>;
/** The run and case that changed a record, and when the case finished. */
export type ChangedBy = { runId: string; caseId: string; at: string };

interface Kept {
  /** The starting data, or the read of it that is under way. */
  start: Map<string, Promise<Sets>>;
  /** Company id to what its last case changed: set/recordId to the change as a text, and who made it. */
  notes: Map<string, { by: ChangedBy; changes: Map<string, string> }>;
}

const g = globalThis as typeof globalThis & { __sicayaLiveRecords?: Kept };
const kept = (g.__sicayaLiveRecords ??= { start: new Map(), notes: new Map() });

/** Call it when the company was started or put back to its starting data. */
export function dropLiveRecords(companyId: string): void {
  kept.start.delete(companyId);
  kept.notes.delete(companyId);
}

/* ---------- Starting data ---------- */

interface Dump {
  sets: { id: string; system: string; idField: string; records: CompanyRecord[] }[];
}

/** Runs the seed dump. Takes about 2 seconds and needs neither a key nor a running company. */
function dump(companyId: string): Promise<Dump> {
  const { cfg } = supervisorOf(companyId);
  const script = path.join(workerSettings().dir, 'seed_dump.py');
  return new Promise((done, failed) => {
    execFile(
      cfg.python,
      [script, cfg.today],
      {
        cwd: cfg.dir,
        env: { ...windowsBasics(), PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' },
        windowsHide: true,
        timeout: 60_000,
        maxBuffer: 64 * 1024 * 1024,
      },
      (err, stdout) => {
        if (err) return failed(err);
        try {
          done(JSON.parse(stdout) as Dump);
        } catch (e) {
          failed(e);
        }
      },
    );
  });
}

async function readStart(store: Store, companyId: string): Promise<Sets> {
  const { sets } = await dump(companyId);
  const byId = new Map(sets.map((s) => [s.id, s]));
  const out: Sets = new Map();
  // The app's own seed gives the drawn order of the systems and their sets, and nothing else.
  for (const [system, drawn] of readStartingRecords(store, companyId)) {
    out.set(system, drawn.flatMap(({ id }) => {
      const s = byId.get(id);
      return s ? [{ id, idField: s.idField, records: s.records }] : [];
    }));
  }
  return out;
}

/** System id to its record sets, as the company starts with them. Not to be changed. */
export function startingRecords(store: Store, companyId: string): Promise<Sets> {
  let start = kept.start.get(companyId);
  if (!start) {
    const reading = readStart(store, companyId).catch((err: unknown) => {
      if (kept.start.get(companyId) === reading) kept.start.delete(companyId);
      console.error(`The starting data of ${companyId} could not be read. ${err instanceof Error ? err.message : ''}`.trim());
      throw new HttpError(409, 'The starting data of the company could not be read. Try again.');
    });
    kept.start.set(companyId, (start = reading));
  }
  return start;
}

/* ---------- Changes laid over it ---------- */

/** The company calls a record of a set by a label: its key, or its place in a list. A value that is no object is held under "value". */
function asRecord(value: unknown, label: string, idField: string): CompanyRecord {
  const record = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as CompanyRecord) : { value };
  return String(record[idField]) === label ? record : { [idField]: label, ...record, [idField]: label };
}

/** The set as it is now. The starting set is left as it is. */
function changedSet(start: RecordSetData, { added, removed, changed, added_records = {} }: SetChanges): RecordSetData {
  let { idField } = start;
  // A set that starts empty has no record to tell its id field from. A new one does.
  if (start.records.length === 0 && added.length > 0) {
    const holds = (field: string) => added.every((label) => String((added_records[label] as CompanyRecord | null)?.[field]) === label);
    const first = added_records[added[0]];
    if (!holds(idField) && typeof first === 'object' && first !== null) idField = Object.keys(first).find(holds) ?? idField;
  }
  const gone = new Set(removed);
  const records = start.records
    .filter((r) => !gone.has(String(r[idField])))
    .map((r) => {
      const label = String(r[idField]);
      if (!Object.hasOwn(changed, label)) return r;
      const now = Object.entries(changed[label]).map(([field, v]) => [field, v.now]);
      return { ...r, ...Object.fromEntries(now) } as CompanyRecord;
    });
  return { id: start.id, idField, records: [...records, ...added.map((label) => asRecord(added_records[label], label, idField))] };
}

/** Every changed record of a set: its label, what happened to it, and the change as a text to compare. */
function* changedRecords(c: SetChanges): Generator<[label: string, op: RecordChange['op'], text: string]> {
  for (const label of c.added) yield [label, 'create', JSON.stringify(c.added_records?.[label])];
  for (const [label, fields] of Object.entries(c.changed)) yield [label, 'update', JSON.stringify(fields)];
  for (const label of c.removed) yield [label, 'delete', ''];
}

/**
 * For the executor: the records changed now were changed by this case. Call it when the case has ended, with the
 * company's changes against its STARTING data (insurer.changes(), not since the mark). It replaces the note of the case
 * before, whose changes the reset between the two has undone. A record that is changed again later by hand no longer
 * matches its note and reads as changed outside a run.
 */
export function noteCase(companyId: string, by: ChangedBy, answer: ChangesAnswer): void {
  const changes = new Map<string, string>();
  for (const [set, c] of Object.entries(answer.record_sets)) for (const [label, op, text] of changedRecords(c)) changes.set(`${set}/${label}`, `${op} ${text}`);
  kept.notes.set(companyId, { by, changes });
}

/** The records of a real company as they stand now. Ask isReal (mode.ts) first. */
export async function liveRecords(store: Store, companyId: string): Promise<CompanyRecordsState> {
  const start = await startingRecords(store, companyId);
  const supervisor = supervisorOf(companyId);
  const atStart: CompanyRecordsState = { start, now: start, changes: new Map() };
  if (!supervisor.running) return atStart;
  let answer: ChangesAnswer;
  try {
    answer = await supervisor.insurer.changes();
  } catch (err) {
    if (!(err instanceof InsurerError)) throw err;
    // It was stopped, or it failed, while it was asked.
    if (!supervisor.running) return atStart;
    supervisor.missedAnswer();
    throw new HttpError(409, 'The company did not answer. It may still be starting, or it has stopped. If this repeats, start it again from the company page.');
  }
  const note = kept.notes.get(companyId);
  const now: Sets = new Map();
  const changes: CompanyRecordsState['changes'] = new Map();
  for (const [system, sets] of start) {
    now.set(system, sets.map((s) => {
      const c = answer.record_sets[s.id];
      if (!c) return s;
      for (const [recordId, op, text] of changedRecords(c)) {
        const by = note?.changes.get(`${s.id}/${recordId}`) === `${op} ${text}` ? note.by : { runId: null, caseId: null, at: null };
        changes.set(`${system}/${s.id}/${recordId}`, { system, set: s.id, recordId, op, ...by });
      }
      return changedSet(s, c);
    }));
  }
  return { start, now, changes };
}
