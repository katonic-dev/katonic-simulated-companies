// The limits of a hosted copy (SICAYA_HOSTED=1): how much one person can keep and do, so that one person, invited or
// not, cannot use up the memory or the disk the app shares with everyone. A laptop install has none: it is one
// person on their own computer.
//
// Each limit has a number it starts with and a setting that changes it. A setting that is not a whole number in its
// range stops the start, like every other setting of a hosted copy (server/hosted.ts).
//
//   SICAYA_LIMIT_COMPANIES        companies of their own one person keeps                       5
//   SICAYA_LIMIT_RUNS             runs one person keeps, beside the ones that ship with the app  100
//                                 (one more run and the oldest is dropped)
//   SICAYA_LIMIT_CASES_A_RUN      cases in one run                                              50
//   SICAYA_LIMIT_CASES_A_MINUTE   cases one person starts within a minute, over all their runs  200
//   SICAYA_LIMIT_BUSY_SECONDS     seconds of the app's time one person takes within a minute     15
//                                 (60 is no limit)
//   SICAYA_LIMIT_DATA_MB          the saved data of one person, in MB                           24
//   SICAYA_LIMIT_OPEN_PEOPLE      people who are NOT invited and hold data here (GitHub open     100
//                                 to anyone, SICAYA_GITHUB_OPEN=1); 0 lets no new one in
//
// What they are for:
// - Companies and runs are what a person adds; each is capped, so the data of one person stays small.
// - A run is scripted in full when it starts, and that takes the app's one thread: about 20 to 55 ms a case
//   (measured 26 Dec 2026, on Windows). A run of every case of a company (up to 1,577) held the app for 30 seconds,
//   for everybody. The largest case set has 50 cases and the pages start one set at a time, so 50 cases a run
//   refuses nothing the pages do; the cases a minute keep one person from taking the thread run after run.
// - The app answers everybody on that one thread, so whatever one person asks holds the others up for as long as it
//   takes. The busy seconds are each person's share of that time within a minute; past it they are asked to wait
//   (429). It covers everything, also what has no count of its own: putting their data back, saving a large file
//   (20 ms for a new person, 330 ms at 13 MB), loading their data back into memory (about 90 ms).
// - The data limit is the backstop for anything those caps miss: a change that would make a person's saved data
//   larger than the limit is not kept, and the person is told (server/app.ts).
// - The people limit, and the free space a new person needs (NEWCOMER_FREE_MB), keep the disk from filling with
//   accounts nobody invited (server/stores.ts).
// - Memory: the data of the people at work is held in memory, and what it takes is counted in bytes (memoryOf), not
//   in people: one person holds from 2.4 MB to 27 MB. Past the ceiling, data that is on disk leaves memory
//   (server/stores.ts).
// - A request body is read only for a signed-in person who is within their share, and is 64 KB at the most; and one
//   person has only so many answers under way at once (ANSWERS_AT_ONCE), so neither bodies nor answers that are not
//   read can pile up in memory for one person (server/app.ts).
//
// The limits are for ONE person. People acting together are not held by them: that takes the number of people who
// are not invited, the block list (server/blocked.ts), and a limit on requests in front of the app (the ingress).
import { HttpError } from './context';
import type { Store } from './store';

/**
 * A person was refused because they reached one of these limits. Answered like any other refusal; a copy that keeps
 * a record notes which limit it was (server/record.ts, server/app.ts).
 */
export class LimitReached extends HttpError {
  limit: string;
  constructor(status: number, message: string, limit: string) {
    super(status, message);
    this.limit = limit;
  }
}

export interface Limits {
  /** Companies of their own one person keeps. */
  companies: number;
  /** Runs one person keeps, beside the seeded ones. */
  runs: number;
  /** Cases in one run. */
  casesARun: number;
  /** Cases one person starts within a minute, over all their runs. */
  casesAMinute: number;
  /** Seconds of the app's time one person takes within a minute; 60 is no limit. */
  busySeconds: number;
  /** The saved data of one person, in MB. */
  dataMb: number;
  /** People who are not invited and hold data here. */
  openPeople: number;
}

/** A person who is not invited is let in for the first time only while the disk has this much room left. */
export const NEWCOMER_FREE_MB = 200;

