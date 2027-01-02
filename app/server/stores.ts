// One store per visitor. A store (server/store.ts) holds ONE visitor's companies, runs and records. This file makes a
// visitor's store the first time they ask for something (from the seed, then from their saved file) and keeps it in
// memory while they use the app, so nobody sees or changes what another visitor did. The people and the templates are
// the same for everyone and are read once.
//
// Memory: a visitor's store takes about 5 MB (measured 26 Dec 2026, with the records of one company open). At most
// SICAYA_STORES_IN_MEMORY stores (40 unless set) stay in memory. When one more visitor comes, the stores nobody used
// for SICAYA_STORE_IDLE_SECONDS (60 unless set) are written to disk and leave memory, the longest unused first; such a
// visitor's data comes back from their file the next time they ask. A store leaves memory only when its data is safely
// on disk (so with SICAYA_PERSIST=0 nothing ever leaves) and never while a request of its visitor is still being
// answered. When more visitors than the limit are at work at the same time, the limit gives way, but only so far:
// at half as many again (60 unless set otherwise) a store that is on disk and not in the middle of a request leaves
// memory however lately it was used, and when none can leave, the visitor who has none in memory is asked to try
// again in a moment (Unavailable "busy", answered as 503). So the memory the stores take has a ceiling.
//
// A hosted copy (it has limits, server/limits.ts) differs in three ways:
// - Memory is counted in bytes as well as in people. One person holds from 2.4 MB to 27 MB (memoryOf), and Node
//   gives a process in a 512 MB container a heap of 259 MB, so "60 people" says too little. The data of all people in
//   memory stays under a ceiling, 45% of the heap unless set (heapBytes); from two thirds of it the people who were
//   away for SICAYA_STORE_IDLE_SECONDS leave first. It is checked when a person comes and after every request, since
//   a person's data grows while they are at work. What a person takes is an estimate, not a measurement: a test
//   (e2e-hosted/guards.spec.ts) holds it against the real heap, so it fails when the starting data outgrows it.
// - Leaving memory costs nothing there. The app writes every change to disk before it answers (server/app.ts), so
//   what a person was told is kept is on disk already; what is in memory beside it is only what a read worked out,
//   which is worked out again. So the data leaves without being written, and a disk that is full never keeps it in
//   memory. (Should a refused change have left something behind, the store is marked and written once as it leaves;
//   a request the app itself failed on, a 500, leaves nothing: its store is dropped. On a laptop a store is written
//   before it leaves, as before.)
// - A person who is not invited (their id is told by `isNewcomer`) gets a store for the first time only while fewer
//   such people than the limit hold data here and the disk has room; their file is written at once, so each of them
//   counts from the first moment (Unavailable "full" otherwise).
//
// On a laptop there is one visitor, the demo user, and so one store: nothing changes there.
// Real mode (server/real) runs ONE program per real company for the whole process, so it is for one visitor only;
// a real run writes to its store after the request has answered, so in real mode no store ever leaves memory.
import v8 from 'node:v8';
import { readSeed } from './data';
import { memoryOf, NEWCOMER_FREE_MB, Unavailable } from './limits';
import { forget as forgetFile, freeBytes, hasSaved, OWNER_ID, OWNER_ID_RULE, PERSIST, savedOwners, type SaveResult } from './persist';
import { MODE } from './real/mode';
import { createStore, loadTemplates, type Shared, type Store, type StoredUser } from './store';

