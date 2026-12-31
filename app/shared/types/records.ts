// The company records store (lead contract, shared by A2 and B1). Additive edits only.
//   Starting data: server/data/records/<companyId>/<system>.json = SystemRecordsFile (A2 writes them).
//   Effects: CaseOutcome.effects (B1 writes them in run data and in script.ts); the engine applies them when the
//   case finishes (server/runs/engine.ts settleRuns), to the company's records "as it is now".
//   Reads and reset: server/records.ts (store) and server/routes/records.ts (API, A2).

/** One record: its fields in order. Its id is record[idField] of its set. */
export type CompanyRecord = Record<string, unknown>;

export interface RecordSetData {
  /** The record set's name in the catalogue: sv_brokers. */
  id: string;
  /** The field that holds the record's id: broker_id. */
  idField: string;
  records: CompanyRecord[];
}

/** The file server/data/records/<companyId>/<system>.json. */
export interface SystemRecordsFile {
  /** Record sets in the drawn order (screen 11's list). */
  sets: RecordSetData[];
}

/** What a finished case does to the company's records. */
export interface RecordEffect {
  system: string;
  set: string;
  recordId: string;
  /** create: add the record (no change when one with that id is there already); update: set `fields` and append
   *  `append` items to array fields (an item equal to one already there is not added again); delete. */
  op: 'create' | 'update' | 'delete';
  fields?: CompanyRecord;
  append?: Record<string, unknown[]>;
}

/** A record changed since the last reset, and the run and case that changed it last. */
export interface RecordChange {
  system: string;
  set: string;
  recordId: string;
  op: RecordEffect['op'];
  /** All three are null when the record was changed outside a run (by hand, in a company that runs for real). */
  runId: string | null;
  caseId: string | null;
  /** ISO time the case finished. */
  at: string | null;
}

/** GET /api/companies/:id/records */
export interface RecordsOverview {
  systems: { system: string; sets: { id: string; count: number; changed: number }[]; changed: number }[];
  /** Records changed since the last reset ("1 record changed"). */
  changed: number;
}

/** GET /api/companies/:id/records/:system/:set?view=now|start */
export interface RecordSetAnswer {
  set: RecordSetData;
  view: 'now' | 'start';
  changes: RecordChange[];
}

/** GET /api/companies/:id/records/:system/:set/:recordId */
export interface RecordAnswer {
  /** As it is now (null when the record is not there now). */
  now: CompanyRecord | null;
  /** As it was in the starting data (null when a run created it). */
  start: CompanyRecord | null;
  change: RecordChange | null;
}
