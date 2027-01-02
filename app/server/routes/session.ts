// Sign in, who am I, sign out. Owned by the lead.
import { defineRoutes } from '../context';
import { OWNER_ID, OWNER_ID_RULE } from '../persist';
import { MODE } from '../real/mode';
import { clearCookie, cookieName, cookieValue, publicUser, setCookie } from '../session';
import { isLocalRequest, LAPTOP_PASSWORD, OUT_COOKIE } from '../local';
import { NOTE_COOKIE, NOTE_PURPOSE } from '../signin';
import type { SignInNote, SignInWays } from '../../shared/types';

/** On only under the app's own tests (playwright.config.ts). Never on a hosted copy: it signs anyone in as anyone. */
const TEST_VISITORS = process.env.SICAYA_TEST_VISITORS === '1';

const NOTE_KINDS: readonly SignInNote['kind'][] = ['not-invited', 'cancelled', 'expired', 'service', 'token', 'no-address', 'personal', 'guest', 'blocked', 'full'];

export default defineRoutes((router, { store, sessions, people, hosted }) => {
  // Who am I: { user }, or { user: null } when signed out (200 either way, so a signed-out page load logs no error).
  // A laptop copy asks for no sign-in from a browser on the same computer (server/local.ts): the demo user is signed
  // in here, by itself. Not after a sign-out, not where a password was chosen, and never on a hosted copy.
  router.get('/session', (req, res) => {
    if (!req.user && !hosted && !LAPTOP_PASSWORD && isLocalRequest(req) && cookieValue(req, OUT_COOKIE) === undefined) {
      const demo = people.users.find((u) => u.demo);
      if (demo) {
        sessions.create(res, demo);
        return void res.json({ user: publicUser(demo) });
      }
    }
    // An owner of a hosted copy is told so: the page then shows the People screen (server/people.ts).
    const owner = Boolean(req.user && hosted?.people.isOwnerUser(req.user));
    res.json({ user: req.user ? (owner ? { ...req.user, owner: true } : req.user) : null });
  });

  // How this copy signs people in, for the sign-in page. On a laptop: the form and the demo account. On a hosted copy
  // (server/hosted.ts): the buttons, and the note of a sign-in of this browser that did not end well. The note is
  // given once: asking for it clears it.
  router.get('/session/ways', (req, res) => {
    if (!hosted) {
      // What the copy holds, for the sign-in page: counted from the starting data, so the page never states a number
      // the app does not have.
      const all = [...store.companies.values()];
      const facts = { companies: all.length, systems: all.reduce((n, c) => n + c.systems, 0), operations: all.reduce((n, c) => n + c.operations, 0) };
      return void res.json({ hosted: false, ways: [], form: LAPTOP_PASSWORD !== '', demo: isLocalRequest(req), facts } satisfies SignInWays);
    }
    const name = cookieName(NOTE_COOKIE, hosted.config.secure);
    const raw = cookieValue(req, name);
    const kept = hosted.signer.open<{ kind?: unknown; via?: unknown; address?: unknown }>(NOTE_PURPOSE, raw);
    if (raw !== undefined) clearCookie(res, name, hosted.config.secure);
    const way = kept ? hosted.config.ways.find((w) => w.id === kept.via) : undefined;
    const kind = kept ? NOTE_KINDS.find((k) => k === kept.kind) : undefined;
    // "open": anyone with an account at that service can sign in, invited or not (GitHub with SICAYA_GITHUB_OPEN=1).
    const answer: SignInWays = { hosted: true, ways: hosted.config.ways.map(({ id, label }) => ({ id, label, ...(id === 'github' && hosted.config.githubOpen ? { open: true } : {}) })), ...(hosted.people.hasOwners() ? { watched: true, ...(hosted.record ? { recordMonths: hosted.record.keepMonths } : {}) } : {}) };
    if (way && kind) answer.note = { kind, via: way.id, ...(typeof kept?.address === 'string' ? { address: kept.address } : {}) };
    res.json(answer);
  });

  // The form and the demo account are for one person on their own computer. On a hosted copy neither is there (404).
  // No password ships with the app: the demo user's password is the one chosen at start (SICAYA_PASSWORD), or none.
  router.post('/session', (req, res, next) => {
    if (hosted) return next();
    const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown };
    // A laptop copy has one person, so its form asks for the password alone: with no email, it is the demo user.
    const named = typeof email === 'string' && email.trim() !== '';
    const user = named
      ? people.users.find((u) => u.email.toLowerCase() === (email as string).trim().toLowerCase())
      : people.users.find((u) => u.demo);
    // A user with no password (a visitor signed in another way) can never be signed in here, not with "" either.
    const expected = user?.demo ? LAPTOP_PASSWORD : user?.password;
    if (!user || typeof password !== 'string' || !expected || expected !== password) {
      return void res.status(401).json({ error: named ? 'The email or the password is not right.' : 'The password is not right.' });
    }
    clearCookie(res, OUT_COOKIE, false);
    sessions.create(res, user);
    res.json({ user: publicUser(user) });
  });

  router.post('/session/demo', (req, res, next) => {
    if (hosted) return next();
    // Only from a browser on this computer. A copy someone opened to a network is not an open door.
    if (!isLocalRequest(req)) {
      return void res.status(403).json({ error: 'The demo account opens only on the computer the app runs on.' });
    }
    const user = people.users.find((u) => u.demo);
    if (!user) return void res.status(500).json({ error: 'There is no demo account.' });
    clearCookie(res, OUT_COOKIE, false);
    sessions.create(res, user);
    res.json({ user: publicUser(user) });
  });

  // For the tests only (SICAYA_TEST_VISITORS=1): sign in as another visitor, made on the spot, so a test can hold two
  // visitors side by side. Without the switch the route is not there (404), and never in real mode, which is for one
  // visitor only, nor on a hosted copy (which does not even start with the switch, server/hosted.ts).
  router.post('/session/test-visitor', (req, res, next) => {
    if (!TEST_VISITORS || MODE.ids.length > 0 || hosted) return next();
    const { id } = (req.body ?? {}) as { id?: unknown };
    if (typeof id !== 'string' || !OWNER_ID.test(id)) {
      return void res.status(400).json({ error: OWNER_ID_RULE });
    }
    const user = people.addUser({ id, name: `Visitor ${id}`, email: `${id}@example.com` });
    sessions.create(res, user);
    res.json({ user: publicUser(user) });
  });

  router.delete('/session', (req, res) => {
    // On a laptop, signing out holds until the visitor signs in again: the app does not sign them back in by itself.
    if (!hosted) setCookie(res, OUT_COOKIE, '1', 30 * 24 * 60 * 60, false);
    sessions.destroy(req, res);
    res.status(204).end();
  });
});
