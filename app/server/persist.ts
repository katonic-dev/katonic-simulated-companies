// Keeps the data of the dummy back end on disk, so a restart of the back end (or of the laptop) keeps the runs,
// the companies of your own, their records and connections. Sessions are not kept: after a restart, sign in again.
//
// Each visitor has a store of their own (server/stores.ts) and so a file of their own, in .sicaya-state in the
// project folder (outside server/, so writing it never rebuilds the back end in dev):
//   .sicaya-state/<port>.json             the demo user, the one visitor of a laptop install (DEFAULT_OWNER)
//   .sicaya-state/<port>/<user id>.json   every other visitor
// One name per port, so the dev app, the rig and a test run never share data.
// store.reset() deletes the file of the visitor who asked; after POST /api/reset the app then writes that visitor's
// starting data, as it does after every change. On a hosted copy reset() leaves the file where it is (server/store.ts,
// keepFileOnReset): the starting data is written over it, so a save that fails loses nothing, and a person who is
// not invited never loses the file that is their place. A file is 1 to 3 MB: every company of the visitor, and the
// records of the companies they opened. SICAYA_PERSIST=0 turns all of this off (the e2e tests start from the seed).
import fs from 'node:fs';
import path from 'node:path';
import type { Company } from '../shared/types';
import { markStopped } from './real/executor';
import { holdsCompanyKey } from './real/supervisor';
import type { StoredRun } from './runs/engine';
import type { Store } from './store';

/** The slots that hold state of your own. The other slots are caches of seed files. */
const KEPT_SLOTS = ['records', 'connect', 'companyResets'];

export const PERSIST = process.env.SICAYA_PERSIST !== '0';

/** The visitor whose file keeps the name <port>.json: the demo user of server/data/users.json. */
export const DEFAULT_OWNER = 'demo';

/**
 * A user id is part of a file name, so it is small letters, digits, "-" and "_" only, 64 at most. No capitals: on
 * Windows two ids that differ only in case would share one file. Ids are made by the app, never typed by a visitor.
 */
export const OWNER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const OWNER_ID_RULE = 'A user id can hold only small letters, digits, "-" and "_".';

/** Whose data a store holds: a user id, or null for a store that is never saved. */
export type Owner = string | null;

export function stateFile(owner: string = DEFAULT_OWNER): string {
  if (!OWNER_ID.test(owner)) throw new Error(OWNER_ID_RULE);
  const port = process.env.SICAYA_PORT ?? process.env.PORT ?? 'dev';
  const dir = path.resolve(process.cwd(), '.sicaya-state');
  return owner === DEFAULT_OWNER ? path.join(dir, `${port}.json`) : path.join(dir, String(port), `${owner}.json`);
}

interface Saved {
  version: 1;
  savedAt: string;
  companies: [string, Company][];
  runs: [string, StoredRun][];
  slots: Record<string, unknown>;
}

// Maps and Sets inside the slots go to JSON and back as tagged arrays.
const replacer = (_k: string, v: unknown) =>
  v instanceof Map ? { __map: [...v.entries()] } : v instanceof Set ? { __set: [...v.values()] } : v;
const reviver = (_k: string, v: unknown) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as { __map?: [unknown, unknown][]; __set?: unknown[] };
    if (Array.isArray(o.__map) && Object.keys(o).length === 1) return new Map(o.__map);
    if (Array.isArray(o.__set) && Object.keys(o).length === 1) return new Set(o.__set);
  }
  return v;
};

/**
 * Read the saved data into a store just made from the seed. No file: the seed stays as it is.
 *
 * Saved data is never written over by starting data because a read went wrong:
 * - A file that cannot be read at this moment (the disk, a lock) THROWS. The caller answers with an error and tries
 *   again on the next request; the file stays as it is.
 * - A file that is read but does not hold valid saved data (broken JSON, another version) is MOVED ASIDE, to
 *   <file>.unreadable-<time>, and the seed stays as it is. A person can still look at what it held.
 */
export function restore(store: Store, exportSlots: (keys: string[]) => Map<string, unknown>, owner: Owner = DEFAULT_OWNER) {
  if (!PERSIST || owner === null) return;
  const file = stateFile(owner);
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  let companies: Map<string, Company>;
  let runs: Map<string, StoredRun>;
  let kept: Record<string, unknown>;
  try {
    const saved = JSON.parse(text, reviver) as Saved;
    if (saved?.version !== 1) throw new Error('It is not version 1 of the saved data.');
    companies = new Map(saved.companies);
    runs = new Map(saved.runs);
    kept = saved.slots ?? {};
    if (typeof kept !== 'object' || Array.isArray(kept)) throw new Error('Its slots are not an object.');
  } catch (err) {
    const aside = `${file}.unreadable-${Date.now()}`;
    fs.renameSync(file, aside);
    console.error(`The saved data in ${file} is not valid. It was moved to ${aside}; starting from the seed.`, err);
    return;
  }
  store.companies = companies;
  store.runs = runs;
  // A real run is played by the app itself, so one that was still running ended with the app before.
  for (const run of store.runs.values()) if (run.real && run.status === 'running') markStopped(run);
  const slots = exportSlots(KEPT_SLOTS);
  for (const key of KEPT_SLOTS) if (key in kept) slots.set(key, kept[key]);
}

