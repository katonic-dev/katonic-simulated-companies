// The record of a hosted copy: one line for each thing that happens on it, kept for its owners (the Activity screen).
//
// server/activity.ts works its figures out from what each person keeps today. That says nothing of the past: a run a
// person deleted is gone from it, and nobody can tell how many people signed up in a week, or who came back. So a
// copy that has owners writes one line the moment one of these happens:
//
//   signed-in        a person signed in. `first`: the copy never saw them before, so this is a sign-up. `way`
//   refused          somebody was turned away at sign-in. `why`: not-invited, blocked or full. Nobody is named
//   company-started  `company`; `own` when it is a company of the person's own
//   company-made     a company of the person's own was made; `company` is the one it was started from
//   company-reset    `company`, `own`
//   run-started      `run`, `company`, `own`, `agent` ("own", or the id of an agent template), `cases`, and for a
//                    scripted run how its cases are going to end: `passed`, `failed`, `none`
//   run-stopped      `run`, and how many of its cases had ended: `passed`, `failed`, `none`
//   started-again    the person put their data back to the start
//   limit-reached    `limit`: companies, cases-a-run, cases-a-minute, pace or saved-data. Once an hour for each
//   invited, removed, blocked, unblocked    what an owner did on the People screen; `about` is the person
//
// What a line holds: the time, the person (their user id) and ids that ship with the app. Never anything a person
// typed: a company of their own is named by the company it was started from, and `put` below drops every value
// that is not a short id or a small whole number. The sign-in page tells people what is kept (SignInPage.tsx).
//
// Where: <state folder>/_record/<year>-<month>.jsonl, one file a month, a line added at the end each time (a name
// no user id can have, server/persist.ts). The copy keeps SICAYA_RECORD_KEEP_MONTHS months of it, this month
// included (13 unless set): a month that is further back is deleted, so no line is kept longer than that many
// months. Where nothing is saved (SICAYA_PERSIST=0, the tests) the lines live in memory.
//
// When the saved data of a removed person is deleted for good (server/people.ts), their lines stay as counts
// (`forget`): under a name made up on the spot in place of their user id, which anyone who holds their address
// could work out; with the time cut to the day and without the id of a run; and the lines an owner wrote about
// them no longer say whom they were about. Nothing in the record says any more whose lines they were. On a copy
// with few people an owner may still guess it from the days.
//
// Who is "active" in a week: a person who signed in, started or made a company, or started a run in it. A line
// that says a limit was reached, or that something was stopped or reset, is kept and does not count: an open page
// can reach a limit with nobody at it.
//
// The figures the screen shows are kept in memory and added to with every line, so a look at the screen reads no
// file. They are worked out from the files once, when the app starts.
//
// The record never stops the app: a line that cannot be written is left out, and said in the log once an hour.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PERSIST, stateFile } from './persist';
import type { RecordSums } from '../shared/types';

