// One person on their own computer. A laptop copy (not hosted) asks for no sign-in when the browser is on the same
// computer: the demo user is signed in by itself. From any other computer the demo account is closed, and the only
// way in is a password the person who started the app chose (SICAYA_PASSWORD). No password ships with the app.
import type { Request } from 'express';

/** The password of the demo user on this copy, chosen by who started it. Empty: there is none, and no form. */
export const LAPTOP_PASSWORD = (process.env.SICAYA_PASSWORD ?? '').trim();

/** Set when the visitor signed out, so a laptop copy shows the sign-in page and does not sign them in again by itself. */
export const OUT_COOKIE = 'sicaya_signed_out';

const LOCAL_SOCKETS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * True when the request comes from a browser on the computer the app runs on. All three must hold:
 * the connection is from this computer, the address typed names this computer (so a page elsewhere that points a
 * name at 127.0.0.1 does not count), and nothing passed the request on (a proxy in front means a copy someone shares).
 */
export function isLocalRequest(req: Request): boolean {
  if (!LOCAL_SOCKETS.has(req.socket?.remoteAddress ?? '')) return false;
  if (req.headers['x-forwarded-for'] !== undefined || req.headers.forwarded !== undefined) return false;
  const host = String(req.headers.host ?? '').toLowerCase();
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
  return LOCAL_NAMES.has(name) || name.endsWith('.localhost');
}