interface LimitSetting {
  name: string;
  key: keyof Limits;
  least: number;
  most: number;
  start: number;
  what: string;
}

export const LIMIT_SETTINGS: readonly LimitSetting[] = [
  { name: 'SICAYA_LIMIT_COMPANIES', key: 'companies', least: 1, most: 1000, start: 5, what: 'how many companies of their own one person keeps' },
  { name: 'SICAYA_LIMIT_RUNS', key: 'runs', least: 1, most: 10000, start: 100, what: 'how many runs one person keeps' },
  { name: 'SICAYA_LIMIT_CASES_A_RUN', key: 'casesARun', least: 1, most: 2000, start: 50, what: 'how many cases one run holds' },
  { name: 'SICAYA_LIMIT_CASES_A_MINUTE', key: 'casesAMinute', least: 1, most: 100000, start: 200, what: 'how many cases one person starts within a minute' },
  { name: 'SICAYA_LIMIT_BUSY_SECONDS', key: 'busySeconds', least: 1, most: 60, start: 15, what: "how many seconds of the app's time one person takes within a minute (60 is no limit)" },
  // A person who has changed nothing holds a little over 1 MB already, so less than 4 MB would refuse every change.
  { name: 'SICAYA_LIMIT_DATA_MB', key: 'dataMb', least: 4, most: 1024, start: 24, what: 'the saved data of one person, in MB' },
  { name: 'SICAYA_LIMIT_OPEN_PEOPLE', key: 'openPeople', least: 0, most: 100000, start: 100, what: 'how many people who are not invited hold data here' },
];

/** The limits an environment asks for. What is wrong goes into `problems`, one sentence each; the start is then stopped. */
export function limitsOf(env: Record<string, string | undefined>, problems: string[]): Limits {
  const limits = {} as Limits;
  for (const s of LIMIT_SETTINGS) {
    const text = (env[s.name] ?? '').trim();
    limits[s.key] = s.start;
    if (text === '') continue;
    // Digits only: "1e3", "0x10", "5.0" and " 5 5" all mean the owner mistyped, and none is guessed at.
    const n = /^[0-9]{1,7}$/.test(text) ? Number(text) : NaN;
    if (Number.isInteger(n) && n >= s.least && n <= s.most) limits[s.key] = n;
    else problems.push(`${s.name} is "${text.slice(0, 40)}". It is ${s.what}: a whole number from ${s.least} to ${s.most} (${s.start} unless set).`);
  }
  // A run of as many cases as one run may hold has to fit into a minute, or it could never be started.
  if (limits.casesAMinute < limits.casesARun) {
    problems.push(`SICAYA_LIMIT_CASES_A_MINUTE (${limits.casesAMinute}) is less than SICAYA_LIMIT_CASES_A_RUN (${limits.casesARun}): a run of that many cases could never start.`);
  }
  return limits;
}

/** 409: the person has as many companies of their own as one person keeps here. */
export function checkCompanyRoom(store: Store, limits: Limits | undefined) {
  if (!limits) return;
  let own = 0;
  for (const c of store.companies.values()) if (c.own) own++;
  if (own >= limits.companies) throw new LimitReached(409, companiesFullText(limits.companies), 'companies');
}
export const companiesFullText = (most: number): string =>
  `You have ${most} ${most === 1 ? 'company' : 'companies'} of your own, the most one person keeps in this preview.`;

/** How many companies of their own the person can still make here; undefined where there is no limit. */
export function companyRoomLeft(store: Store, limits: Limits | undefined): number | undefined {
  if (!limits) return undefined;
  let own = 0;
  for (const c of store.companies.values()) if (c.own) own++;
  return Math.max(0, limits.companies - own);
}

const MINUTE = 60_000;
type Start = { at: number; cases: number };
/**
 * The cases a person started within the last minute: when, and how many. Kept by the person's user id, beside the
 * store and not in it: neither a reset of their data (POST /api/reset) nor their data leaving memory (the ceiling of
 * server/stores.ts, or a change that could not be saved) starts the minute again. It goes with a restart. A store
 * that is nobody's (a test, a tool) keeps its own.
 */
