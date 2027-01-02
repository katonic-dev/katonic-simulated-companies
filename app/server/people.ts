// The people of a hosted copy, kept by its owners in the app (the People screen, server/routes/people.ts).
//
// Before this file the only way to let a person in was to change the invitation list on the computer the copy runs on
// (server/invited.ts), and the only way to stop one was the block list there (server/blocked.ts). Both files stay,
// and both still count. What the owners do on the People screen is laid over them:
//
//   invited   the address may sign in, whether the invitation list names it or not
//   removed   the address may not sign in, although the invitation list names it. Its saved data is kept for
//             SICAYA_REMOVED_KEEP_DAYS days (30 unless set) and deleted after that. Inviting the address again
//             before then gives the person their data back.
//   blocked   the address is never signed in, as if it were on the block list. Taken off again here.
//
// The owners are named in the settings of the copy (SICAYA_OWNERS), never in the app: nobody makes themselves an
// owner from a browser. An owner may always sign in, and can be neither removed nor blocked here. A copy without
// owners has no People screen and works as it did before.
//
// What the owners did is kept in one file beside the saved data of the people, <state folder>/_people.json (a name
// no user id can have, server/persist.ts). It is written before the owner is told "done"; a change that cannot be
// written is not made. The same file holds when each invited person first and last signed in. Where nothing is
// saved (SICAYA_PERSIST=0, the tests) all of it lives in memory.
import fs from 'node:fs';
import path from 'node:path';
import type { Blocked } from './blocked';
import { HttpError } from './context';
import { plainAddress, type Invited } from './invited';
import { hasSaved, PERSIST, stateFile } from './persist';
import { userIdOf } from './session';
import type { PersonRow, User } from '../shared/types';

/** Who did it, and when. */
interface Act {
  by: string;
  at: string;
}
interface Saved {
  version: 1;
  added: Record<string, Act>;
  removed: Record<string, Act & { dataGone?: string }>;
  blocked: Record<string, Act>;
  seen: Record<string, { first: string; last: string; name?: string; count?: number }>;
}
const empty = (): Saved => ({ version: 1, added: {}, removed: {}, blocked: {}, seen: {} });

/** The most addresses the owners can invite through the app. */
export const PEOPLE_MOST = 2000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface People {
  /** The invitation list as the whole app sees it: the file, and what the owners did here. */
  invited: Invited;
  /** The block list as the whole app sees it: the file, and the addresses the owners blocked here. */
  blocked: Blocked;
  /** True when the copy names this address as an owner. */
  isOwner(address: string): boolean;
  /** True when this signed-in person is an owner: an invited session of an owner's address. */
  isOwnerUser(user: User): boolean;
  /** True when the copy has owners, and so a People screen. */
  hasOwners(): boolean;
  /** How long the data of a removed person is kept, in days. */
  keepDays: number;
  /** Everyone the copy knows by address, owners first. `me` is the address of the owner who asks. */
  list(me: string): PersonRow[];
  invite(address: unknown, by: string): string;
  remove(address: unknown, by: string): string;
  block(address: unknown, by: string): string;
  unblock(address: unknown, by: string): string;
  /**
   * An invited person signed in just now. True when the copy never saw them before: no earlier sign-in, nothing
   * saved. Never fails a sign-in: what cannot be written is left out.
   */
  signedIn(address: string, name: string): boolean;
}

export interface PeopleOptions {
  /** The invitation list on the computer of the copy. */
  invited: Invited;
  /** The block list on the computer of the copy. */
  blocked: Blocked;
  owners: readonly string[];
  keepDays: number;
  /** Delete the saved data of this user id for good. False when it cannot be done right now. */
  forgetData: (userId: string) => boolean;
  /** Where the file is kept. Default: beside the saved data; null keeps everything in memory. */
  file?: string | null;
  now?: () => number;
  log?: (line: string) => void;
}