export const RECORD_KINDS = [
  'signed-in',
  'refused',
  'company-started',
  'company-made',
  'company-reset',
  'run-started',
  'run-stopped',
  'started-again',
  'limit-reached',
  'invited',
  'removed',
  'blocked',
  'unblocked',
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
/** What an owner did: it is kept, and it is not the owner using the copy. */
const OWNER_ACTS: ReadonlySet<string> = new Set(['invited', 'removed', 'blocked', 'unblocked']);
/** What makes a person active in a week: they came in, or they started something. */
const ACTIVE: ReadonlySet<string> = new Set(['signed-in', 'company-started', 'company-made', 'run-started']);
const REFUSALS = ['not-invited', 'blocked', 'full'] as const;
export type Refusal = (typeof REFUSALS)[number];

export interface RecordFields {
  first?: true;
  way?: string;
  why?: Refusal;
  company?: string;
  own?: true;
  run?: string;
  agent?: string;
  cases?: number;
  passed?: number;
  failed?: number;
  none?: number;
  limit?: string;
  about?: string;
}
export interface RecordLine extends RecordFields {
  /** When, as an ISO time of UTC. */
  t: string;
  /** Who: a user id. Not there on a line that names nobody. */
  p?: string;
  k: RecordKind;
}

/** How far a person got: 0 signed in, 1 started a company, 2 started a run, 3 ran their own agent. */
export type Step = 0 | 1 | 2 | 3;

/** The part of an answer the record reads: express's `res`. */
interface Answer {
  locals: Record<string, unknown>;
}

export interface ActivityRecord {
  keepMonths: number;
  /** Write a line now. `person` is a user id; undefined for a line that names nobody. */
  add(person: string | undefined, kind: RecordKind, fields?: RecordFields): void;
  /** A limit turned this person away: written once an hour for each person and limit. */
  limit(person: string, limit: string): void;
  /** Hold a line until the change it belongs to is on disk (server/app.ts calls `flush` then). */
  note(res: Answer, kind: RecordKind, fields?: RecordFields): void;
  /** The change is on disk: write the lines its route noted. */
  flush(res: Answer, person: string): void;
  /** True when the record holds a line of this person's own. */
  knows(person: string): boolean;
  /** How far this person got and in how many weeks they were here. Undefined: no line of their own. */
  of(person: string): { step: Step; weeks: number } | undefined;
  /** Runs started on this day of UTC (yyyy-mm-dd). */
  runsOn(day: string): number;
  sums(): RecordSums;
  /** Every line, in the order it was written: oldest first, but for the lines of a deleted person, whose time is cut to the day. */
  lines(): Iterable<RecordLine>;
  /**
   * The data of this person was deleted for good: their lines stay as counts, and nothing in them says any more
   * whose they were. False when a file could not be rewritten, so that it is tried again.
   */
  forget(person: string): boolean;
}

export interface RecordOptions {
  keepMonths: number;
  /** Where the files are kept. Default: beside the saved data; null keeps every line in memory. */
  dir?: string | null;
  now?: () => number;
  log?: (line: string) => void;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** The weeks the screen shows. */
export const RECORD_WEEKS = 12;
/**
 * The most lines one person writes in a day (UTC); past it the rest of their day is left out. A line is about 150
 * bytes, so one person adds 75 KB a day at the very most, whatever they do.
 */
export const LINES_A_DAY = 500;
/** The most lines a day that name nobody (people turned away at sign-in). */
export const NAMELESS_A_DAY = 500;
/** Where nothing is saved: the most lines held in memory; past it the oldest go. */
export const MEMORY_LINES = 50_000;

/**
 * How a line names a company: by its id when it ships with the app. A company of a person's own carries a name and
 * an id the person typed, so it is named by the company it was started from, and marked `own`.
 */
export function companyFields(company: { id: string; own?: unknown; startsFrom?: unknown }, byId: (id: string) => { own?: unknown } | undefined): RecordFields {
  if (!company.own) return { company: company.id };
  const from = typeof company.startsFrom === 'string' ? byId(company.startsFrom) : undefined;
  return { ...(from && !from.own ? { company: company.startsFrom as string } : {}), own: true };
}

/** The columns of the record as a file for a spreadsheet (GET /api/activity/record.csv). */
export const RECORD_COLUMNS = ['time', 'person', 'what', 'company', 'own_company', 'agent', 'cases', 'passed', 'failed', 'no_result', 'run', 'limit', 'why', 'way', 'sign_up', 'about'] as const;

/** One value of that file. A value a spreadsheet would read as a formula gets an apostrophe in front. */
function cell(value: string | number | undefined): string {
  if (value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One line of the record as a row of that file. `names`: the address of each person the copy knows, by user id. */
export function csvRow(line: RecordLine, names: ReadonlyMap<string, string>): string {
  const who = (id: string | undefined) => (id === undefined ? undefined : (names.get(id) ?? id));
  return `${[
    line.t,
    who(line.p),
    line.k,
    line.company,
    line.own ? 'yes' : undefined,
    line.agent,
    line.cases,
    line.passed,
    line.failed,
    line.none,
    line.run,
    line.limit,
    line.why,
    line.way,
    line.first ? 'yes' : undefined,
    who(line.about),
  ]
    .map(cell)
    .join(',')}\r\n`;
}

export function recordDir(): string {
  return path.join(path.dirname(stateFile('x')), '_record');
}

const MONTH_FILE = /^(\d{4})-(\d{2})\.jsonl$/;
/** What a value of a line may be: an id that ships with the app or that the app made. Nothing a person typed fits. */
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const TEXT_FIELDS = ['way', 'why', 'company', 'run', 'agent', 'limit', 'about'] as const;
const COUNT_FIELDS = ['cases', 'passed', 'failed', 'none'] as const;
const FLAG_FIELDS = ['first', 'own'] as const;

/** The fields of a line, each checked: what is not a short id, a small whole number or `true` is left out. */
function put(fields: RecordFields | undefined): RecordFields {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  const given = fields as Record<string, unknown>;
  for (const key of FLAG_FIELDS) if (given[key] === true) out[key] = true;
  for (const key of TEXT_FIELDS) {
    const value = given[key];
    if (typeof value === 'string' && ID.test(value)) out[key] = value;
  }
  for (const key of COUNT_FIELDS) {
    const value = given[key];
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1_000_000) out[key] = value;
  }
  return out;
}

/** A line read from a file, or null when it is not one this file writes. */
function lineOf(text: string): RecordLine | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { t, p, k } = raw as Record<string, unknown>;
  if (typeof t !== 'string' || !Number.isFinite(Date.parse(t)) || typeof k !== 'string' || !(RECORD_KINDS as readonly string[]).includes(k)) return null;
  if (p !== undefined && (typeof p !== 'string' || !ID.test(p))) return null;
  return { t: new Date(Date.parse(t)).toISOString(), ...(p ? { p } : {}), k: k as RecordKind, ...put(raw as RecordFields) };
}

const dayNo = (at: number): number => Math.floor(at / DAY);
/** Weeks start on Monday (UTC). Day 0, 1 Jan 1970, was a Thursday. */
const weekNo = (day: number): number => Math.floor((day + 3) / 7);
const mondayOf = (week: number): string => new Date((week * 7 - 3) * DAY).toISOString().slice(0, 10);
const monthNo = (iso: string): number => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

interface PersonSums {
  weeks: Set<number>;
  company: boolean;
  made: boolean;
  run: boolean;
  template: boolean;
  own: boolean;
}
interface WeekSums {
  signUps: number;
  runs: number;
  refused: number;
  active: Set<string>;
}

export function createRecord(options: RecordOptions): ActivityRecord {
  const dir = options.dir === undefined ? (PERSIST ? recordDir() : null) : options.dir;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.log(line));
  const { keepMonths } = options;
  /** The lines, where nothing is saved. */
  let memory: RecordLine[] = [];

  // The figures, added to with every line.
  let since: string | undefined;
  let signUps = 0;
  let people = new Map<string, PersonSums>();
  let weeks = new Map<number, WeekSums>();
  let runsByDay = new Map<string, number>();
  let refused: Record<Refusal, number> = { 'not-invited': 0, blocked: 0, full: 0 };
  /** Every id a kept line names, as the person or as the one an owner's line is about. */
  let named = new Set<string>();
  // Lines in the files that are not lines of the record: what a write that was cut short left behind. There is
  // hardly ever one. `forget` looks in them for an id; past a few, or a long one, it looks through the files.
  let brokenLines: string[] = [];
  let brokenMany = false;
  // The lines of today, for each person ('' for the lines that name nobody), and when a limit was last written.
  let today = '';
  let linesToday = new Map<string, number>();
  const limitAt = new Map<string, number>();
  /** The file whose last write failed: its end is put right before the next line goes anywhere. */
  let torn: string | null = null;
  /** The made-up name of a person whose lines could not all be rewritten: the same one is used when it is tried again. */
  const halfGone = new Map<string, string>();

  const weekOf = (week: number): WeekSums => {
    let sums = weeks.get(week);
    if (!sums) weeks.set(week, (sums = { signUps: 0, runs: 0, refused: 0, active: new Set() }));
    return sums;
  };
  const fold = (line: RecordLine): void => {
    const at = Date.parse(line.t);
    if (!since || line.t < since) since = line.t;
    if (line.p) named.add(line.p);
    if (line.about) named.add(line.about);
    const week = weekNo(dayNo(at));
    if (line.k === 'refused') {
      weekOf(week).refused++;
      if (line.why && line.why in refused) refused[line.why]++;
      return;
    }
    // What an owner did on the People screen is kept, and is not that owner using the copy.
    if (!line.p || OWNER_ACTS.has(line.k)) return;
    let person = people.get(line.p);
    if (!person) people.set(line.p, (person = { weeks: new Set(), company: false, made: false, run: false, template: false, own: false }));
    // A limit reached, a run stopped, a company reset: kept, and not the person being active (see the top).
    if (!ACTIVE.has(line.k)) return;
    person.weeks.add(week);
    const sums = weekOf(week);
    sums.active.add(line.p);
    if (line.k === 'signed-in' && line.first) {
      signUps++;
      sums.signUps++;
    } else if (line.k === 'company-started') person.company = true;
    else if (line.k === 'company-made') person.made = true;
    else if (line.k === 'run-started') {
      person.run = true;
      if (line.agent === 'own') person.own = true;
      else person.template = true;
      sums.runs++;
      const day = line.t.slice(0, 10);
      runsByDay.set(day, (runsByDay.get(day) ?? 0) + 1);
    }
  };
  const count = (line: RecordLine): void => {
    if (line.t.slice(0, 10) !== today) return;
    const who = line.p ?? '';
    linesToday.set(who, (linesToday.get(who) ?? 0) + 1);
  };

  const monthFiles = (): string[] => {
    if (dir === null) return [];
    try {
      return fs.readdirSync(dir).filter((name) => MONTH_FILE.test(name)).sort();
    } catch {
      return [];
    }
  };
  /** The lines of one month file; a line that is not one of this file's is passed over, and handed to `bad`. */
  const read = (name: string, bad?: (text: string) => void): RecordLine[] => {
    const out: RecordLine[] = [];
    for (const text of fs.readFileSync(path.join(dir!, name), 'utf8').split('\n')) {
      if (!text.trim()) continue;
      const line = lineOf(text);
      if (line) out.push(line);
      else bad?.(text);
    }
    return out;
  };
  function* everyLine(bad?: (text: string) => void): Generator<RecordLine> {
    if (dir === null) {
      yield* memory;
      return;
    }
    for (const name of monthFiles()) {
      let lines: RecordLine[];
      try {
        lines = read(name, bad);
      } catch (err) {
        complain(`The record file ${name} could not be read.`, err);
        continue;
      }
      yield* lines;
    }
  }

  let complainedAt = -Infinity;
  const complain = (what: string, err: unknown): void => {
    if (now() - complainedAt < HOUR) return;
    complainedAt = now();
    console.error(`${what} The app goes on; the Activity screen misses what could not be kept.`, err);
  };

  /** Work the figures out again from every line that is kept. */
  const load = (): void => {
    since = undefined;
    signUps = 0;
    people = new Map();
    weeks = new Map();
    runsByDay = new Map();
    refused = { 'not-invited': 0, blocked: 0, full: 0 };
    named = new Set();
    brokenLines = [];
    brokenMany = false;
    today = new Date(now()).toISOString().slice(0, 10);
    linesToday = new Map();
    const bad = (text: string): void => {
      if (brokenLines.length < 200 && text.length <= 2000) brokenLines.push(text);
      else brokenMany = true;
    };
    for (const line of everyLine(bad)) {
      fold(line);
      count(line);
    }
  };

  /** A month further back than the copy keeps goes: it keeps `keepMonths` months, this one included. True when something went. */
  const dropOld = (): boolean => {
    const oldest = monthNo(new Date(now()).toISOString()) - (keepMonths - 1);
    if (dir === null) {
      const kept = memory.filter((line) => monthNo(line.t) >= oldest);
      const went = kept.length !== memory.length;
      memory = kept;
      return went;
    }
    let went = 0;
    for (const name of monthFiles()) {
      if (monthNo(name) >= oldest) continue;
      try {
        fs.rmSync(path.join(dir, name), { force: true });
        went++;
      } catch (err) {
        complain(`The record file ${name} is further back than the ${keepMonths} months this copy keeps and could not be deleted.`, err);
      }
    }
    if (went) log(`The record: ${went} ${went === 1 ? 'month was' : 'months were'} deleted. This copy keeps ${keepMonths} ${keepMonths === 1 ? 'month' : 'months'} of it, this month included.`);
    return went > 0;
  };

  /** Once a day, at the first line or look of the day: old months go, and the count of today's lines starts anew. */
  const newDay = (): void => {
    const day = new Date(now()).toISOString().slice(0, 10);
    if (day === today) return;
    today = day;
    linesToday = new Map();
    // A limit is written once an hour, also across midnight: only what is older than that is let go.
    for (const [key, at] of limitAt) if (now() - at >= HOUR) limitAt.delete(key);
    if (dropOld()) load();
  };

  /**
   * The end of a month file after a write that was cut short (the app was stopped, the disk was full): half a line
   * goes, and a whole line that lacks its line break gets it. So the next line always starts on a line of its own.
   */
  const mend = (file: string): void => {
    const size = fs.statSync(file).size;
    if (size === 0) return;
    const span = Math.min(size, 8192);
    const end = Buffer.alloc(span);
    const fd = fs.openSync(file, 'r');
    try {
      fs.readSync(fd, end, 0, span, size - span);
    } finally {
      fs.closeSync(fd);
    }
    if (end[span - 1] === 0x0a) return;
    const at = end.lastIndexOf(0x0a);
    if (lineOf(end.subarray(at + 1).toString('utf8'))) fs.appendFileSync(file, '\n');
    else if (at >= 0 || span === size) fs.truncateSync(file, size - span + at + 1);
    // No line break in sight: it stays, on a line of its own, and every read passes it over.
    else fs.appendFileSync(file, '\n');
  };

  /** The write before this failed, and may have left half a line: the end of that file is put right. Throws when it cannot be. */
  const heal = (): void => {
    if (torn === null) return;
    if (fs.existsSync(torn)) mend(torn);
    torn = null;
  };

  // A process that was stopped while it rewrote a month (`forget`) left a half-written copy behind: it goes now.
  // One that was stopped in the middle of a line left half a line at the end of the newest file: that goes too.
  if (dir !== null) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      /* no folder yet: nothing was ever written */
    }
    for (const name of names) {
      if (!name.endsWith('.tmp')) continue;
      try {
        fs.rmSync(path.join(dir, name), { force: true });
      } catch {
        /* not a file of the record: left alone */
      }
    }
    const newest = monthFiles().pop();
    if (newest) {
      try {
        mend(path.join(dir, newest));
      } catch (err) {
        complain(`The record file ${newest} could not be looked at.`, err);
      }
    }
  }
  dropOld();
  load();

  const add = (person: string | undefined, kind: RecordKind, fields?: RecordFields): void => {
    if (person !== undefined && !ID.test(person)) return;
    newDay();
    const who = person ?? '';
    const sofar = linesToday.get(who) ?? 0;
    if (sofar >= (person === undefined ? NAMELESS_A_DAY : LINES_A_DAY)) return;
    const line: RecordLine = { t: new Date(now()).toISOString(), ...(person ? { p: person } : {}), k: kind, ...put(fields) };
    if (dir === null) {
      memory.push(line);
      if (memory.length > MEMORY_LINES) memory = memory.slice(memory.length - MEMORY_LINES);
    } else {
      const file = path.join(dir, `${line.t.slice(0, 7)}.jsonl`);
      try {
        fs.mkdirSync(dir, { recursive: true });
        heal();
        fs.appendFileSync(file, `${JSON.stringify(line)}\n`);
      } catch (err) {
        torn ??= file;
        // Not in the figures either: what the screen shows is what is kept.
        complain('A line of the record could not be written.', err);
        return;
      }
    }
    linesToday.set(who, sofar + 1);
    fold(line);
  };

  return {
    keepMonths,
    add,

    limit(person, limit) {
      // First, so that a new day does not let go of what is set below.
      newDay();
      const key = `${person} ${limit}`;
      const at = now();
      if (at - (limitAt.get(key) ?? -Infinity) < HOUR) return;
      limitAt.set(key, at);
      add(person, 'limit-reached', { limit });
    },

    note(res, kind, fields) {
      const noted = (res.locals.recordNoted ??= []) as { kind: RecordKind; fields?: RecordFields }[];
      noted.push({ kind, fields });
    },

    flush(res, person) {
      const noted = res.locals.recordNoted as { kind: RecordKind; fields?: RecordFields }[] | undefined;
      if (!noted) return;
      delete res.locals.recordNoted;
      for (const { kind, fields } of noted) add(person, kind, fields);
    },

    knows: (person) => people.has(person),

    of(person) {
      const sums = people.get(person);
      if (!sums) return undefined;
      return { step: sums.own ? 3 : sums.run ? 2 : sums.company || sums.made ? 1 : 0, weeks: sums.weeks.size };
    },

    runsOn: (day) => runsByDay.get(day) ?? 0,

    sums() {
      newDay();
      const thisWeek = weekNo(dayNo(now()));
      const did = { startedCompany: 0, madeCompany: 0, startedRun: 0, ranTemplate: 0, ranOwn: 0, cameBack: 0 };
      for (const person of people.values()) {
        if (person.company) did.startedCompany++;
        if (person.made) did.madeCompany++;
        if (person.run) did.startedRun++;
        if (person.template) did.ranTemplate++;
        if (person.own) did.ranOwn++;
        if (person.weeks.size > 1) did.cameBack++;
      }
      return {
        ...(since ? { since } : {}),
        keepMonths,
        signUps,
        people: people.size,
        weeks: Array.from({ length: RECORD_WEEKS }, (_unused, i) => {
          const week = thisWeek - (RECORD_WEEKS - 1 - i);
          const sums = weeks.get(week);
          return { week: mondayOf(week), signUps: sums?.signUps ?? 0, active: sums?.active.size ?? 0, runs: sums?.runs ?? 0, refused: sums?.refused ?? 0 };
        }),
        did,
        refused: { notInvited: refused['not-invited'], blocked: refused.blocked, full: refused.full },
      };
    },

    lines: () => everyLine(),

    forget(person) {
      if (!ID.test(person)) return true;
      // Half a line left by a write that failed could hold their id: it goes first.
      try {
        heal();
      } catch (err) {
        complain("The end of a record file could not be put right, so a deleted person's id may still be in it. It is tried again.", err);
        return false;
      }
      // No line names them, and no broken line holds their id: nothing to do. (Asked for everybody whose data was
      // deleted, after every start: server/people.ts.)
      if (!named.has(person) && !brokenMany && !brokenLines.some((text) => text.includes(person))) return true;
      // A name made up here and now, in place of the id that anyone who holds their address could work out.
      const gone = halfGone.get(person) ?? `gone-${randomBytes(8).toString('hex')}`;
      const swap = (line: RecordLine): RecordLine => {
        let out = line;
        // A line of their own: the made-up name, the day without the time of day, and no id of a run.
        if (out.p === person) {
          const { run: _run, ...rest } = out;
          out = { ...rest, t: `${out.t.slice(0, 10)}T00:00:00.000Z`, p: gone };
        }
        // A line of an owner about them: it no longer says whom it was about.
        if (out.about === person) {
          const { about: _about, ...rest } = out;
          out = rest;
        }
        return out;
      };
      let whole = true;
      let changed = false;
      if (dir === null) {
        memory = memory.map(swap);
        changed = true;
      } else {
        for (const name of monthFiles()) {
          const file = path.join(dir, name);
          const tmp = `${file}.${process.pid}.tmp`;
          try {
            const text = fs.readFileSync(file, 'utf8');
            if (!text.includes(person)) continue;
            // Line by line, so that every other line stays as it is. Half a line that holds the id is no line of
            // the record, nothing reads it, and it goes.
            let next = text
              .split('\n')
              .flatMap((one) => {
                if (!one.includes(person)) return [one];
                const line = lineOf(one);
                return line ? [JSON.stringify(swap(line))] : [];
              })
              .join('\n');
            if (next && !next.endsWith('\n')) next += '\n';
            fs.writeFileSync(tmp, next);
            fs.renameSync(tmp, file);
            changed = true;
          } catch (err) {
            whole = false;
            complain(`The record file ${name} could not be rewritten to take a deleted person's id out of it. It is tried again.`, err);
            try {
              fs.rmSync(tmp, { force: true });
            } catch {
              /* nothing more to do */
            }
          }
        }
      }
      if (whole) halfGone.delete(person);
      else halfGone.set(person, gone);
      if (changed) load();
      return whole;
    },
  };
}