const startsByOwner = new Map<string, Start[]>();
const startsOfStore = new WeakMap<Store, Start[]>();
/** Within the last minute. An entry from "later" (a clock set back) is dropped, not counted for ever. */
const lately = (list: Start[], now: number): Start[] => list.filter((s) => now - s.at < MINUTE && s.at <= now);
const starts = (store: Store) => ({
  get: (): Start[] => (store.owner ? startsByOwner.get(store.owner) : startsOfStore.get(store)) ?? [],
  set: (list: Start[]) => {
    if (!store.owner) return void startsOfStore.set(store, list);
    if (list.length) startsByOwner.set(store.owner, list);
    else startsByOwner.delete(store.owner);
  },
});
/** People who started nothing within the last minute are forgotten, so the list stays as short as the people at work. */
const forgetOldStarts = (now: number) => {
  if (startsByOwner.size < 500) return;
  for (const [owner, list] of [...startsByOwner]) if (lately(list, now).length === 0) startsByOwner.delete(owner);
};

/**
 * Before a run is started (hosted copy): 400 when it holds more cases than one run may, 429 when with it the person
 * would have started more cases within a minute than one person may. `cases` is how many the request asks for.
 */
export function checkRunRoom(store: Store, limits: Limits | undefined, cases: number, now = Date.now()) {
  if (!limits) return;
  if (cases > limits.casesARun) {
    throw new LimitReached(400, `A run holds at most ${limits.casesARun} cases in this preview. Choose fewer cases, or run one case set at a time.`, 'cases-a-run');
  }
  const recent = lately(starts(store).get(), now);
  starts(store).set(recent);
  const started = recent.reduce((n, s) => n + s.cases, 0);
  if (started + cases > limits.casesAMinute) {
    throw new LimitReached(429, `You started ${started} cases within a minute, and this preview takes ${limits.casesAMinute}. Wait a minute, then start the run again.`, 'cases-a-minute');
  }
}

/** Of the runs a person keeps, the most cases over all of them: for each run of the limit, this many. */
export const KEPT_CASES_A_RUN = 20;

/**
 * A run was started: count its cases, and keep only the newest runs of the person: as many runs as the limit, and
 * no more cases over all of them than KEPT_CASES_A_RUN for each (so a hundred runs of fifty cases are not all kept).
 * The runs that ship with the app (seeded) are not counted and never dropped, nor is the run just started or a run
 * still playing. What a dropped run changed in the records of its company stays; its page and its proof are gone
 * ("There is no such run.").
 */
export function afterRunStart(store: Store, limits: Limits | undefined, newId: string, isPlaying: (id: string) => boolean, now = Date.now()) {
  if (!limits) return;
  const started = store.runs.get(newId);
  starts(store).set([...lately(starts(store).get(), now), { at: now, cases: started?.cases.length ?? 0 }]);
  forgetOldStarts(now);
  const own = [...store.runs.values()].filter((r) => !r.seeded);
  own.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : (a.seq ?? 0) - (b.seq ?? 0)));
  let runs = own.length;
  let cases = own.reduce((n, r) => n + r.cases.length, 0);
  const mostCases = limits.runs * KEPT_CASES_A_RUN;
  for (const run of own) {
    if (runs <= limits.runs && cases <= mostCases) break;
    if (run.id === newId || isPlaying(run.id)) continue;
    store.runs.delete(run.id);
    runs--;
    cases -= run.cases.length;
  }
}

/**
 * The app's time one person takes (a hosted copy). The app answers everybody on one thread, so the time it spends on
 * one person's requests is time everybody else waits. Each person gets `seconds` of it within any minute; while they
 * are over, they are asked to wait (429, server/app.ts). The request that takes them over is still answered, so a
 * person can pass the number by the length of one request. 60 seconds is no limit.
 * Kept by user id, in the memory of the process: a restart starts everybody afresh.
 */