export interface Stores {
  /** Everyone who can sign in: the users of server/data/users.json and the visitors added since. One list for the app. */
  users: StoredUser[];
  /**
   * The store of a visitor for the length of one request. Until done() is called the store cannot leave memory, so
   * the change the request makes, and its save, always land in the store that is in use. Call done() once the answer
   * is out, also when the visitor went away before it was.
   */
  use(userId: string): {
    store: Store;
    done: () => void;
    /** Write the visitor's data to disk now, and say how it ended (server/persist.ts). */
    keep: () => SaveResult;
    /**
     * The request may have changed the data and nothing was written (a change that was refused part of the way): on
     * a hosted copy the data is then written once more before it leaves memory.
     */
    unsaved: () => void;
    /**
     * Take the store out of memory WITHOUT saving it, so the visitor's next request starts from what is on disk: for
     * a change that could not be saved. After it, keep() of this store writes nothing.
     */
    drop: () => void;
  };
  /** The store of a visitor, outside a request (a test, a tool). Ask again each time: a store can leave memory in between. */
  of(userId: string): Store;
  /** For a request with nobody signed in (the /session routes): the people and the starting data. Never saved. */
  lobby: Store;
  /** Add a visitor, who can then be signed in. If the id is taken, the visitor who has it is returned as they are. */
  addUser(user: StoredUser): StoredUser;
  /** How many visitors have their store in memory now. */
  count(): number;
  /**
   * Whether a person who is not invited can be let in: "known" when they hold data here already, "room" when there
   * is room for one more, "full" when there is not. Always "room" where there are no limits.
   */
  roomFor(userId: string): 'known' | 'room' | 'full';
  /**
   * Delete everything a visitor keeps here, in memory and on disk, for good (a person the owners removed from a
   * hosted copy, once their data was kept for the set time: server/people.ts). False, and nothing is deleted, while
   * a request of that visitor is being answered.
   */
  forget(userId: string): boolean;
  /** The store of a visitor when it is in memory now, without bringing it there (server/activity.ts). */
  peek(userId: string): Store | undefined;
}

/** The limits of a hosted copy that the stores keep (server/limits.ts). */
export interface StoreLimits {
  /** The most the saved data of one person may take, in bytes. */
  dataBytes: number;
  /** How many people who are not invited may hold data here. */
  openPeople: number;
  /** True for the id of a person who is not invited. */
  isNewcomer: (userId: string) => boolean;
  /** The room left on the disk, in bytes, or null when it cannot be told. Default: the disk of the saved data. */
  freeBytes?: () => number | null;
  /** The most memory the data of all people in memory may take, in bytes. Default: 45% of the heap of this process. */
  memoryBytes?: number;
  /** About how much memory one store takes, in bytes. Default: memoryOf (server/limits.ts). */
  weigh?: (store: Store) => number;
}

/** The share of the heap that people's data may take: the rest is for the app itself and for what a request needs. */
export const MEMORY_SHARE = 0.45;
/**
 * How much the heap of this process holds of what lives long, in bytes: that is where people's data sits. V8 says how
 * large the WHOLE heap may get, which adds the room for short-lived objects. That room is a few MB when V8 sizes the
 * heap from the memory of the container (259 MB in a container of 512 MB: 256 and 3), but 192 MB on a large computer
 * where the long-lived part was set with --max-old-space-size: a heap "of 288 MB" then holds 96 MB of data, and a
 * ceiling worked out from 288 ends the process. So where that option is given, on the command line or in
 * NODE_OPTIONS, it is the number that counts.
 */
export function heapBytes(
  args: readonly string[] = [...(process.env.NODE_OPTIONS ?? '').split(/\s+/), ...process.execArgv],
  whole: number = v8.getHeapStatistics().heap_size_limit,
): number {
  let set = 0;
  for (let i = 0; i < args.length; i++) {
    const option = /^--max[-_]old[-_]space[-_]size(?:=(.*))?$/.exec(args[i]);
    if (!option) continue;
    const mb = Number(option[1] ?? args[i + 1]);
    // The last one given counts, as for Node itself; one that is no number changes nothing.
    if (Number.isInteger(mb) && mb > 0) set = mb * 1_048_576;
  }
  return set > 0 ? Math.min(set, whole) : whole;
}

export interface StoresOptions {
  /** How many stores stay in memory. Default: SICAYA_STORES_IN_MEMORY, else 40. */
  maxInMemory?: number;
  /** A store leaves memory only when nobody used it for this long. Default: SICAYA_STORE_IDLE_SECONDS, else 1 minute. */
  idleMs?: number;
  /** Real mode: no store ever leaves memory. Default: the mode of this process. */
  realMode?: boolean;
  /** The most stores in memory, whoever used them a moment ago. Default: half as many again as maxInMemory. */
  mostInMemory?: number;
  /** A hosted copy: its limits. Default: none. */
  limits?: StoreLimits;
  /** The clock, for the tests. */
  now?: () => number;
}

