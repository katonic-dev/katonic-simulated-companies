// The invitation list of a hosted copy: the addresses that may sign in. A text file, one address on each line; a line
// that starts with # is a note. The file is read when the app starts and again whenever it changes (looked at every
// two seconds at most), so an address added or taken off counts without a restart. Taking an address off signs that
// person out at their next request (server/session.ts).
//
// An address here is plain: the letters a to z, digits and the usual signs, no spaces. It is compared in small letters
// and never "tidied" in any other way: dots and +tags stay as they are, and an address with a letter outside a to z
// (which could be made to look like another one) is not taken at all.
import fs from 'node:fs';

const PLAIN = /^[\x21-\x7e]+$/;
const ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

/** An address as the list and a sign-in compare it: trimmed, in small letters. Null when it is not a plain address. */
export function plainAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > 254 || !PLAIN.test(text)) return null;
  const lower = text.toLowerCase();
  return ADDRESS.test(lower) ? lower : null;
}

/** The addresses of a list, and the numbers of the lines that hold something else (line 1 is the first). */
export function readList(text: string): { addresses: Set<string>; skipped: number[] } {
  const addresses = new Set<string>();
  const skipped: number[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    // A note: the whole line, or what follows an address after a space.
    const line = raw.replace(/(^|\s)#.*$/, '').trim();
    if (!line) return;
    const address = plainAddress(line);
    if (address) addresses.add(address);
    else skipped.push(i + 1);
  });
  return { addresses, skipped };
}

export interface Invited {
  /** True when this address is on the list as it is now. */
  has(address: string): boolean;
  /** How many addresses are on the list as it is now. */
  count(): number;
  /** The addresses on the list as it is now. */
  addresses(): string[];
}

export interface InvitedOptions {
  /** How long the list is used before the file is looked at again. Default 2 seconds. */
  recheckMs?: number;
  /** The clock, for the tests. */
  now?: () => number;
  /** Where a line about the list goes. Default: the log of the process. */
  log?: (line: string) => void;
}

/**
 * The list in `file`. Throws when the file cannot be read now: a hosted copy does not start without its list.
 * Later, a file that cannot be read leaves the list as it was last read, and says so once.
 */
export function createInvited(file: string, options: InvitedOptions = {}): Invited {
  const recheckMs = options.recheckMs ?? 2000;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.error(line));
  let addresses = new Set<string>();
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
      if (first) throw new Error(`The invitation list ${file} cannot be read: ${why}`);
      if (!failing) log(`The invitation list ${file} cannot be read (${why}). The list as it was last read stays in use.`);
      failing = true;
      return;
    }
    failing = false;
    stamp = seen;
    const next = readList(text);
    addresses = next.addresses;
    const skippedNote = next.skipped.length
      ? ` ${next.skipped.length === 1 ? 'Line' : 'Lines'} ${next.skipped.join(', ')} ${next.skipped.length === 1 ? 'is' : 'are'} not a plain address and ${next.skipped.length === 1 ? 'was' : 'were'} left out.`
      : '';
    log(`Invitation list: ${addresses.size} ${addresses.size === 1 ? 'address' : 'addresses'} may sign in.${skippedNote}`);
  };
  read(true);

  const fresh = () => {
    if (now() - lookedAt >= recheckMs) read(false);
  };
  return {
    has(address) {
      fresh();
      const plain = plainAddress(address);
      return plain !== null && addresses.has(plain);
    },
    count() {
      fresh();
      return addresses.size;
    },
    addresses() {
      fresh();
      return [...addresses];
    },
  };
}