export interface Share {
  /** How many seconds this person has to wait before their next request is served; 0 when it is served now. */
  wait(userId: string): number;
  /** The app spent `ms` on a request of this person. */
  add(userId: string, ms: number): void;
  /** How many people have time counted now. */
  count(): number;
}
export function createShare(seconds: number, now: () => number = Date.now): Share {
  const most = seconds * 1000;
  const spent = new Map<string, { at: number; ms: number }[]>();
  let swept = now();
  /** What the person took within the last minute; a person who took nothing is forgotten. */
  const recent = (userId: string, at: number): { at: number; ms: number }[] => {
    const list = spent.get(userId);
    if (!list) return [];
    const kept = list.filter((e) => at - e.at < MINUTE && e.at <= at);
    if (kept.length) spent.set(userId, kept);
    else spent.delete(userId);
    return kept;
  };
  return {
    wait(userId) {
      if (seconds >= 60) return 0;
      const at = now();
      const list = recent(userId, at);
      let total = list.reduce((n, e) => n + e.ms, 0);
      if (total < most) return 0;
      // Served again once enough of what they took is more than a minute old.
      for (const e of list) {
        total -= e.ms;
        if (total < most) return Math.max(1, Math.ceil((e.at + MINUTE - at) / 1000));
      }
      return 1;
    },
    add(userId, ms) {
      if (seconds >= 60 || !(ms > 0)) return;
      const at = now();
      if (at - swept >= MINUTE || at < swept) {
        swept = at;
        for (const id of [...spent.keys()]) recent(id, at);
      }
      const list = recent(userId, at);
      // One entry a second at most, so the list of a person never holds more than sixty.
      const last = list[list.length - 1];
      if (last && at - last.at < 1000) last.ms += ms;
      else {
        list.push({ at, ms });
        spent.set(userId, list);
      }
    },
    count: () => spent.size,
  };
}
export const SHARE_TEXT = 'You are using this preview faster than it serves one person. Wait a moment, then try again.';

/**
 * About how much memory the data of one person takes, in bytes: an estimate from what they hold, a little above what
 * was measured, so that the ceiling of server/stores.ts errs on the safe side. Measured on 26 Dec 2026 (MB of
 * 1,048,576 bytes), on the built app with twenty people and, for the parts, in one process:
 *   - a person who opened nothing: 1.78 MB (every company that ships with the app, and its cases);
 *   - after looking around Thornmere: 4.71 MB. Its 1,711 records are then held twice, as they started and as they
 *     are now: 1,800 bytes for each record of a company whose records are open;
 *   - a company of their own: 250 to 315 bytes a case (392,000 bytes for one started from Tarnwell, 1,577 cases),
 *     and its records when they are open. Five started from Thornmere, all open: 19.42 MB for the person;
 *   - a run they keep: by what it holds. Most cases are 200 to 330 bytes, but a case with a proof written out (the
 *     eleven Broker Query cases of Thornmere) is 2 to 4 KB, so a count of cases says too little. A run is weighed
 *     by its length as text: on the heap it took 1.55 times that as made and 1.45 times read back from a file (the
 *     heaviest runs one person can keep, a hundred of twenty cases: 2.95 MB as text, 4.57 MB on the heap);
 *   - the files of a company a person looked at (its tools on Connect, what Look inside shows beside a record, the
 *     products) are read into their store too: 0.3 MB as text for every company there is. They are part of the
 *     figure for a person, which is why that stands well above the 1.78 MB.
 * The estimate gives 2.38 MB, 5.48 MB and 21.6 MB for the first three, and 26.8 MB for a person who filled every
 * limit with the heaviest runs. A test holds it against the real heap (e2e-hosted/guards.spec.ts), also for a
 * person read back from their file: when the starting data grows past it, that test fails. Measure again then, and
 * raise these.
 */
