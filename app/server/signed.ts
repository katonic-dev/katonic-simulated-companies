// Values a hosted copy hands to a browser and takes back later: who is signed in, and a sign-in that is on its way
// to Microsoft or Google and back. The browser can read such a value but cannot change it: it is the data as JSON
// followed by a keyed hash of it (HMAC-SHA256). The key is worked out from the session secret AND the purpose, so a
// value made for one purpose is never taken for another. Every value carries its own end time. The public address of
// the copy goes into the key as well (`scope`), so a value made by one copy is not taken by another copy that was
// given the same secret (a test copy beside the real one).
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface Signer {
  /** The data with an end time `lifeSeconds` from now, signed for this purpose. */
  seal(purpose: string, data: Record<string, unknown>, lifeSeconds: number): string;
  /** The data, or null when the value is missing, was changed, was made for another purpose, or is past its end time. */
  open<T extends Record<string, unknown>>(purpose: string, value: string | undefined): (T & { exp: number }) | null;
}

/** The longest value open() looks at. A cookie cannot be longer than about 4,000 characters. */
const LONGEST = 4096;

export function createSigner(secret: string, now: () => number = Date.now, scope = ''): Signer {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('The session secret needs at least 32 characters.');
  const keyOf = (purpose: string) => createHmac('sha256', secret).update(scope ? `sicaya:${scope}:${purpose}` : `sicaya:${purpose}`).digest();
  const hashOf = (purpose: string, body: string) => createHmac('sha256', keyOf(purpose)).update(body).digest('base64url');
  return {
    seal(purpose, data, lifeSeconds) {
      const body = Buffer.from(JSON.stringify({ ...data, exp: Math.floor(now() / 1000) + lifeSeconds }), 'utf8').toString('base64url');
      return `${body}.${hashOf(purpose, body)}`;
    },
    open<T extends Record<string, unknown>>(purpose: string, value: string | undefined): (T & { exp: number }) | null {
      if (typeof value !== 'string' || value.length === 0 || value.length > LONGEST) return null;
      const dot = value.indexOf('.');
      if (dot <= 0 || dot !== value.lastIndexOf('.')) return null;
      const body = value.slice(0, dot);
      // Compared as text, letter for letter, in a time that does not depend on where they differ.
      const given = Buffer.from(value.slice(dot + 1), 'utf8');
      const wanted = Buffer.from(hashOf(purpose, body), 'utf8');
      if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
      let data: unknown;
      try {
        data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      } catch {
        return null;
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      const exp = (data as { exp?: unknown }).exp;
      if (typeof exp !== 'number' || !Number.isFinite(exp) || exp * 1000 <= now()) return null;
      return data as T & { exp: number };
    },
  };
}
