// The hosted copy: the app at a public address, for invited people, who sign in with a Microsoft, Google or GitHub account.
// It is on only when this process has SICAYA_HOSTED=1. Off (the default) nothing here changes the app: one person on
// their own computer, with the demo account.
//
// A hosted copy starts only when everything it needs is set and right. A setting that is missing or wrong stops the
// start with a message naming it: the app never falls back to the demo account at a public address. The same holds
// when settings of a hosted copy are there and the switch is not: the app does not start.
//
//   SICAYA_HOSTED=1
//   SICAYA_PUBLIC_URL                 the address people open, such as https://app.example.com (https; no path)
//   SICAYA_SESSION_SECRET             at least 32 characters, made at random, kept secret; changing it signs everyone out
//   SICAYA_INVITED_FILE               the invitation list: a text file, one address on each line (server/invited.ts)
//   SICAYA_MICROSOFT_CLIENT_ID        with SICAYA_MICROSOFT_CLIENT_SECRET: "Sign in with Microsoft" (work or school accounts)
//   SICAYA_GOOGLE_CLIENT_ID           with SICAYA_GOOGLE_CLIENT_SECRET: "Sign in with Google"
//   SICAYA_GITHUB_CLIENT_ID           with SICAYA_GITHUB_CLIENT_SECRET: "Sign in with GitHub" (server/github.ts)
//   SICAYA_GITHUB_OPEN                1: ANYONE with a GitHub account may sign in with GitHub, invited or not. Unset
//                                     or 0: invited people only. It opens GitHub alone: Microsoft and Google stay
//                                     for invited people whatever it says.
//   SICAYA_SESSION_DAYS               how long a sign-in lasts, 1 to 30 days (7 unless set)
//   SICAYA_BLOCKED_FILE               the block list, if there is one: addresses and GitHub accounts that are never
//                                     signed in, invited or not (server/blocked.ts)
//   SICAYA_OWNERS                     the addresses of the owners, with a comma between them: they invite, remove
//                                     and block people on the People screen (server/people.ts). None: no such screen
//   SICAYA_REMOVED_KEEP_DAYS          how long the saved data of a removed person is kept, 1 to 365 days (30)
//   SICAYA_RECORD_KEEP_MONTHS         how many months of the record of what people did here are kept, this month
//                                     included, 1 to 60 (13): no line is kept longer. A copy with owners keeps a
//                                     record, for their Activity screen (server/record.ts)
//   SICAYA_LIMIT_...                  how much one person can keep and do here (server/limits.ts); each has a
//                                     number it starts with
//
// At least one of Microsoft, Google and GitHub is needed. SICAYA_MICROSOFT_AUTHORITY, SICAYA_GOOGLE_ISSUER and
// SICAYA_GITHUB_URL name another place to sign in than the usual one (a national cloud of Microsoft, or one tenant
// only; a GitHub Enterprise Server); the tests point them at a stand-in on this computer, which is taken only when
// the public address is on this computer too.

import { plainAddress } from './invited';
import { LIMIT_SETTINGS, limitsOf, type Limits } from './limits';

export type WayId = 'microsoft' | 'google' | 'github';

export interface WayConfig {
  id: WayId;
  /** The name on the button: "Sign in with <label>". */
  label: string;
  /**
   * Microsoft and Google: where the sign-in service describes itself, <issuer>/.well-known/openid-configuration.
   * GitHub: the address of GitHub itself, https://github.com unless set.
   */
  issuer: string;
  clientId: string;
  clientSecret: string;
}

export interface Hosted {
  /** The address people open: scheme and host only. */
  publicUrl: URL;
  /** True when the public address is https: cookies are then marked Secure. */
  secure: boolean;
  secret: string;
  sessionDays: number;
  invitedFile: string;
  ways: WayConfig[];
  /**
   * True when "Sign in with GitHub" is open to anyone with a GitHub account (SICAYA_GITHUB_OPEN=1). A person who is
   * not invited is then signed in as their GitHub account, with data of their own (server/routes/hosted.ts).
   */
  githubOpen: boolean;
  /** The block list (server/blocked.ts), or null when there is none. */
  blockedFile: string | null;
  /** The addresses of the owners (SICAYA_OWNERS): they keep the people on the People screen (server/people.ts). */
  owners: string[];
  /** How long the saved data of a removed person is kept, in days (SICAYA_REMOVED_KEEP_DAYS). */
  removedKeepDays: number;
  /** How many months of the record of what people did here are kept, this month included (SICAYA_RECORD_KEEP_MONTHS, server/record.ts). */
  recordKeepMonths: number;
  /** How much one person can keep and do here (server/limits.ts). */
  limits: Limits;
}

