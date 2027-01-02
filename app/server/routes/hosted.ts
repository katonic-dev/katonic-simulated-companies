// The sign-in of a hosted copy (SICAYA_HOSTED=1, server/hosted.ts): to Microsoft, Google or GitHub and back. Owned by the lead.
// Without the switch none of these routes is there.
//   GET /session/start/:way?next=<path>   sends the browser to the sign-in service (a link on the sign-in page)
//   GET /session/callback/:way            the browser comes back; the person is checked and, if invited, signed in
// Where GitHub is open to anyone (SICAYA_GITHUB_OPEN=1), a person who comes back from GitHub and is not invited is
// signed in too: as their GitHub account, with data of their own. Microsoft and Google stay for invited people.
// Nobody on the block list is signed in (server/blocked.ts), and a person who is not invited is let in for the first
// time only while the copy has room for one more (server/limits.ts, server/stores.ts).
// Both answer with a redirect, never with JSON: the browser is on its way between pages. A sign-in that does not end
// well goes back to the sign-in page, which says why in the app's own words (the note of GET /api/session/ways).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { defineRoutes } from '../context';
import type { WayId } from '../hosted';
import { challengeOf, SignInProblem } from '../oidc';
import { githubOpenOf } from '../github';
import { clearCookie, cookieName, cookieValue, GITHUB_ACCOUNT, githubUserIdOf, setCookie, userIdOf } from '../session';
import { FLOW_COOKIE, FLOW_PURPOSE, FLOW_SECONDS, leaveNote, safeNext, signInPath, type Flow } from '../signin';

const random = (bytes: number): string => randomBytes(bytes).toString('base64url');
const one = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 ? value : undefined);

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

