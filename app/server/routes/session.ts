// Sign in, who am I, sign out. Owned by the lead.
import { defineRoutes } from '../context';
import { OWNER_ID, OWNER_ID_RULE } from '../persist';
import { MODE } from '../real/mode';
import { clearCookie, cookieName, cookieValue, publicUser } from '../session';
import { NOTE_COOKIE, NOTE_PURPOSE } from '../signin';
import type { SignInNote, SignInWays } from '../../shared/types';

/** On only under the app's own tests (playwright.config.ts). Never on a hosted copy: it signs anyone in as anyone. */
const TEST_VISITORS = process.env.SICAYA_TEST_VISITORS === '1';

const NOTE_KINDS: readonly SignInNote['kind'][] = ['not-invited', 'cancelled', 'expired', 'service', 'token', 'no-address', 'personal', 'guest', 'blocked', 'full'];

export default defineRoutes((router, { sessions, people, hosted }) => {
  // Who am I: { user }, or { user: null } when signed out (200 either way, so a signed-out page load logs no error).
  router.get('/session', (req, res) => {
    res.json({ user: req.user ?? null });
  });

  // How this copy signs people in, for the sign-in page. On a laptop: the form and the demo account. On a hosted copy
  // (server/hosted.ts): the buttons, and the note of a sign-in of this browser that did not end well. The note is
  // given once: asking for it clears it.
  router.get('/session/ways', (req, res) => {
    if (!hosted) return void res.json({ hosted: false, ways: [] } satisfies SignInWays);
    const name = cookieName(NOTE_COOKIE, hosted.config.secure);
    const raw = cookieValue(req, name);
    const kept = hosted.signer.open<{ kind?: unknown; via?: unknown; address?: unknown }>(NOTE_PURPOSE, raw);
    if (raw !== undefined) clearCookie(res, name, hosted.config.secure);
    const way = kept ? hosted.config.ways.find((w) => w.id === kept.via) : undefined;
    const kind = kept ? NOTE_KINDS.find((k) => k === kept.kind) : undefined;
    // "open": anyone with an account at that service can sign in, invited or not (GitHub with SICAYA_GITHUB_OPEN=1).
    const answer: SignInWays = { hosted: true, ways: hosted.config.ways.map(({ id, label }) => ({ id, label, ...(id === 'github' && hosted.config.githubOpen ? { open: true } : {}) })) };
    if (way && kind) answer.note = { kind, via: way.id, ...(typeof kept?.address === 'string' ? { address: kept.address } : {}) };
    res.json(answer);
  });

  // The form and the demo account are for one person on their own computer. On a hosted copy neither is there (404):
  // the demo user's password is in the image, and the demo account has no password at all.
  router.post('/session', (req, res, next) => {
    if (hosted) return next();
    const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown };
    const user = people.users.find(
      (u) => typeof email === 'string' && u.email.toLowerCase() === email.trim().toLowerCase(),
    );
    // A user with no password (a visitor signed in another way) can never be signed in here, not with "" either.
    if (!user || typeof password !== 'string' || !user.password || user.password !== password) {
      return void res.status(401).json({ error: 'The email or the password is not right.' });
    }
    sessions.create(res, user);
    res.json({ user: publicUser(user) });
  });

  router.post('/session/demo', (_req, res, next) => {
    if (hosted) return next();
    const user = people.users.find((u) => u.demo);
    if (!user) return void res.status(500).json({ error: 'There is no demo account.' });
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
    sessions.destroy(req, res);
    res.status(204).end();
  });
});