/**
 * How a save ended:
 *   saved      the data is on disk
 *   off        nothing is kept on disk here (SICAYA_PERSIST=0, or a store that is never saved): not a fault
 *   too-large  the data is larger than `maxBytes`; nothing was written, the file saved before stays as it was
 *   failed     the data could not be written (the disk, a lock); the file saved before stays as it was
 */
export type SaveResult = 'saved' | 'off' | 'too-large' | 'failed';

/** Write the data now (atomically: a temp file, then a rename). True when the data is on disk. */
export function save(store: Store, exportSlots: (keys: string[]) => Map<string, unknown>, owner: Owner = DEFAULT_OWNER): boolean {
  return saveNow(store, exportSlots, owner) === 'saved';
}

/** True when this visitor has saved data on disk. */
export function hasSaved(owner: string): boolean {
  return PERSIST && fs.existsSync(stateFile(owner));
}

/** The saved file of a visitor as it is on disk now: its size, when it was last written, and a stamp that changes with it. */
export function savedStamp(owner: string): { stamp: string; bytes: number; savedAt: string } | null {
  if (!PERSIST) return null;
  try {
    const st = fs.statSync(stateFile(owner));
    return { stamp: `${st.mtimeMs}:${st.size}`, bytes: st.size, savedAt: new Date(st.mtimeMs).toISOString() };
  } catch {
    return null;
  }
}

/**
 * The companies and runs in the saved file of a visitor, read without making a store (server/activity.ts). Null
 * when there is no file, or it cannot be read or is not valid saved data: the file is left as it is.
 */
export function savedOf(owner: string): { companies: Company[]; runs: StoredRun[] } | null {
  if (!PERSIST) return null;
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile(owner), 'utf8')) as Saved;
    if (saved?.version !== 1 || !Array.isArray(saved.companies) || !Array.isArray(saved.runs)) return null;
    return { companies: saved.companies.map(([, c]) => c), runs: saved.runs.map(([, r]) => r) };
  } catch {
    return null;
  }
}

/** The ids of the visitors with saved data on disk that `which` takes (the demo user of a laptop is never one). */
export function savedOwners(which: (id: string) => boolean): string[] {
  if (!PERSIST) return [];
  const dir = path.dirname(stateFile('x'));
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter((id) => OWNER_ID.test(id) && which(id));
}

/** How much room the disk of the saved data has left, in bytes; null when that cannot be told. */
export function freeBytes(): number | null {
  let dir = path.dirname(stateFile('x'));
  // The folder may not be there yet: the nearest one above it that is, is on the same disk.
  for (let i = 0; i < 4 && !fs.existsSync(dir); i++) dir = path.dirname(dir);
  try {
    const st = fs.statfsSync(dir);
    const free = Number(st.bavail) * Number(st.bsize);
    return Number.isFinite(free) ? free : null;
  } catch {
    return null;
  }
}

/** As save(), saying how it ended. `maxBytes`: the most the data of this visitor may take (server/limits.ts). */
export function saveNow(store: Store, exportSlots: (keys: string[]) => Map<string, unknown>, owner: Owner = DEFAULT_OWNER, maxBytes?: number): SaveResult {
  if (!PERSIST || owner === null) return 'off';
  const file = stateFile(owner);
  const tmp = `${file}.${process.pid}.tmp`;
  const slots = exportSlots(KEPT_SLOTS);
  const saved: Saved = {
    version: 1,
    savedAt: new Date().toISOString(),
    companies: [...store.companies.entries()],
    runs: [...store.runs.entries()],
    slots: Object.fromEntries(KEPT_SLOTS.filter((k) => slots.has(k)).map((k) => [k, slots.get(k)])),
  };
  try {
    const text = JSON.stringify(saved, replacer);
    if (holdsCompanyKey(text)) {
      console.error('The data was not saved: it holds the key of a company.');
      return 'failed';
    }
    if (maxBytes !== undefined && Buffer.byteLength(text) > maxBytes) {
      console.error(`The data of ${owner} was not saved: it is ${(Buffer.byteLength(text) / 1_048_576).toFixed(1)} MB, more than one visitor keeps here.`);
      return 'too-large';
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
    return 'saved';
  } catch (err) {
    console.error(`The data could not be saved to ${file}.`, err);
    // The half-made file is not left behind; the file saved before stays as it was.
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* nothing more to do */
    }
    return 'failed';
  }
}

/**
 * A hosted copy, when it starts: remove the half-written files a process left behind when it was killed in the
 * middle of a save (a temp file that was never renamed, as large as one person's data). One process writes the folder
 * of a hosted copy, so when it starts every such file is a leftover. Returns how many were removed.
 */
export function sweepTemps(): number {
  if (!PERSIST) return 0;
  const dir = path.dirname(stateFile('x'));
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return 0;
  }
  let gone = 0;
  for (const name of names) {
    if (!/\.json\.[0-9]+\.tmp$/.test(name)) continue;
    try {
      fs.rmSync(path.join(dir, name));
      gone++;
    } catch {
      /* it stays; the person's next save writes over it */
    }
  }
  return gone;
}

export function forget(owner: Owner = DEFAULT_OWNER) {
  if (!PERSIST || owner === null) return;
  try {
    fs.rmSync(stateFile(owner), { force: true });
  } catch {
    /* nothing to forget */
  }
}