export default defineRoutes((router, { hosted, sessions, people }) => {
  if (!hosted) return;
  const { config, signer, invited, blocked, ways } = hosted;
  const origin = config.publicUrl.origin;
  const flowCookie = cookieName(FLOW_COOKIE, config.secure);
  /** Which GitHub is open to anyone on this copy, or null: "Sign in with GitHub" is for invited people only, or not there. */
  const githubOpen = githubOpenOf(config);
  /** The address the sign-in service sends the browser back to. It is registered with the service, letter for letter. */
  const redirectUri = (way: WayId) => `${origin}/api/session/callback/${way}`;
  // One line each, whatever a visitor or a service wrote into it: a line break in an address or in an error text
  // would otherwise let anyone write a line of their own into the log ("Signed in: ...").
  // eslint-disable-next-line no-control-regex
  const log = (line: string) => console.log(line.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' '));

  router.get('/session/start/:way', async (req, res, next) => {
    const way = ways.get(req.params.way as WayId);
    if (!way) return next();
    const via = way.config.id;
    const goingTo = safeNext(one(req.query.next), origin);
    const flow: Flow = { way: via, state: random(24), nonce: random(24), verifier: random(32), next: goingTo };
    let url: string;
    try {
      url = await way.authorizeUrl({ redirectUri: redirectUri(via), state: flow.state, nonce: flow.nonce, challenge: challengeOf(flow.verifier) });
    } catch (err) {
      log(`Sign-in with ${way.config.label} could not start: ${err instanceof Error ? err.message : String(err)}`);
      leaveNote(res, hosted, { kind: 'service', via });
      return void res.redirect(302, signInPath(goingTo));
    }
    setCookie(res, flowCookie, signer.seal(FLOW_PURPOSE, flow, FLOW_SECONDS), FLOW_SECONDS, config.secure);
    res.redirect(302, url);
  });

  router.get('/session/callback/:way', async (req, res, next) => {
    const way = ways.get(req.params.way as WayId);
    if (!way) return next();
    const via = way.config.id;
    const raw = cookieValue(req, flowCookie);
    const flow = signer.open<Flow>(FLOW_PURPOSE, raw);
    // One sign-in, one answer: whatever comes next, this sign-in is over.
    if (raw !== undefined) clearCookie(res, flowCookie, config.secure);
    const goingTo = flow ? safeNext(flow.next, origin) : '';
    const back = (kind: 'expired' | 'cancelled' | 'service' | 'token' | 'no-address' | 'personal' | 'guest' | 'not-invited' | 'blocked' | 'full', address?: string) => {
      // For the owners: how many people were turned away, and why. The line names nobody (server/record.ts).
      if (kind === 'not-invited' || kind === 'blocked' || kind === 'full') hosted.record?.add(undefined, 'refused', { why: kind, way: via });
      leaveNote(res, hosted, address ? { kind, via, address } : { kind, via });
      res.redirect(302, signInPath(goingTo));
    };

    // The answer must belong to the sign-in this browser started: same service, same state.
    const state = one(req.query.state);
    if (!flow || flow.way !== via || typeof flow.state !== 'string' || !state || !sameText(state, flow.state)) return back('expired');

    const refused = one(req.query.error);
    if (refused) {
      log(`Sign-in with ${way.config.label} came back with "${refused.slice(0, 80)}": ${(one(req.query.error_description) ?? '').slice(0, 300)}`);
      return back(refused === 'access_denied' || refused === 'consent_required' || refused === 'interaction_required' ? 'cancelled' : 'service');
    }
    const code = one(req.query.code);
    if (!code || code.length > 4096) return back('service');

    let person;
    try {
      person = await way.redeem({ redirectUri: redirectUri(via), code, verifier: String(flow.verifier), nonce: String(flow.nonce) });
    } catch (err) {
      log(`Sign-in with ${way.config.label} did not end well: ${err instanceof Error ? err.message : String(err)}`);
      return back(err instanceof SignInProblem ? err.kind : 'service');
    }
    // The person is whoever the invitation was sent to: the first address the service vouches for that is on the list.
    // Microsoft and Google vouch for one address; a GitHub account has several (server/github.ts).
    const vouched = [person.address, ...(person.others ?? [])];
    // The block list comes first, before the invitation list: a GitHub account by its number, anyone by an address.
    const blockedAs = via === 'github' && typeof person.account === 'string' && blocked.account(person.account) ? `github:${person.account}` : vouched.find((a) => blocked.address(a));
    if (blockedAs) {
      log(`Sign-in refused: ${blockedAs} is on the block list (${way.config.label}, ${person.subject}).`);
      return back('blocked');
    }
    const address = vouched.find((a) => invited.has(a));
    if (!address && via === 'github' && githubOpen !== null && typeof person.account === 'string' && GITHUB_ACCOUNT.test(person.account)) {
      // Not invited, and GitHub is open to anyone: the person is their GitHub account, not an address. Their user id
      // is made from the number of the account, so they get data of their own and never the data of an invited
      // address. The address shown and logged is the first one GitHub vouches for.
      const id = githubUserIdOf(githubOpen, person.account);
      // Not here before, and the copy holds as many people who are not invited as it has room for: not let in.
      const room = people.roomFor(id);
      if (room === 'full') {
        log(`Sign-in refused: ${person.address} (${way.config.label}, ${person.subject}) is not invited, and the copy is full for people who are not invited.`);
        return back('full');
      }
      const user = people.addUser({ id, name: person.name, email: person.address });
      user.name = person.name;
      user.email = person.address;
      // The session carries the other addresses GitHub vouched for, so the block list ends it by any of them.
      sessions.create(res, user, { via: 'github', account: person.account }, vouched);
      // A sign-up when the copy had nothing of theirs: no data, and no line in the record.
      hosted.record?.add(user.id, 'signed-in', { ...(room === 'room' && !hosted.record.knows(user.id) ? { first: true } : {}), way: via });
      log(`Signed in, not invited: ${person.address} (${way.config.label}, ${person.subject}) as ${user.id}.`);
      return void res.redirect(302, goingTo || '/companies');
    }
    if (!address) {
      // One address in the log, not every address of somebody who is not let in.
      const more = vouched.length - 1;
      const others = more > 0 ? ` and ${more} more verified ${more === 1 ? 'address' : 'addresses'} of the account` : '';
      log(`Sign-in refused: ${person.address}${others} (${way.config.label}) ${more > 0 ? 'are' : 'is'} not on the invitation list.`);
      // The page names the address for the services that vouch for one. A GitHub account has several: none is named.
      return back('not-invited', via === 'github' ? undefined : person.address);
    }
    const user = people.addUser({ id: userIdOf(address), name: person.name, email: address });
    user.name = person.name;
    sessions.create(res, user, undefined, vouched);
    // For the People screen: when this person first and last signed in (server/people.ts). And for the record.
    const first = hosted.people.signedIn(address, person.name);
    hosted.record?.add(user.id, 'signed-in', { ...(first && !hosted.record.knows(user.id) ? { first: true } : {}), way: via });
    log(`Signed in: ${address} (${way.config.label}, ${person.subject}) as ${user.id}.`);
    res.redirect(302, goingTo || '/companies');
  });
});
