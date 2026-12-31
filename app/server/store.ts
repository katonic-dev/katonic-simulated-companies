import fs from 'node:fs';
import path from 'node:path';
import type { Company, CompanyRow, Template, User } from '../shared/types';
import { dataDir, readSeed, readSeedIfExists } from './data';
import type { StoredRun } from './runs/engine';
import { DEFAULT_OWNER, forget, restore, save, saveNow, type Owner, type SaveResult } from './persist';

export interface StoredUser extends User {
  /** Missing or empty: this user cannot sign in with a password. */
  password?: string;
  demo?: boolean;
}

/** What every visitor's store shares with the others: the people, and the templates (never changed). */
export interface Shared {
  users: StoredUser[];
  templates: Map<string, Template>;
}

export interface Slot<T> {
  get(): T;
  set(value: T): void;
}

/**
 * The in-memory state of the dummy back end, for ONE visitor: each signed-in user has a store of their own
 * (server/stores.ts), so nobody sees or changes another visitor's companies, runs or records. Everything is seeded
 * from server/data and goes back to the seed on reset() (POST /api/reset). Sessions are not part of it.
 */
export interface Store {
  users: StoredUser[];
  /** Companies by id: a row of companies.json merged with its detail files (see loadCompanies). In seed order. */
  companies: Map<string, Company>;
  /** Runs by id: seeded from runs/*.json, plus the runs started since. */
  runs: Map<string, StoredRun>;
  /** Templates by id, seeded from templates.json (builder C2). POST /api/runs checks agent.templateId against it. */
  templates: Map<string, Template>;
  /**
   * State of your own, seeded lazily by init() and dropped on reset:
   *   const things = ctx.store.slot('things', () => readSeed<Thing[]>('things.json'));
   *   things.get(); things.set(next);
   */
  slot<T>(key: string, init: () => T): Slot<T>;
  /** What a slot holds now, without making it: undefined when nothing asked for it yet. */
  held?(key: string): unknown;
  /** Whose data this is: the user id, or null for a store that is never saved. */
  owner?: Owner;
  reset(): void;
  /** Write the data to disk now (server/persist.ts). Called after every change the API makes. True when it is on disk. */
  save?(): boolean;
  /** As save(), saying how it ended; `maxBytes` is the most this visitor's data may take (a hosted copy, server/limits.ts). */
  keep?(maxBytes?: number): SaveResult;
}

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deep merge: objects merge key by key; arrays and plain values of `b` replace those of `a`. */
export function deepMerge<T>(a: T, b: unknown): T {
  if (!isPlain(a) || !isPlain(b)) return (b === undefined ? a : b) as T;
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? deepMerge(out[k], v) : v;
  return out as T;
}

/**
 * The detail of one company, from every file that holds a part of it, merged in this order:
 *   server/data/companies/<id>.json        (lead: the frame's fields)
 *   server/data/companies/<id>/*.json      (one file per builder part, sorted by name, e.g.
 *                                           thornmere/cases.json, thornmere/systems.json, tarnwell/named.json)
 * Each top-level key should belong to one file; a later file replaces arrays and values of an earlier one.
 */
export function loadCompanyDetail(id: string): Partial<Company> | undefined {
  let detail: Partial<Company> | undefined = readSeedIfExists<Partial<Company>>(path.join('companies', `${id}.json`));
  const dir = path.join(dataDir, 'companies', id);
  if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      detail = deepMerge(detail ?? {}, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    }
  }
  return detail;
}

/** Ids of every company that has detail files: companies/<id>.json or companies/<id>/. */
function detailIds(): string[] {
  const dir = path.join(dataDir, 'companies');
  if (!fs.existsSync(dir)) return [];
  const ids = new Set<string>();
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) ids.add(e.name);
    else if (e.name.endsWith('.json')) ids.add(e.name.slice(0, -5));
  }
  return [...ids].sort();
}

export function loadCompanies(): Map<string, Company> {
  const rows = readSeed<CompanyRow[]>('companies.json');
  const map = new Map<string, Company>();
  for (const row of rows) map.set(row.id, { ...deepMerge(row as Company, loadCompanyDetail(row.id) ?? {}), id: row.id });
  // Detail files without a row are a company of its own (they must then carry every row field).
  for (const id of detailIds()) if (!map.has(id)) map.set(id, { ...(loadCompanyDetail(id) as Company), id });
  return map;
}

export function loadRuns(): Map<string, StoredRun> {
  const dir = path.join(dataDir, 'runs');
  const map = new Map<string, StoredRun>();
  if (!fs.existsSync(dir)) return map;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const run = readSeed<StoredRun>(path.join('runs', f));
    const id = run.id || f.slice(0, -5);
    map.set(id, { ...run, id, seeded: true });
  }
  return map;
}

export function loadTemplates(): Map<string, Template> {
  const list = readSeedIfExists<Template[]>('templates.json') ?? [];
  return new Map(list.map((t) => [t.id, t]));
}

/**
 * The store of one visitor, from the seed and then from that visitor's saved file (server/persist.ts).
 * `owner` is the user id; null makes a store that is never saved. With `shared`, the people and the templates are
 * the ones every store of this app shares (server/stores.ts); without it the store reads its own (a test, a tool).
 *
 * `keepFileOnReset` (a hosted copy, server/stores.ts): reset() leaves the saved file where it is. The app writes the
 * starting data over it before it answers (server/app.ts); if that write fails, the person still has what they had,
 * and a person who is not invited still has their place. Without it reset() deletes the file, as on a laptop.
 */
export function createStore(owner: Owner = DEFAULT_OWNER, shared?: Shared, options: { keepFileOnReset?: boolean } = {}): Store {
  const slots = new Map<string, unknown>();
  const store: Store = {
    owner,
    users: shared?.users ?? readSeed<StoredUser[]>('users.json'),
    companies: loadCompanies(),
    runs: loadRuns(),
    templates: shared?.templates ?? loadTemplates(),
    slot<T>(key: string, init: () => T): Slot<T> {
      return {
        get: () => {
          if (!slots.has(key)) slots.set(key, init());
          return slots.get(key) as T;
        },
        set: (value: T) => void slots.set(key, value),
      };
    },
    held: (key) => slots.get(key),
    // Back to the starting data, for this visitor only. The people are not part of a visitor's data.
    reset() {
      if (!shared) store.users = readSeed<StoredUser[]>('users.json');
      store.companies = loadCompanies();
      store.runs = loadRuns();
      store.templates = shared?.templates ?? loadTemplates();
      slots.clear();
      if (!options.keepFileOnReset) forget(owner);
    },
    save() {
      return save(store, () => slots, owner);
    },
    keep(maxBytes) {
      return saveNow(store, () => slots, owner, maxBytes);
    },
  };
  // The data saved before a restart of the back end, if any, replaces the seed (server/persist.ts).
  restore(store, () => slots, owner);
  return store;
}
