// The block list of a hosted copy (SICAYA_BLOCKED_FILE): who is never signed in, invited or not. It is how the owner
// stops ONE person where "Sign in with GitHub" is open to anyone, without closing it for everybody. A text file, one
// entry on each line; a line that starts with # is a note:
//
//   github:4242            a GitHub account, by its lasting number. The log names it at every sign-in of a person
//                          who is not invited: "Signed in, not invited: <address> (GitHub, 4242 <name>) as g-...".
//   someone@example.com    an address: no account that the sign-in service vouches this address for is signed in,
//                          at Microsoft, Google or GitHub.
//
// Block a GitHub account by its number: a person can add or drop an address at GitHub, the number stays.
//
// Like the invitation list (server/invited.ts) the file is read when the app starts and again whenever it changes
// (looked at every two seconds at most), so a line added counts without a restart. What a line does:
//   - nobody signs in with that account, or with that address, from then on;
//   - a person who is NOT invited is signed out at their next request by the number of their account (it is in their
//     session), and anybody is signed out at their next request by their address: the one their session names, or
//     another one the service vouched for when they signed in (a GitHub account has several; the session carries up
//     to twelve of them, server/session.ts). An address added to the account at GitHub AFTER the sign-in is not in
//     the session: it counts from the person's next sign-in.
// What a number does NOT do: sign out an INVITED person who came in through GitHub. Their session is the same
// whichever service they used and holds no account number (server/session.ts), and they can still sign in with
// Microsoft or Google. To keep an invited person out, take their address off the invitation list, or put the
// address here.
// The saved data of a blocked person stays on disk until the owner deletes the file of that id. For a person who is
// not invited that file is also their place among SICAYA_LIMIT_OPEN_PEOPLE: delete it to give the place to another.
// A copy without the setting has no block list. A copy WITH the setting does not start when the file cannot be read.
import fs from 'node:fs';
import { plainAddress } from './invited';

/** The number of a GitHub account: digits, no leading zero (as server/session.ts takes it). */
const ACCOUNT = /^github:([1-9][0-9]{0,15})$/i;

export interface BlockList {
  addresses: Set<string>;
  accounts: Set<string>;
  /** The numbers of the lines that are neither (line 1 is the first). */
  skipped: number[];
}

export function readBlockList(text: string): BlockList {
  const list: BlockList = { addresses: new Set(), accounts: new Set(), skipped: [] };
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const line = raw.replace(/(^|\s)#.*$/, '').trim();
      if (!line) return;
      const account = ACCOUNT.exec(line);
      const address = account ? null : plainAddress(line);
      if (account) list.accounts.add(account[1]);
      else if (address) list.addresses.add(address);
      else list.skipped.push(i + 1);
    });
  return list;
}

export interface Blocked {
  /** True when this address is on the block list as it is now. */
  address(address: string): boolean;
  /** True when this GitHub account (its number, as digits) is on the block list as it is now. */
  account(account: string): boolean;
  /** How many entries the list holds now. */
  count(): number;
}

export interface BlockedOptions {
  recheckMs?: number;
  now?: () => number;
  log?: (line: string) => void;
}

/** A copy without a block list: nobody is blocked. */
export const NOBODY_BLOCKED: Blocked = { address: () => false, account: () => false, count: () => 0 };

/**
 * The block list in `file`; null: there is none. Throws when the file cannot be read now. Later, a file that cannot
 * be read leaves the list as it was last read, and says so once: a person who was blocked stays blocked.
 */
export function createBlocked(file: string | null, options: BlockedOptions = {}): Blocked {
  if (file === null) return NOBODY_BLOCKED;
  const recheckMs = options.recheckMs ?? 2000;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.error(line));
  let list: BlockList = { addresses: new Set(), accounts: new Set(), skipped: [] };
  let stamp = '';
  let lookedAt = -Infinity;
  let failing = false;

  const read = (first: boolean) => {
    lookedAt = now();
    let text: string;
    let seen: string;
    try {
      const st = fs.statSync(file);
      seen = `${st.mtimeMs}:${st.size}:${st.ino}`;
      if (!first && !failing && seen === stamp) return;
      text = fs.readFileSync(file, 'utf8');
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      if (first) throw new Error(`The block list ${file} (SICAYA_BLOCKED_FILE) cannot be read: ${why}`);
      if (!failing) log(`The block list ${file} cannot be read (${why}). The list as it was last read stays in use.`);
      failing = true;
      return;
    }
    failing = false;
    stamp = seen;
    list = readBlockList(text);
    const n = list.addresses.size + list.accounts.size;
    const skipped = list.skipped.length;
    const skippedNote = skipped
      ? ` ${skipped === 1 ? 'Line' : 'Lines'} ${list.skipped.join(', ')} ${skipped === 1 ? 'is' : 'are'} neither a plain address nor "github:" and a number, and ${skipped === 1 ? 'was' : 'were'} left out.`
      : '';
    log(`Block list: ${n} ${n === 1 ? 'entry is' : 'entries are'} never signed in (${list.accounts.size} GitHub ${list.accounts.size === 1 ? 'account' : 'accounts'}, ${list.addresses.size} ${list.addresses.size === 1 ? 'address' : 'addresses'}).${skippedNote}`);
  };
  read(true);

  const fresh = () => {
    if (now() - lookedAt >= recheckMs) read(false);
  };
  return {
    address(address) {
      fresh();
      const plain = plainAddress(address);
      return plain !== null && list.addresses.has(plain);
    },
    account(account) {
      fresh();
      return list.accounts.has(account);
    },
    count() {
      fresh();
      return list.addresses.size + list.accounts.size;
    },
  };
}
