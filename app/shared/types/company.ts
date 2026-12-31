// Company types. Owned by builder A1 (the company, its facts, its systems). Additive edits only:
// never rename or remove a field another part relies on. Cases, connect and records views are A2's (tabs.ts).
import type { CaseDef } from './tabs';

/** A row of the Companies list (screen 7), seeded in server/data/companies.json. */
export interface CompanyRow {
  id: string;
  name: string;
  /** "What it is" column. */
  whatItIs: string;
  systems: number;
  operations: number;
  /** "Templates" column, one line each: `${pack}, ${count}`. The pack id is slugId(pack) (shared/ids.ts). */
  packs: { pack: string; count: number }[];
  status: CompanyStatus;
  /** The Industry filter value it falls under, or null when it is in none of them. */
  industry: string | null;
  simulated: boolean;
  /** Folder of this company in the catalogue (demo-*). */
  catalogFolder: string | null;
  /** Real mode only (server/real): the state of the program that runs this company. Absent on a scripted company. */
  real?: RealState;
}

export type CompanyStatus = 'running' | 'not-started';

/** Real mode: `reason` is one plain sentence, with `failed`. `status` is running only when `state` is. */
export interface RealState {
  state: 'not-started' | 'starting' | 'running' | 'failed';
  reason?: string;
  /** Only with `running`, and only `false`: the company missed its last check or its last call. The chip then reads "Not answering". */
  answering?: false;
}

/**
 * One fact of the facts strip of a company (ruling 8): label and value as shown, from the company's data
 * (server/data/companies/<id>/facts.json, A1). `note` is the small line under the value ("in 7 packs").
 * Render with <Facts items={company.facts} /> (src/components/ui.tsx).
 */
export interface CompanyFact {
  label: string;
  value: string;
  kind: 'number' | 'text' | 'lead';
  /** flex-basis: '150px', '200px'. */
  basis?: string;
  note?: string;
}

/**
 * A system of a company (screens 1, 2, 11, 12, 13), in the drawn order, in server/data/companies/<id>/systems.json
 * under `systemList` (A1). `id` is the system's name as shown (policy, servicing, support).
 */
export interface CompanySystem {
  id: string;
  /** "What it holds". */
  holds: string;
  /** "Operations" (= the tools of its plain door). */
  operations: number;
  /** "Doors": ['MCP', 'OpenAPI']. */
  doors: string[];
}

/** A system that also answers as named products (screen 13 "Also answers as"; product ids of /api/products). */
export interface NamedDoor {
  system: string;
  products: string[];
}

/** One line of the "Named systems" column of screen 15: "<systems joined> as <products joined with or>". */
export interface NamedSystemsCell {
  systems: string[];
  products: string[];
}

/**
 * A company: its row merged with server/data/companies/<id>.json and every companies/<id>/<part>.json.
 * Who writes which key (each top-level key belongs to one part file):
 *   <id>.json          lead: area, intro, companyDate, overviewNote
 *   <id>/facts.json    A1: facts                 <id>/systems.json  A1: systemList
 *   <id>/cases.json    A2: cases                 <id>/named.json    C1: products, namedSystems, namedDoors
 * A company of your own (POST /api/companies, C1) carries every key itself, plus startsFrom, settings, own.
 */
export interface Company extends CompanyRow {
  /** The word after "Company · " in the line above the name, e.g. "Insurance", "Departments". */
  area?: string;
  /** Page intro on the Overview tab, under the name. */
  intro?: string;
  /** Shown as "Company date 26 Nov 2026" beside the Running chip. */
  companyDate?: string;
  /** A 14 px line under the intro on Overview, e.g. "The cases are written for 30 Nov 2026." */
  overviewNote?: string;
  /** The facts strip (ruling 8). Every seeded company has it. */
  facts?: CompanyFact[];
  /** The systems in drawn order. Seeded for thornmere and tarnwell; A1 adds the others from the catalogue. */
  systemList?: CompanySystem[];
  /** The cases planted in this company (A2). The run engine reads them. */
  cases?: CaseDef[];
  /** Product ids some system of it answers as (C1, from design/named-systems.json). GET /api/companies?product= reads it. */
  products?: string[];
  /** The Named systems column of screen 15 (C1). */
  namedSystems?: NamedSystemsCell[];
  /** Which system answers as which product (C1 data; A1 shows it on screen 13, A2 offers the doors on screen 14). */
  namedDoors?: NamedDoor[];
  /** A company of your own: true. */
  own?: boolean;
  /** A company of your own: the id of the company it was started from. */
  startsFrom?: string;
  /** A company of your own: the step 3 settings, key to value. */
  settings?: Record<string, string>;
  /** A company of your own: its company date before the first Change date (null: none), put back on reset (A1). */
  startCompanyDate?: string | null;
  /** ISO time a company of your own was saved. */
  createdAt?: string;
  [extra: string]: unknown;
}

/* ---------- Company date (A1): shown as "26 Nov 2026"; the date field gives yyyy-mm-dd. ---------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A day from "2026-11-26" or "26 Nov 2026"; undefined when it is not a real day. */
export function parseCompanyDate(text: string): { y: number; m: number; d: number } | undefined {
  const t = text.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const shown = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(t);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (shown) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === shown[2].toLowerCase());
    if (mi < 0) return undefined;
    [y, m, d] = [Number(shown[3]), mi + 1, Number(shown[1])];
  } else return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || y > 2999 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return { y, m, d };
}

/** "26 Nov 2026". */
export function formatCompanyDate(day: { y: number; m: number; d: number }): string {
  return `${day.d} ${MONTHS[day.m - 1]} ${day.y}`;
}

/** "2026-11-26" for a date field, from a shown date; '' when there is none. */
export function companyDateToIso(shown: string | undefined): string {
  const day = shown ? parseCompanyDate(shown) : undefined;
  return day ? `${day.y}-${String(day.m).padStart(2, '0')}-${String(day.d).padStart(2, '0')}` : '';
}
