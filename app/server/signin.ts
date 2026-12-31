// What the sign-in routes of a hosted copy share (server/routes/hosted.ts, server/routes/session.ts): the two short
// cookies of a sign-in, and where a person may be sent afterwards.
import type { Response } from 'express';
import type { HostedParts } from './context';
import type { WayId } from './hosted';
import { cookieName, setCookie } from './session';
import type { SignInNote } from '../shared/types';

/** A sign-in on its way to the sign-in service and back: which service, and the three secrets of this one sign-in. */
export const FLOW_COOKIE = 'sicaya_signin';
export const FLOW_PURPOSE = 'sign-in';
/** A sign-in is given this long to come back. */
export const FLOW_SECONDS = 10 * 60;
export interface Flow extends Record<string, unknown> {
  way: WayId;
  state: string;
  nonce: string;
  verifier: string;
  /** Where the person was going: a path of this app, or "". */
  next: string;
}

/** Why a sign-in did not end well, kept for the sign-in page to say once (GET /api/session/ways). */
export const NOTE_COOKIE = 'sicaya_signin_note';
export const NOTE_PURPOSE = 'sign-in-note';
export const NOTE_SECONDS = 2 * 60;

export function leaveNote(res: Response, hosted: HostedParts, note: SignInNote): void {
  const { secure } = hosted.config;
  setCookie(res, cookieName(NOTE_COOKIE, secure), hosted.signer.seal(NOTE_PURPOSE, { ...note }, NOTE_SECONDS), NOTE_SECONDS, secure);
}

/**
 * Where a person may be sent after signing in: `value` when it is a page of this app, else "". A full address, an
 * address of another site in any of its spellings ("//x", "/\x"), the API and the sign-in page itself are refused.
 */
export function safeNext(value: unknown, origin: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return '';
  // eslint-disable-next-line no-control-regex
  if (!value.startsWith('/') || value.startsWith('//') || /[\u0000-\u001f\u007f\\]/.test(value)) return '';
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return '';
  }
  if (url.origin !== origin) return '';
  // "/.//x" and "/a/..//x" lose their dots when read as an address and would come back as "//x": another site.
  if (url.pathname.startsWith('//')) return '';
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/sign-in')) return '';
  // Letters outside a to z grow when written into an address, and what comes back has to fit the cookie of the sign-in.
  const path = url.pathname + url.search + url.hash;
  return path.length > 512 ? '' : path;
}

/** The sign-in page, keeping where the person was going. */
export function signInPath(next: string): string {
  return next && next !== '/companies' ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}