export const MICROSOFT_AUTHORITY = 'https://login.microsoftonline.com/organizations/v2.0';
export const GOOGLE_ISSUER = 'https://accounts.google.com';
export const GITHUB_URL = 'https://github.com';

/** The settings that only a hosted copy has. One of them without the switch means the switch was forgotten. */
const HOSTED_SETTINGS: readonly string[] = [
  'SICAYA_PUBLIC_URL',
  'SICAYA_SESSION_SECRET',
  'SICAYA_SESSION_DAYS',
  'SICAYA_INVITED_FILE',
  'SICAYA_MICROSOFT_CLIENT_ID',
  'SICAYA_MICROSOFT_CLIENT_SECRET',
  'SICAYA_MICROSOFT_AUTHORITY',
  'SICAYA_GOOGLE_CLIENT_ID',
  'SICAYA_GOOGLE_CLIENT_SECRET',
  'SICAYA_GOOGLE_ISSUER',
  'SICAYA_GITHUB_CLIENT_ID',
  'SICAYA_GITHUB_CLIENT_SECRET',
  'SICAYA_GITHUB_URL',
  'SICAYA_GITHUB_OPEN',
  'SICAYA_BLOCKED_FILE',
  'SICAYA_OWNERS',
  'SICAYA_REMOVED_KEEP_DAYS',
  'SICAYA_RECORD_KEEP_MONTHS',
  ...LIMIT_SETTINGS.map((s) => s.name),
];

const set = (value: string | undefined): string => (value ?? '').trim();

/** True for an address on this computer: localhost, 127.0.0.1, [::1], and names ending in .localhost. */
export function isLoopback(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' || host.endsWith('.localhost');
}

function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/**
 * What an environment asks for: null when the hosted copy is off, its settings when it is on and everything is right.
 * Throws one error that lists every setting that is missing or wrong.
 */
