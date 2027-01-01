// Types of the company tabs Connect, Cases and Look inside. Owned by builder A2. Additive edits only.
// The records store itself (starting data, changes, effects) is a lead contract: shared/types/records.ts.

/** A case planted in a company: server/data/companies/<id>/cases.json under `cases` (A2). */
export interface CaseDef {
  /** The id scheme (shared/ids.ts): the shown id in lower case (bq-7606), else <template id>-<n> (broker-query-1). */
  id: string;
  /** The id shown in tables ("BQ-7601"), or null for "No id". */
  ref: string | null;
  /** "What it checks". */
  checks: string;
  /** The case set: the id of the template whose tests it is (broker-query). */
  set?: string;
  [extra: string]: unknown;
}

/* ---------- Connect (screens 2 and 14) ---------- */

/** A door of a system: 'plain' (its own tools) or a product id it answers as (zendesk). */
export interface DoorOption {
  /** 'plain' or the product id. */
  id: string;
  /** "Plain" or "In the shape of Zendesk". */
  title: string;
  /** "The system's own tools", or the product door's line from the data; null when there is no data. */
  description: string | null;
  /** "62 tools, through MCP and OpenAPI"; null when there is no data. */
  toolsLine: string | null;
  /** Number of tools through this door, or null when this demo build holds no list. */
  tools: number | null;
  /** The MCP address of the system through this door. */
  mcp: string;
  /** The OpenAPI document (the plain door only). */
  openapi?: string;
}

export interface ConnectSystem {
  id: string;
  /** Tools of its plain door, or null when this demo build holds no list. */
  tools: number | null;
  /** Plain first, then one door per product the system answers as (C1's namedDoors). */
  doors: DoorOption[];
}

export interface CallRow {
  operation: string;
  system: string;
  /** "MCP", "OpenAPI", or a product door's name. */
  door: string;
  outcome: string;
}

/** GET /api/companies/:id/connection (and the answer of PUT). */
export interface Connection {
  companyId: string;
  /** The systems in the drawn order (the company's systemList). */
  systems: ConnectSystem[];
  /** Chosen systems, in the drawn order. */
  chosen: string[];
  /** The chosen door of each chosen system that has named doors (system id to door id); plain otherwise. */
  doors: Record<string, string>;
  /** True when some system of the company answers as a named product (screens 13, 14). */
  named: boolean;
  /** The made-up key of this company. */
  key: string;
  keyHeader: string;
  /** The calls received so far; firstAt "21:00" or null when none. */
  calls: { firstAt: string | null; rows: CallRow[] };
}

/** PUT /api/companies/:id/connection body. */
export interface ConnectionChange {
  systems: string[];
  doors?: Record<string, string>;
}

/** GET /api/companies/:id/tools?system=&door= */
export interface ToolsAnswer {
  tools: string[];
  note?: string;
}

/* ---------- Cases (screen 3) ---------- */

/** A case set of a company: the cases of one template. */
export interface CaseSet {
  /** The template id (?template=). */
  id: string;
  /** The template's name, as GET /api/templates/:id gives it. */
  name: string;
  count: number;
  /** True when the template can run on this company (its companyId is this company or the one it starts from). */
  runnable: boolean;
  /** Only on a company that runs for real: whether real mode offers this set. */
  realRunnable?: boolean;
  /** Only on a company of the demo build: how many of the set's cases a template run holds a recorded result for.
   *  A run of a case with none ends with "No result". */
  recorded?: number;
}

/** Where the demo build holds recorded results: the nearest case set that has them. */
export interface RecordedAt {
  companyId: string;
  companyName: string;
  setId: string;
  setName: string;
}

/** GET /api/companies/:id/case-proofs?runs=<id>,<id>: the cases of each run that have a proof page with true data. */
export interface CaseProofs {
  proofs: Record<string, string[]>;
}

/* ---------- Look inside (screen 11) ---------- */

/** A table shown beside a record: from other systems (related) or from an array field of the record. */
export interface RelatedTable {
  title: string;
  columns: string[];
  rows: string[][];
  note?: string;
}

/** GET /api/companies/:id/records/:system/:set/:recordId answers RecordAnswer (records.ts) with these too. */
export interface RecordExtras {
  /** Tables read from other systems (screen 11: "Policies in this broker's book"). */
  related: RelatedTable[];
  /** Columns shown for an array field, by field name (screen 11 draws five fields of a call-back request). */
  arrayColumns: Record<string, string[]>;
  /** Headings of array tables, by field name ("Call-back requests"). */
  arrayTitles: Record<string, string>;
  /** The line under an array table whose starting data held nothing ("Before the run: no request on file."). */
  beforeRun: Record<string, string>;
}