export function peopleFile(): string {
  return path.join(path.dirname(stateFile('x')), '_people.json');
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The saved file, checked entry by entry. Throws when it is not what this file writes. */
function read(file: string): Saved {
  if (!fs.existsSync(file)) return empty();
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  if (!isRecord(raw) || raw.version !== 1) throw new Error('It is not version 1 of the people file.');
  const out = empty();
  for (const part of ['added', 'removed', 'blocked'] as const) {
    const held = raw[part];
    if (!isRecord(held)) throw new Error(`Its "${part}" is not a list of addresses.`);
    for (const [address, act] of Object.entries(held)) {
      if (plainAddress(address) !== address || !isRecord(act) || typeof act.by !== 'string' || typeof act.at !== 'string') {
        throw new Error(`Its "${part}" holds an entry that is not an address with who and when.`);
      }
      out[part][address] = { by: act.by, at: act.at, ...(part === 'removed' && typeof act.dataGone === 'string' ? { dataGone: act.dataGone } : {}) };
    }
  }
  if (raw.seen !== undefined) {
    if (!isRecord(raw.seen)) throw new Error('Its "seen" is not a list of addresses.');
    for (const [address, s] of Object.entries(raw.seen)) {
      if (plainAddress(address) !== address || !isRecord(s) || typeof s.first !== 'string' || typeof s.last !== 'string') continue;
      out.seen[address] = { first: s.first, last: s.last, ...(typeof s.name === 'string' ? { name: s.name.slice(0, 200) } : {}), ...(typeof s.count === 'number' && Number.isInteger(s.count) && s.count > 0 ? { count: s.count } : {}) };
    }
  }
  return out;
}

/**
 * The people of a hosted copy. Throws when the people file is there and cannot be read or is not valid: a copy that
 * forgot whom its owners removed or blocked would let them back in, so it does not start.
 */
export function createPeople(options: PeopleOptions): People {
  const file = options.file === undefined ? (PERSIST ? peopleFile() : null) : options.file;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.log(line));
  const owners = new Set(options.owners);
  const base = options.invited;
  const baseBlocked = options.blocked;
  const keepMs = options.keepDays * DAY;
  let state: Saved;
  try {
    state = file === null ? empty() : read(file);
  } catch (err) {
    throw new Error(`The people file ${file} cannot be used: ${err instanceof Error ? err.message : String(err)} Nothing was changed. Put a file that is right in its place, or move it away to start with the invitation list alone.`);
  }

  /** Write `next` (a temp file, then a rename) and make it the state. False when it could not be written. */
  const write = (next: Saved): boolean => {
    if (file !== null) {
      const tmp = `${file}.${process.pid}.tmp`;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(tmp, JSON.stringify(next, null, 1));
        fs.renameSync(tmp, file);
      } catch (err) {
        console.error(`The people file ${file} could not be written.`, err);
        try {
          fs.rmSync(tmp, { force: true });
        } catch {
          /* nothing more to do */
        }
        return false;
      }
    }
    state = next;
    return true;
  };
  const copy = (): Saved => ({ version: 1, added: { ...state.added }, removed: { ...state.removed }, blocked: { ...state.blocked }, seen: { ...state.seen } });
  /** Make a change the owner asked for, or say that it was not made. */
  const change = (next: Saved): void => {
    if (!write(next)) throw new HttpError(500, 'The change could not be saved, so it was not made. Try again in a moment.');
  };

  // The data of a removed person goes once it was kept for the set time. Looked at once an hour at the most, when
  // somebody asks the app for something, and whenever an owner opens the People screen.
  let sweptAt = -Infinity;
  // The people whose data was marked as deleted before this start. A copy that stopped between marking a person and
  // deleting their data left the data behind, so each of them is deleted once more at the first look after a start:
  // deleting what is not there changes nothing.
  let marked: string[] | null = Object.entries(state.removed)
    .filter(([address, r]) => r.dataGone && !owners.has(address))
    .map(([address]) => address);
  const sweep = (force = false): void => {
    const at = now();
    if (!force && at - sweptAt < HOUR) return;
    sweptAt = at;
    if (marked) {
      const again = marked;
      marked = null;
      for (const address of again) {
        const r = state.removed[address];
        if (!r?.dataGone || options.forgetData(userIdOf(address))) continue;
        // Not deleted this time: the mark comes off, and the person is due again at the next look.
        const back = copy();
        const { dataGone: _gone, ...rest } = r;
        back.removed[address] = rest;
        write(back);
      }
    }
    const due = Object.entries(state.removed).filter(([address, r]) => !r.dataGone && !owners.has(address) && at - Date.parse(r.at) >= keepMs);
    if (due.length === 0) return;
    const next = copy();
    let gone = 0;
    for (const [address, r] of due) {
      // The person is marked first: should the app stop between the two steps, the file says the data is gone and
      // the data is deleted at the first look after the next start (`marked` above; forgetData on data that is
      // not there changes nothing).
      next.removed[address] = { ...r, dataGone: new Date(at).toISOString() };
    }
    if (!write(next)) return;
    for (const [address] of due) {
      if (options.forgetData(userIdOf(address))) gone++;
      else {
        // In use at this very moment, which a removed person's data should never be, or the record of the copy
        // could not be rewritten (server/record.ts): tried again at the next look.
        const back = copy();
        const { dataGone: _gone, ...rest } = back.removed[address];
        back.removed[address] = rest;
        write(back);
      }
    }
    if (gone) log(`People: the saved data of ${gone} removed ${gone === 1 ? 'person' : 'people'} was deleted, ${options.keepDays} days after they were removed.`);
  };

  const mayIn = (address: string): boolean => owners.has(address) || (!(address in state.removed) && (address in state.added || base.has(address)));
  const invited: Invited = {
    has(address) {
      sweep();
      const plain = plainAddress(address);
      return plain !== null && mayIn(plain);
    },
    count: () => invited.addresses().length,
    addresses: () => [...new Set([...owners, ...base.addresses(), ...Object.keys(state.added)])].filter(mayIn),
  };
  const blocked: Blocked = {
    address(address) {
      if (baseBlocked.address(address)) return true;
      const plain = plainAddress(address);
      return plain !== null && plain in state.blocked && !owners.has(plain);
    },
    account: (account) => baseBlocked.account(account),
    count: () => baseBlocked.count() + Object.keys(state.blocked).length,
  };

  /** The address an owner typed, as the lists hold it. */
  const addressOf = (value: unknown): string => {
    const plain = plainAddress(value);
    if (!plain) throw new HttpError(400, 'That is not an email address the app can take. Use a plain one, such as name@example.com.');
    return plain;
  };
  const notAnOwner = (address: string, what: string): void => {
    if (owners.has(address)) throw new HttpError(409, `${address} is an owner of this copy and cannot be ${what} here. Owners are named in the settings of the copy.`);
  };
  const stamp = (by: string): Act => ({ by, at: new Date(now()).toISOString() });

  return {
    invited,
    blocked,
    isOwner: (address) => owners.has(address),
    isOwnerUser: (user) => owners.has(user.email) && user.id === userIdOf(user.email),
    hasOwners: () => owners.size > 0,
    keepDays: options.keepDays,

    list(me) {
      sweep(true);
      const all = new Set([...owners, ...base.addresses(), ...Object.keys(state.added), ...Object.keys(state.removed), ...Object.keys(state.blocked)]);
      const rows: PersonRow[] = [];
      for (const address of all) {
        const seen = state.seen[address];
        const came = Boolean(seen) || hasSaved(userIdOf(address));
        const row: PersonRow = {
          address,
          role: owners.has(address) ? 'owner' : 'member',
          status: came ? 'signed-in' : 'invited',
          from: owners.has(address) ? 'settings' : base.has(address) ? 'list' : 'app',
          can: [],
          ...(seen?.name ? { name: seen.name } : {}),
          ...(seen ? { firstSeen: seen.first, lastSeen: seen.last, signIns: seen.count ?? 1 } : {}),
          ...(address === me ? { you: true } : {}),
        };
        if (row.role === 'owner') {
          // An owner on the block list of the computer is still kept out by it: the screen says so.
          if (baseBlocked.address(address)) Object.assign(row, { status: 'blocked', locked: true });
        } else if (baseBlocked.address(address)) {
          Object.assign(row, { status: 'blocked', locked: true });
        } else if (address in state.blocked) {
          Object.assign(row, { status: 'blocked', can: ['unblock'], by: state.blocked[address].by, at: state.blocked[address].at });
        } else if (address in state.removed) {
          const r = state.removed[address];
          Object.assign(row, { status: 'removed', can: ['invite', 'block'], by: r.by, at: r.at }, r.dataGone ? { dataGone: r.dataGone } : { dataUntil: new Date(Date.parse(r.at) + keepMs).toISOString() });
        } else if (mayIn(address)) {
          Object.assign(row, { can: ['remove', 'block'] }, address in state.added ? { by: state.added[address].by, at: state.added[address].at } : {});
        } else {
          // On no list any more (taken off the file on the computer, never invited here): not a person of this copy.
          continue;
        }
        rows.push(row);
      }
      return rows.sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || a.address.localeCompare(b.address));
    },

    invite(value, by) {
      const address = addressOf(value);
      if (owners.has(address)) throw new HttpError(409, `${address} is an owner of this copy and can sign in already.`);
      if (baseBlocked.address(address)) throw new HttpError(409, `${address} is on the block list in the settings of this copy. It has to be taken off there first.`);
      if (address in state.blocked) throw new HttpError(409, `${address} is blocked. Unblock it first.`);
      if (mayIn(address)) throw new HttpError(409, `${address} is invited already.`);
      const next = copy();
      const back = address in next.removed;
      const dataGone = back && Boolean(next.removed[address].dataGone);
      delete next.removed[address];
      // An address the invitation list of the computer names needs no entry here: it is in again as soon as it is
      // no longer removed.
      if (!base.has(address)) {
        if (Object.keys(next.added).length >= PEOPLE_MOST) throw new HttpError(409, `This copy holds ${PEOPLE_MOST.toLocaleString('en-GB')} invited addresses, the most it takes. Remove one first.`);
        next.added[address] = stamp(by);
      }
      change(next);
      log(`People: ${by} invited ${address}${back ? ' again' : ''}.`);
      return back ? (dataGone ? `${address} is invited again. Their earlier data was deleted, so they start anew.` : `${address} is invited again, with the data they had.`) : `${address} is invited.`;
    },

    remove(value, by) {
      const address = addressOf(value);
      notAnOwner(address, 'removed');
      if (!mayIn(address)) throw new HttpError(409, `${address} is not invited.`);
      const next = copy();
      delete next.added[address];
      next.removed[address] = stamp(by);
      change(next);
      log(`People: ${by} removed ${address}.`);
      return `${address} is removed and is signed out at their next step.`;
    },

    block(value, by) {
      const address = addressOf(value);
      notAnOwner(address, 'blocked');
      if (baseBlocked.address(address) || address in state.blocked) throw new HttpError(409, `${address} is blocked already.`);
      const next = copy();
      next.blocked[address] = stamp(by);
      change(next);
      log(`People: ${by} blocked ${address}.`);
      return `${address} is blocked and is signed out at their next step.`;
    },

    unblock(value, by) {
      const address = addressOf(value);
      if (!(address in state.blocked)) {
        if (baseBlocked.address(address)) throw new HttpError(409, `${address} is on the block list in the settings of this copy. It has to be taken off there.`);
        throw new HttpError(409, `${address} is not blocked.`);
      }
      const next = copy();
      delete next.blocked[address];
      change(next);
      log(`People: ${by} unblocked ${address}.`);
      return `${address} is no longer blocked.`;
    },

    signedIn(address, name) {
      const plain = plainAddress(address);
      if (!plain) return false;
      const at = new Date(now()).toISOString();
      const next = copy();
      const before = state.seen[plain];
      const first = !before && !hasSaved(userIdOf(plain));
      // A person seen before sign-ins were counted has signed in once at the least.
      next.seen[plain] = { first: before?.first ?? at, last: at, count: (before ? (before.count ?? 1) : 0) + 1, ...(name ? { name: name.slice(0, 200) } : {}) };
      write(next);
      return first;
    },
  };
}
