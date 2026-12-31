import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { Blocked } from './blocked';
import type { Invited } from './invited';
import { plainAddress } from './invited';
import { OWNER_ID } from './persist';
import type { Signer } from './signed';
import type { StoredUser } from './store';
import type { User } from '../shared/types';

export const COOKIE = 'sicaya_session';

/**
 * A person who is not invited and came in through "Sign in with GitHub" where it is open to anyone
 * (SICAYA_GITHUB_OPEN): known by the lasting number of their GitHub account, never by an address.
 */
export interface Newcomer {
  via: 'github';
  /** The number of the account, as digits. */
  account: string;
}

/**
 * The other addresses a sign-in service vouched for beside the one the session names (a GitHub account has
 * several). A hosted session carries them so that the block list ends it by any of them, not only by the one it
 * names. As many as fit: twelve at the most and 1,000 letters in all, so the cookie stays small; an account with
 * more is ended by its number (a person who is not invited), or by the address its session names.
 */
export const ALSO_MOST = 12;
export const ALSO_LETTERS = 1000;
export function alsoOf(named: string, others: readonly string[] = []): string[] {
  const also: string[] = [];
  let letters = 0;
  for (const other of others) {
    const plain = plainAddress(other);
    if (!plain || plain === named || also.includes(plain)) continue;
    if (also.length >= ALSO_MOST || letters + plain.length > ALSO_LETTERS) break;
    also.push(plain);
    letters += plain.length;
  }
  return also;
}

export interface Sessions {
  /**
   * `newcomer`: on a hosted copy, a person who is not invited (see Newcomer). Without it the user is an invited address.
   * `others`: on a hosted copy, the other addresses the service vouched for at this sign-in (see alsoOf).
   */
  create(res: Response, user: User, newcomer?: Newcomer, others?: readonly string[]): void;
  destroy(req: Request, res: Response): void;
  /** Sets req.user (and req.sid) when the cookie names a live session. */
  read: (req: Request, _res: Response, next: NextFunction) => void;
  /** 401 unless signed in. Paths under /session pass. */
  require: (req: Request, res: Response, next: NextFunction) => void;
}

export function cookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      // A cookie with broken percent-encoding counts as no cookie (signed out), not as a server error.
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function publicUser(u: User): User {
  return { id: u.id, name: u.name, email: u.email };
}

/**
 * A cookie of a hosted copy, by its plain name. At an https address the name gets the prefix "__Host-", which makes
 * the browser take the cookie only from this very address, over https, never from a neighbouring address.
 */
export const cookieName = (plain: string, secure: boolean): string => (secure ? `__Host-${plain}` : plain);
const attributes = (secure: boolean): string => `HttpOnly; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`;
/** Set a cookie beside the others of this answer. `value` holds only letters a cookie may hold. */
export function setCookie(res: Response, name: string, value: string, maxAgeSeconds: number, secure: boolean): void {
  res.append('Set-Cookie', `${name}=${value}; ${attributes(secure)}; Max-Age=${maxAgeSeconds}`);
}
export function clearCookie(res: Response, name: string, secure: boolean): void {
  res.append('Set-Cookie', `${name}=; ${attributes(secure)}; Max-Age=0`);
}

/**
 * The user id of an invited person on a hosted copy, made from their address. It names their saved file
 * (server/persist.ts), so it holds only small letters, digits and "-", and it does not show the address.
 */
export function userIdOf(address: string): string {
  return `u-${createHash('sha256').update(address).digest('hex').slice(0, 32)}`;
}

/** The number of a GitHub account as the app takes it: digits, no leading zero, small enough to be a whole number. */
export const GITHUB_ACCOUNT = /^[1-9][0-9]{0,15}$/;

/**
 * The user id of a person who is not invited, on a hosted copy where GitHub is open to anyone: made from which GitHub
 * it is (server/github.ts, githubHomeOf) and the lasting number of their account there. It starts with "g-", the id
 * of an invited address with "u-", so the two can never be the same: a person who is not invited never holds the
 * data saved for an invited address.
 */
export function githubUserIdOf(home: string, account: string): string {
  return `g-${createHash('sha256').update(`${home} ${account}`).digest('hex').slice(0, 32)}`;
}

/** True for the user id of a person who is not invited (githubUserIdOf): the people the limits count (server/stores.ts). */
export const isNewcomerId = (userId: string): boolean => /^g-[0-9a-f]{32}$/.test(userId);

/** What the sessions of a hosted copy need (server/hosted.ts). */
export interface HostedSessions {
  signer: Signer;
  invited: Invited;
  /**
   * The block list (server/blocked.ts): a session ends at the next request when its address is on it, or, for a
   * person who is not invited, the number of their GitHub account. An invited session holds no account number.
   */
  blocked: Blocked;
  /**
   * Which GitHub is open to anyone (githubHomeOf), or null when "Sign in with GitHub" is for invited people only or
   * not there. Null also ends, at their next request, the sessions of people who came in while it was open.
   */
  githubOpen: string | null;
  /** How long a sign-in lasts. */
  days: number;
  /** The public address is https. */
  secure: boolean;
}

const require401: Sessions['require'] = (req, res, next) => {
  if (req.user || req.path === '/session' || req.path.startsWith('/session/')) return next();
  res.status(401).json({ error: 'Sign in to go on.' });
};