const wholeFromEnv = (name: string, least: number, otherwise: number): number => {
  const text = process.env[name];
  const n = text === undefined || text.trim() === '' ? NaN : Number(text);
  return Number.isInteger(n) && n >= least ? n : otherwise;
};

interface Kept {
  store: Store;
  usedAt: number;
  /** Requests of this visitor that are still being answered. */
  busy: number;
  /** A hosted copy: the store may hold something that is not on disk (see `unsaved` of use()). */
  unsaved: boolean;
  /** A hosted copy: about how much memory the store takes (weighed when it is made and after each request). */
  bytes: number;
}

export function createStores(options: StoresOptions = {}): Stores {
  const max = options.maxInMemory ?? wholeFromEnv('SICAYA_STORES_IN_MEMORY', 1, 40);
  const idleMs = options.idleMs ?? wholeFromEnv('SICAYA_STORE_IDLE_SECONDS', 0, 60) * 1000;
  const most = Math.max(max + 1, options.mostInMemory ?? Math.ceil(max * 1.5));
  const limits = options.limits;
  const realMode = options.realMode ?? MODE.ids.length > 0;
  const now = options.now ?? Date.now;
  const shared: Shared = { users: readSeed<StoredUser[]>('users.json'), templates: loadTemplates() };
  const byUser = new Map<string, Kept>();
  // A hosted copy counts memory in bytes too; elsewhere there is no such ceiling and nothing is weighed.
  const weigh = limits ? (limits.weigh ?? memoryOf) : null;
  const mostBytes = limits ? (limits.memoryBytes ?? Math.floor(heapBytes() * MEMORY_SHARE)) : Infinity;
  const manyBytes = (mostBytes * 2) / 3;
  let bytes = 0;
  const weighAgain = (kept: Kept) => {
    if (!weigh) return;
    const now = weigh(kept.store);
    bytes += now - kept.bytes;
    kept.bytes = now;
  };
  const remove = (id: string, kept: Kept) => {
    if (byUser.get(id) !== kept) return;
    byUser.delete(id);
    bytes -= kept.bytes;
    kept.bytes = 0;
  };
  const checked = (id: string) => {
    if (typeof id !== 'string' || !OWNER_ID.test(id)) throw new Error(OWNER_ID_RULE);
    return id;
  };
  /** The store leaves memory, if it can: true when it did. */
  const leave = (id: string, kept: Kept): boolean => {
    if (limits) {
      // A hosted copy: what the person was told is kept is on disk already. Something that may not be (the rest of a
      // change that was refused) is written once more; the store leaves whether that write works or not, so a disk
      // that is full never holds people's data in memory.
      if (kept.unsaved) kept.store.keep?.(limits.dataBytes);
      remove(id, kept);
      return true;
    }
    // Elsewhere only data that is safely on disk leaves memory.
    if (kept.store.save?.() !== true) return false;
    remove(id, kept);
    return true;
  };
  const resting = (idleFor: number, at: number) =>
    [...byUser.entries()].filter(([, kept]) => kept.busy === 0 && at - kept.usedAt >= idleFor).sort((a, b) => a[1].usedAt - b[1].usedAt);
  /** The ceiling: whoever is not in the middle of a request leaves, the longest unused first, used lately or not. */
  const underCeiling = (at: number, people: number): boolean => {
    const over = () => byUser.size >= people || bytes >= mostBytes;
    if (!over()) return true;
    for (const [id, kept] of resting(0, at)) {
      if (!over()) break;
      leave(id, kept);
    }
    return !over();
  };
  /** Make room for one more store: the stores unused for long enough leave memory, the longest unused first. */
  const makeRoom = (at: number) => {
    if (!PERSIST || realMode) return;
    const many = () => byUser.size >= max || bytes >= manyBytes;
    if (!many()) return;
    for (const [id, kept] of resting(idleMs, at)) {
      if (!many()) break;
      leave(id, kept);
    }
    if (!underCeiling(at, most)) throw new Unavailable('busy');
  };
  /** The people who are not invited and hold data here: on disk, or (where nothing is kept on disk) in memory. */
  const newcomers = (): number => {
    if (!limits) return 0;
    const onDisk = new Set(savedOwners(limits.isNewcomer));
    for (const id of byUser.keys()) if (limits.isNewcomer(id)) onDisk.add(id);
    return onDisk.size;
  };
  const roomFor = (userId: string): 'known' | 'room' | 'full' => {
    if (!limits || !limits.isNewcomer(userId)) return 'room';
    if (byUser.has(userId) || hasSaved(userId)) return 'known';
    if (newcomers() >= limits.openPeople) return 'full';
    const free = PERSIST ? (limits.freeBytes ?? freeBytes)() : null;
    return free !== null && free < NEWCOMER_FREE_MB * 1_048_576 ? 'full' : 'room';
  };
  /** The visitor's store, made from the seed and their saved file when it is not in memory. */
  const keptOf = (userId: string): Kept => {
    const at = now();
    let kept = byUser.get(checked(userId));
    if (!kept) {
      const room = roomFor(userId);
      if (room === 'full') throw new Unavailable('full');
      makeRoom(at);
      // Throws when the visitor's saved file cannot be read at this moment (server/persist.ts): nothing is kept then,
      // so the next request tries again and their file is never written over with the starting data.
      // On a hosted copy the store starts with everything it holds on disk, or with the starting data alone.
      kept = { store: createStore(userId, shared, { keepFileOnReset: Boolean(limits) }), usedAt: at, busy: 0, unsaved: !limits, bytes: 0 };
      // A person who is not invited and has no file: their file is written now, so they count among the people who
      // hold data from this moment. No file, no place. That is a person here for the first time, and also one whose
      // file was there but did not hold valid saved data: it was moved aside just now (server/persist.ts), and
      // without a new file they would lose their place as soon as their data left memory.
      if (limits?.isNewcomer(userId) && !hasSaved(userId) && kept.store.keep?.(limits.dataBytes) === 'failed') throw new Unavailable('full');
      byUser.set(userId, kept);
      weighAgain(kept);
    }
    kept.usedAt = at;
    return kept;
  };
  return {
    users: shared.users,
    lobby: createStore(null, shared),
    use(userId) {
      const kept = keptOf(userId);
      kept.busy++;
      let open = true;
      const mine = () => byUser.get(userId) === kept;
      return {
        store: kept.store,
        done: () => {
          if (!open) return;
          open = false;
          kept.busy--;
          kept.usedAt = now();
          // The request may have opened more (the records of a company): weigh the store again, and when everybody's
          // data together passed the ceiling, the people who are not being answered leave memory.
          if (limits && PERSIST && mine()) {
            weighAgain(kept);
            underCeiling(kept.usedAt, Infinity);
          }
        },
        // A store that was dropped holds a change its visitor was told is gone: it is never written again.
        keep: () => {
          if (!mine()) return 'failed';
          const how = kept.store.keep?.(limits?.dataBytes) ?? 'off';
          if (how === 'saved') kept.unsaved = false;
          return how;
        },
        unsaved: () => {
          kept.unsaved = true;
        },
        drop: () => remove(userId, kept),
      };
    },
    // Outside a request nobody says when the data changed, so it counts as not on disk.
    of: (userId) => {
      const kept = keptOf(userId);
      kept.unsaved = true;
      return kept.store;
    },
    addUser(user) {
      const known = shared.users.find((u) => u.id === checked(user.id));
      if (known) return known;
      shared.users.push(user);
      return user;
    },
    count: () => byUser.size,
    roomFor: (userId) => roomFor(checked(userId)),
    peek: (userId) => byUser.get(checked(userId))?.store,
    forget(userId) {
      const kept = byUser.get(checked(userId));
      if (kept) {
        if (kept.busy > 0) return false;
        remove(userId, kept);
      }
      forgetFile(userId);
      return true;
    },
  };
}
