// THE COMPANY RECORDS STORE (lead contract; types in shared/types/records.ts). Shared by A2 (reads, Look inside)
// and B1 (effects of runs). Additive edits only.
//
// Per company: the starting data (server/data/records/<companyId>/<system>.json, written by A2), the records as
// they are now, and the records changed since the last reset with the run and case that changed them.
// - The engine applies a finished case's `outcome.effects` (settleRuns in server/runs/engine.ts). A route that
//   reads records calls settleRuns(store) first, so a case that finished since the last read has been applied.
// - resetCompanyRecords: back to the starting data, no change left; runs and proofs stay.
// - POST /api/reset drops the whole store: starting data again, then the seeded runs' effects (the drawn state of
//   screen 11, "1 record changed").
// - A company of your own reads the starting data of the company it starts from, for the systems it kept.

import fs from 'node:fs';
import path from 'node:path';
import type { CompanyRecord, RecordChange, RecordEffect, RecordSetData, SystemRecordsFile } from '../shared/types';
import { dataDir } from './data';
import type { Store } from './store';

export interface CompanyRecordsState {
  /** System id to its record sets, as in the starting data (never changed). */
  start: Map<string, RecordSetData[]>;
  /** The same, as it is now. */
  now: Map<string, RecordSetData[]>;
  /** Changed records by key system/set/recordId. */
  changes: Map<string, RecordChange>;
}

const clone = <T,>(v: T): T => structuredClone(v);
const keyOf = (system: string, set: string, recordId: string) => `${system}/${set}/${recordId}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The starting data of a company: every server/data/records/<companyId>/<system>.json, systems sorted by file name. */
export function readStartingRecords(store: Store, companyId: string): Map<string, RecordSetData[]> {
  const company = store.companies.get(companyId);
  const sourceId = company?.startsFrom ?? companyId;
  const keep = company?.startsFrom ? new Set((company.systemList ?? []).map((s) => s.id)) : null;
  const dir = path.join(dataDir, 'records', sourceId);
  const out = new Map<string, RecordSetData[]>();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const system = f.slice(0, -5);
    if (keep && !keep.has(system)) continue;
    const file = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as SystemRecordsFile;
    out.set(system, file.sets ?? []);
  }
  return out;
}

function states(store: Store) {
  return store.slot('records', () => new Map<string, CompanyRecordsState>());
}

/** The records of a company (created from its starting data on first use). */
export function companyRecords(store: Store, companyId: string): CompanyRecordsState {
  const all = states(store).get();
  let st = all.get(companyId);
  if (!st) {
    const start = readStartingRecords(store, companyId);
    st = { start, now: clone(start), changes: new Map() };
    all.set(companyId, st);
  }
  return st;
}

export function findSet(sets: Map<string, RecordSetData[]>, system: string, set: string): RecordSetData | undefined {
  return sets.get(system)?.find((s) => s.id === set);
}

export function findRecord(data: RecordSetData | undefined, recordId: string): CompanyRecord | undefined {
  return data?.records.find((r) => String(r[data.idField]) === recordId);
}

/**
 * Apply the effects of one finished case to the company's records "as it is now". An effect that changes nothing
 * (a create of a record already there, an append of an item already there, fields already equal) records no change,
 * so the first run that made a change keeps it (two seeded runs save the same draft CBK-7503-1; screen 11 shows the
 * template run's). Returns the number of records changed.
 */
export function applyEffects(store: Store, companyId: string, effects: RecordEffect[], by: { runId: string; caseId: string; at: string }): number {
  const st = companyRecords(store, companyId);
  let changed = 0;
  for (const e of effects) {
    let sets = st.now.get(e.system);
    if (!sets) st.now.set(e.system, (sets = []));
    let data = sets.find((s) => s.id === e.set);
    if (!data) {
      const idField = findSet(st.start, e.system, e.set)?.idField ?? 'id';
      data = { id: e.set, idField, records: [] };
      sets.push(data);
    }
    const target = data;
    const index = target.records.findIndex((r) => String(r[target.idField]) === e.recordId);
    let did = false;
    if (e.op === 'create') {
      if (index < 0) {
        target.records.push({ [target.idField]: e.recordId, ...clone(e.fields ?? {}) });
        did = true;
      }
    } else if (e.op === 'delete') {
      if (index >= 0) {
        target.records.splice(index, 1);
        did = true;
      }
    } else if (index >= 0) {
      const rec = target.records[index];
      for (const [k, v] of Object.entries(e.fields ?? {})) {
        if (!same(rec[k], v)) {
          rec[k] = clone(v);
          did = true;
        }
      }
      for (const [k, items] of Object.entries(e.append ?? {})) {
        const list = Array.isArray(rec[k]) ? (rec[k] as unknown[]) : (rec[k] = []) as unknown[];
        for (const item of items) {
          if (!list.some((x) => same(x, item))) {
            list.push(clone(item));
            did = true;
          }
        }
      }
    }
    if (did) {
      changed++;
      st.changes.set(keyOf(e.system, e.set, e.recordId), { system: e.system, set: e.set, recordId: e.recordId, op: e.op, ...by });
    }
  }
  return changed;
}

/** Back to the starting data: no record changed. Runs and proofs stay. */
export function resetCompanyRecords(store: Store, companyId: string) {
  const st = companyRecords(store, companyId);
  st.now = clone(st.start);
  st.changes.clear();
}

export function changesOf(st: CompanyRecordsState, system?: string, set?: string): RecordChange[] {
  return [...st.changes.values()].filter((c) => (!system || c.system === system) && (!set || c.set === set));
}