// Live sessions (sid -> user id) live for the whole process, outside createApp(), so that a rebuild
// of the back end in dev (a change under server/) keeps everyone signed in.
const g = globalThis as typeof globalThis & { __sicayaSessions?: Map<string, string> };
const live = (g.__sicayaSessions ??= new Map<string, string>());

/** One person on their own computer: a session is a random id kept in the memory of the process. */
function memorySessions(people: { users: StoredUser[] }): Sessions {
  return {
    create(res, user) {
      const sid = randomUUID();
      live.set(sid, user.id);
      res.append('Set-Cookie', `${COOKIE}=${sid}; HttpOnly; Path=/; SameSite=Lax`);
    },
    destroy(req, res) {
      const sid = cookieValue(req, COOKIE);
      if (sid) live.delete(sid);
      res.append('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
    },
    read(req, _res, next) {
      const sid = cookieValue(req, COOKIE);
      const userId = sid ? live.get(sid) : undefined;
      const user = userId ? people.users.find((u) => u.id === userId) : undefined;
      if (sid && user) {
        req.sid = sid;
        req.user = publicUser(user);
      }
      next();
    },
    require: require401,
  };
}

interface SessionData extends Record<string, unknown> {
  v: number;
  id: string;
  email: string;
  name: string;
  /** Only in the session of a person who is not invited (Newcomer): the service, and the number of the account. */
  via?: string;
  account?: string;
  /** The other addresses the service vouched for at the sign-in (alsoOf); left out when there is none. */
  also?: unknown;
}

/** The `also` of a session as it must be: nothing, or a short list of plain addresses, none twice, none the named one. */
const alsoHolds = (also: unknown, named: string): also is string[] | undefined =>
  also === undefined ||
  (Array.isArray(also) &&
    also.length > 0 &&
    also.length <= ALSO_MOST &&
    also.every((a, i) => typeof a === 'string' && plainAddress(a) === a && a !== named && also.indexOf(a) === i) &&
    also.join('').length <= ALSO_LETTERS);

/**
 * A hosted copy: the session is the cookie itself, signed by the app (server/signed.ts), so a restart signs nobody
 * out and nothing about sessions is kept in memory. It names the person's address, and every request checks that the
 * address is still on the invitation list: taking an address off the list signs that person out at their next
 * request. "Log out" clears the cookie in that browser.
 *
 * Where GitHub is open to anyone, the session of a person who is not invited names their GitHub account instead. It
 * is never checked against the list, and it is believed only while GitHub is still open to anyone on this copy.
 * A session is one kind or the other, said by the cookie itself: neither is ever read as the other.
 *
 * Either kind ends at the next request once its address, another address the service vouched for at the sign-in
 * (alsoOf), or the GitHub account of a person who is not invited, is on the block list (server/blocked.ts).
 */
function signedSessions(people: { users: StoredUser[]; addUser(user: StoredUser): StoredUser }, hosted: HostedSessions): Sessions {
  const name = cookieName(COOKIE, hosted.secure);
  const life = hosted.days * 24 * 60 * 60;
  return {
    create(res, user, newcomer, others) {
      const also = alsoOf(user.email, others);
      const data: SessionData = { v: 1, id: user.id, email: user.email, name: user.name, ...(newcomer ? { via: newcomer.via, account: newcomer.account } : {}), ...(also.length ? { also } : {}) };
      setCookie(res, name, hosted.signer.seal('session', data, life), life, hosted.secure);
    },
    destroy(_req, res) {
      clearCookie(res, name, hosted.secure);
    },
    read(req, _res, next) {
      const data = hosted.signer.open<SessionData>('session', cookieValue(req, name));
      const whole =
        data &&
        data.v === 1 &&
        typeof data.id === 'string' &&
        typeof data.email === 'string' &&
        typeof data.name === 'string' &&
        OWNER_ID.test(data.id) &&
        plainAddress(data.email) === data.email &&
        alsoHolds(data.also, data.email);
      // An invited address: no word of a service in the cookie, the id of that address, and the address on the list now.
      const invited = whole && data.via === undefined && data.account === undefined && data.id === userIdOf(data.email) && hosted.invited.has(data.email);
      // Not invited, through GitHub: only while GitHub is open to anyone, and only with the id of that very account.
      const newcomer =
        whole &&
        hosted.githubOpen !== null &&
        data.via === 'github' &&
        typeof data.account === 'string' &&
        GITHUB_ACCOUNT.test(data.account) &&
        data.id === githubUserIdOf(hosted.githubOpen, data.account);
      // The block list: the address the session names, every other address the service vouched for at the sign-in,
      // and for a person who is not invited the number of their account.
      const blocked =
        whole &&
        (hosted.blocked.address(data.email) ||
          (Array.isArray(data.also) && data.also.some((a) => hosted.blocked.address(a as string))) ||
          (typeof data.account === 'string' && hosted.blocked.account(data.account)));
      if (data && (invited || newcomer) && !blocked) {
        req.user = publicUser(people.addUser({ id: data.id, name: data.name, email: data.email }));
      }
      next();
    },
    require: require401,
  };
}

/**
 * `people` holds everyone who can sign in (the `users` of server/stores.ts, read when a request comes).
 * With `hosted`, sessions are signed cookies of invited people; without, they are kept in memory, as on a laptop.
 */
export function createSessions(people: { users: StoredUser[]; addUser(user: StoredUser): StoredUser }, hosted?: HostedSessions | null): Sessions {
  return hosted ? signedSessions(people, hosted) : memorySessions(people);
}