export const PERSON_BYTES = 2_500_000;
export const RECORD_BYTES = 1_900;
export const OWN_CASE_BYTES = 320;
export const RUN_BYTES = 1_500;
/** What a run takes on the heap for each character of it as text: measured 1.55, and a little above. */
export const RUN_TEXT_SHARE = 1.7;
// A run is weighed once: it is scripted in full when it starts and what it holds does not grow after that. Kept
// beside the run, not in it, so nothing of this is saved; a run read back from a file is weighed again, once.
const runWeights = new WeakMap<object, { cases: number; bytes: number }>();
/** About how much memory one kept run takes, in bytes. */
export function runBytes(run: { cases: unknown[] }): number {
  const known = runWeights.get(run);
  if (known && known.cases === run.cases.length) return known.bytes;
  let text = 0;
  try {
    text = JSON.stringify(run)?.length ?? 0;
  } catch {
    /* a run that cannot be written as text weighs as its frame alone */
  }
  const bytes = RUN_BYTES + Math.ceil(text * RUN_TEXT_SHARE);
  runWeights.set(run, { cases: run.cases.length, bytes });
  return bytes;
}
export function memoryOf(store: Store): number {
  let ownCases = 0;
  for (const company of store.companies.values()) if (company.own) ownCases += company.cases?.length ?? 0;
  let runs = 0;
  for (const run of store.runs.values()) {
    if (run.seeded) continue;
    runs += runBytes(run);
  }
  let records = 0;
  const held = store.held?.('records');
  if (held instanceof Map) {
    for (const state of held.values() as Iterable<{ now?: unknown }>) {
      if (!(state?.now instanceof Map)) continue;
      for (const sets of state.now.values() as Iterable<unknown>) {
        if (!Array.isArray(sets)) continue;
        for (const set of sets as { records?: unknown }[]) if (Array.isArray(set?.records)) records += set.records.length;
      }
    }
  }
  return PERSON_BYTES + records * RECORD_BYTES + ownCases * OWN_CASE_BYTES + runs;
}

/**
 * The answers of one person that are not out yet (a hosted copy). An answer is made whole in memory and stays there
 * until the person's side has taken it; a person who asks and does not read would hold as many answers in memory as
 * they have connections, counted by nothing else. So one person has at most ANSWERS_AT_ONCE requests being answered
 * at the same moment; one more is asked to wait (429, server/app.ts). The pages ask for a handful at a time.
 * An answer counts from the request until it is handed to the system in full, or its connection is gone.
 */
export const ANSWERS_AT_ONCE = 24;
export interface Answering {
  writableFinished: boolean;
  destroyed: boolean;
  on(event: 'close', listener: () => void): unknown;
}
export interface Answers {
  /** True when this person has as many answers under way as one person may. */
  full(userId: string): boolean;
  /** One more answer of this person is under way, until it is out or its connection closes. */
  add(userId: string, res: Answering): void;
  /** How many answers of this person are under way now. */
  count(userId: string): number;
}
export function createAnswers(most: number = ANSWERS_AT_ONCE): Answers {
  const open = new Map<string, Set<Answering>>();
  /** The answers still under way; one that is out, or whose connection is gone, is forgotten even without its "close". */
  const live = (userId: string): number => {
    const set = open.get(userId);
    if (!set) return 0;
    for (const res of set) if (res.writableFinished || res.destroyed) set.delete(res);
    if (!set.size) open.delete(userId);
    return set.size;
  };
  return {
    full: (userId) => live(userId) >= most,
    add(userId, res) {
      const set = open.get(userId) ?? new Set<Answering>();
      open.set(userId, set);
      set.add(res);
      res.on('close', () => {
        set.delete(res);
        if (!set.size && open.get(userId) === set) open.delete(userId);
      });
    },
    count: live,
  };
}

/** The most a company of your own carries in settings: what the form sends is far below each of these. */
export const SETTINGS_MOST = 40;
export const SETTING_KEY_MOST = 64;
export const SETTING_VALUE_MOST = 400;

/** What a request that cannot be served now answers: 503, and when to try again. */
export class Unavailable extends Error {
  kind: 'busy' | 'full';
  constructor(kind: 'busy' | 'full') {
    super(kind === 'busy' ? BUSY_TEXT : FULL_TEXT);
    this.kind = kind;
  }
}
export const BUSY_TEXT = 'Sicaya is busy just now. Try again in a moment.';
// The words of the sign-in page for the same thing (src/pages/SignInPage.tsx): only a person who is not invited is ever told it.
export const FULL_TEXT = 'This preview is full for now: it holds as many people without an invitation as it has room for. Try again another day.';
export const NOT_SAVED_TEXT = 'Your change could not be saved, so it was not kept. Try again in a moment.';
/**
 * Beside `error` in an answer of 503 or 507 that the app itself wrote for the person to read. The pages show such a
 * sentence as it is; any other 5xx (the server failing, something in front of it) gets one plain sentence of their
 * own (src/api/client.ts).
 */
export const TOLD = { told: true } as const;
export const tooLargeText = (mb: number): string =>
  `Your data here would be larger than this preview keeps for one person (${mb} MB), so the change was not kept.`;