export function hostedOf(env: Record<string, string | undefined>): Hosted | null {
  const asked = set(env.SICAYA_HOSTED);
  if (asked === '' || asked === '0') {
    // Settings of a hosted copy without the switch: the copy was meant to be hosted, and the switch was forgotten,
    // misspelt or turned off. Starting now would put the open demo at a public address, so the app does not start.
    const left = HOSTED_SETTINGS.filter((name) => set(env[name]) !== '');
    if (left.length > 0) {
      const one = left.length === 1;
      throw new Error(
        `The hosted copy (SICAYA_HOSTED) cannot start:\n- SICAYA_HOSTED is ${asked === '' ? 'not set' : '0'}, but ${left.join(', ')} ${one ? 'is' : 'are'} set. ` +
          `Set SICAYA_HOSTED=1 for a hosted copy, or take ${one ? 'that setting' : 'those settings'} away: the app does not come up as the open demo by mistake.`,
      );
    }
    return null;
  }
  const problems: string[] = [];
  if (asked !== '1') problems.push(`SICAYA_HOSTED is "${asked}". It can only be 1 (a hosted copy) or 0 (not one).`);

  // The switches of the tests and of real mode never go with a hosted copy.
  if (set(env.SICAYA_TEST_VISITORS) === '1') problems.push('SICAYA_TEST_VISITORS=1 is set. It is for the tests only: it signs anyone in as anyone.');
  if (set(env.SICAYA_TEST_HOLDS) === '1') problems.push('SICAYA_TEST_HOLDS=1 is set. It is for the tests only: it lets a caller hold a run for ever.');
  if (set(env.SICAYA_REAL) !== '') problems.push('SICAYA_REAL is set. Real mode is for one person on their own computer.');

  let publicUrl: URL | null = null;
  const urlText = set(env.SICAYA_PUBLIC_URL);
  if (!urlText) {
    problems.push('SICAYA_PUBLIC_URL is missing. It is the address people open, such as https://app.example.com.');
  } else {
    publicUrl = parseUrl(urlText);
    if (!publicUrl || (publicUrl.protocol !== 'https:' && publicUrl.protocol !== 'http:')) {
      problems.push(`SICAYA_PUBLIC_URL "${urlText}" is not an address. It reads like https://app.example.com.`);
      publicUrl = null;
    } else if (publicUrl.username || publicUrl.password) {
      // Not repeated: what stands before the @ may be a password.
      problems.push('SICAYA_PUBLIC_URL holds a name or a password. It must be the address alone, such as https://app.example.com.');
      publicUrl = null;
    } else if (publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash || /[?#]/.test(urlText)) {
      problems.push(`SICAYA_PUBLIC_URL "${urlText}" must be the address alone, such as https://app.example.com: no path and no question mark.`);
      publicUrl = null;
    } else if (publicUrl.protocol !== 'https:' && !isLoopback(publicUrl)) {
      problems.push(`SICAYA_PUBLIC_URL "${urlText}" must start with https://. Plain http is taken only for an address on this computer.`);
      publicUrl = null;
    }
  }

  const secret = env.SICAYA_SESSION_SECRET ?? '';
  if (secret.length < 32) problems.push('SICAYA_SESSION_SECRET is missing or shorter than 32 characters. Make one at random and keep it secret.');
  // Long is not enough: a line of one letter, or a word typed over and over, can be guessed.
  else if (new Set(secret).size < 10) problems.push('SICAYA_SESSION_SECRET repeats a few characters, so it is not random. Make one at random, for example with "openssl rand -base64 48", and keep it secret.');

  let sessionDays = 7;
  const daysText = set(env.SICAYA_SESSION_DAYS);
  if (daysText) {
    const days = Number(daysText);
    if (Number.isInteger(days) && days >= 1 && days <= 30) sessionDays = days;
    else problems.push(`SICAYA_SESSION_DAYS is "${daysText}". It is a whole number of days from 1 to 30.`);
  }

  const invitedFile = set(env.SICAYA_INVITED_FILE);
  if (!invitedFile) problems.push('SICAYA_INVITED_FILE is missing. It is the invitation list: a text file with one address on each line.');

  const ways: WayConfig[] = [];
  const way = (id: WayId, label: string, prefix: string, issuerName: string, usual: string) => {
    const clientId = set(env[`${prefix}_CLIENT_ID`]);
    // Trimmed: a secret read from a file often ends with a line break, and the service would then refuse every sign-in.
    const clientSecret = set(env[`${prefix}_CLIENT_SECRET`]);
    if (!clientId && !clientSecret) return;
    if (!clientId || !clientSecret) {
      problems.push(`${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET go together: one is set and the other is missing.`);
      return;
    }
    const issuerText = set(env[issuerName]) || usual;
    const issuer = parseUrl(issuerText);
    if (issuer && (issuer.username || issuer.password)) {
      // The app's secret would go to whatever stands after the @. Not repeated: what stands before it may be a password.
      problems.push(`${issuerName} holds a name or a password. It is the address of the sign-in service alone.`);
      return;
    }
    if (!issuer || (issuer.protocol !== 'https:' && issuer.protocol !== 'http:') || issuer.search || issuer.hash || /[?#]/.test(issuerText)) {
      problems.push(`${issuerName} "${issuerText}" is not an address.`);
      return;
    }
    // A sign-in service on plain http is a stand-in for the tests: it is taken only when it is on this computer and
    // the public address is on this computer too.
    if (issuer.protocol !== 'https:' && !(isLoopback(issuer) && publicUrl && isLoopback(publicUrl))) {
      problems.push(`${issuerName} "${issuerText}" must start with https://.`);
      return;
    }
    ways.push({ id, label, issuer: issuerText.replace(/\/+$/, ''), clientId, clientSecret });
  };
  way('microsoft', 'Microsoft', 'SICAYA_MICROSOFT', 'SICAYA_MICROSOFT_AUTHORITY', MICROSOFT_AUTHORITY);
  way('google', 'Google', 'SICAYA_GOOGLE', 'SICAYA_GOOGLE_ISSUER', GOOGLE_ISSUER);
  way('github', 'GitHub', 'SICAYA_GITHUB', 'SICAYA_GITHUB_URL', GITHUB_URL);
  if (ways.length === 0 && !problems.some((p) => p.includes('_CLIENT_'))) {
    problems.push(
      'No way to sign in is set. Set SICAYA_MICROSOFT_CLIENT_ID and SICAYA_MICROSOFT_CLIENT_SECRET, or SICAYA_GOOGLE_CLIENT_ID and SICAYA_GOOGLE_CLIENT_SECRET, or SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET, or more than one pair.',
    );
  }

  // GitHub for anyone: said with the one word 1, and only where "Sign in with GitHub" is set up. Anything else than
  // 1, 0 or nothing is a mistake and never read as either: the owner meant something, and the app does not guess.
  const openText = set(env.SICAYA_GITHUB_OPEN);
  let githubOpen = false;
  if (openText === '1') {
    if (ways.some((w) => w.id === 'github')) githubOpen = true;
    else if (!problems.some((p) => p.includes('SICAYA_GITHUB_'))) {
      problems.push('SICAYA_GITHUB_OPEN=1 is set, but "Sign in with GitHub" is not: set SICAYA_GITHUB_CLIENT_ID and SICAYA_GITHUB_CLIENT_SECRET, or take SICAYA_GITHUB_OPEN away.');
    }
  } else if (openText !== '' && openText !== '0') {
    problems.push(`SICAYA_GITHUB_OPEN is "${openText.slice(0, 40)}". It can only be 1 (anyone with a GitHub account may sign in) or 0 (invited people only).`);
  }

  const blockedFile = set(env.SICAYA_BLOCKED_FILE) || null;

  // The owners: addresses with a comma or a space between them. They keep the people on the People screen. None: the
  // copy has no People screen, and people are let in and kept out with the two files alone.
  const owners: string[] = [];
  for (const word of set(env.SICAYA_OWNERS).split(/[\s,;]+/).filter(Boolean)) {
    const address = plainAddress(word);
    if (!address) problems.push(`SICAYA_OWNERS holds "${word.slice(0, 80)}", which is not a plain email address. It is the addresses of the owners, with a comma between them.`);
    else if (!owners.includes(address)) owners.push(address);
  }
  let removedKeepDays = 30;
  const keepText = set(env.SICAYA_REMOVED_KEEP_DAYS);
  if (keepText) {
    const days = Number(keepText);
    if (/^[0-9]+$/.test(keepText) && days >= 1 && days <= 365) removedKeepDays = days;
    else problems.push(`SICAYA_REMOVED_KEEP_DAYS is "${keepText.slice(0, 40)}". It is a whole number of days from 1 to 365: how long the data of a removed person is kept.`);
  }
  let recordKeepMonths = 13;
  const monthsText = set(env.SICAYA_RECORD_KEEP_MONTHS);
  if (monthsText) {
    const months = Number(monthsText);
    if (/^[0-9]+$/.test(monthsText) && months >= 1 && months <= 60) recordKeepMonths = months;
    else problems.push(`SICAYA_RECORD_KEEP_MONTHS is "${monthsText.slice(0, 40)}". It is a whole number of months from 1 to 60: how many months of the record of what people did here are kept, this month included.`);
  }
  const limits = limitsOf(env, problems);

  if (problems.length > 0 || !publicUrl) {
    throw new Error(`The hosted copy (SICAYA_HOSTED) cannot start:\n${problems.map((p) => `- ${p}`).join('\n')}`);
  }
  return { publicUrl, secure: publicUrl.protocol === 'https:', secret, sessionDays, invitedFile, ways, githubOpen, blockedFile, owners, removedKeepDays, recordKeepMonths, limits };
}
