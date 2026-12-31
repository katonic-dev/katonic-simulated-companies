// Signing in with GitHub on a hosted copy (OAuth 2.0, GitHub's web application flow, with PKCE). The same "way" as
// Microsoft and Google have (server/oidc.ts), made differently: GitHub gives no identity token. It gives a token that
// reads from its API, and the app asks the API who signed in.
//
// What is checked before a person is believed (every check failing closed):
//   - the browser comes back with the state of the sign-in it started (server/routes/hosted.ts);
//   - the token comes from GitHub's own token address over TLS, in exchange for the code, the app's secret and the
//     PKCE verifier that only this browser's sign-in holds;
//   - the token is asked for the one scope "user:email" (read the account's email addresses) and nothing else;
//   - the account (its lasting number and its name) and its addresses are read from GitHub's API with that token;
//   - an address counts only when GitHub marks it verified: its holder once opened a link GitHub sent to it.
//     GitHub's own no-reply addresses are left out: no invitation is sent to one.
//
// A GitHub account has several addresses. All the verified ones are handed on, the primary one first, and the
// invitation list decides (server/routes/hosted.ts): the person is signed in as the first of them that is invited.
//
// What GitHub does NOT say, and the other two do: that the person holds the mailbox today. A GitHub account is a
// personal one. An address verified years ago stays verified after its holder has left the employer who gave it.
// The owner of a hosted copy who invites a work address and offers GitHub accepts that (README, "Hosting").
//
// With SICAYA_GITHUB_OPEN=1 the list no longer decides who gets in through GitHub: an account with no invited
// address is signed in too, as the account itself (its lasting number), with data of its own. It still needs one
// verified address, which the app shows as the person's address and writes to the log.
//
// The token is of no further use, so the app asks GitHub to delete it as soon as the two answers are read, whatever
// they were. It is never kept, logged or sent to the browser. A delete that fails is one line in the log, without
// the token, and stops nobody.
//
// The registration is an OAuth app, not a GitHub App: a GitHub App's token names no scope, and every sign-in would
// end with "no address".
import { GITHUB_URL, type Hosted, type WayConfig } from './hosted';
import { plainAddress } from './invited';
import { askOf, SignInProblem, tidyName, type Person, type Way, type WayOptions } from './oidc';

/** The version of GitHub's API these calls are written for (docs.github.com, read 26 Dec 2026). */
export const GITHUB_API_VERSION = '2026-03-10';
/** The one thing the app asks to read: the email addresses of the account. */
export const GITHUB_SCOPE = 'user:email';
/** GitHub's own addresses that hide a person's real one. They are no mailbox. */
const NO_REPLY = '@users.noreply.github.com';
/** One page of addresses, the most GitHub gives at a time. An account with more is read no further. */
const MOST_ADDRESSES = 100;
/** A token as it can stand in a header: printable, no blank, no line break. Anything else is no token. */
const TOKEN = /^[\x21-\x7e]{1,1024}$/;
/** The person waits for the delete, so it gets less time than the other calls. */
const FORGET_MS = 3000;

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 ? value : undefined);

/** Where GitHub's API is: api.github.com for GitHub itself, <address>/api/v3 for a GitHub Enterprise Server (and the stand-in of the tests). */
export function githubApiOf(issuer: string): string {
  // GitHub itself, however its address is written (capital letters, the port of https).
  const url = new URL(issuer);
  return url.origin === GITHUB_URL && url.pathname === '/' ? 'https://api.github.com' : `${issuer}/api/v3`;
}

/**
 * Which GitHub this is, in one spelling: https://github.com for GitHub itself however its address is written, else
 * the address as it is set. The user id of a person who is not invited is made from it and the number of their
 * account (server/session.ts): an account number means one person at one GitHub only.
 */
export function githubHomeOf(issuer: string): string {
  const url = new URL(issuer);
  return url.origin === GITHUB_URL && url.pathname === '/' ? GITHUB_URL : `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/** Which GitHub is open to anyone on a hosted copy (SICAYA_GITHUB_OPEN=1), or null: invited people only, or no GitHub. */
export function githubOpenOf(config: Pick<Hosted, 'ways' | 'githubOpen'>): string | null {
  const github = config.ways.find((w) => w.id === 'github');
  return config.githubOpen && github ? githubHomeOf(github.issuer) : null;
}

export function createGitHubWay(config: WayConfig, options: WayOptions = {}): Way {
  const ask = askOf(config.label, options.fetch ?? fetch);
  const log = options.log ?? (() => undefined);
  const api = githubApiOf(config.issuer);
  const apiHeaders = (token: string): Record<string, string> => ({
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
    'User-Agent': 'Sicaya',
  });

  /** Ask GitHub to delete the token. A failure changes nothing for the person; the log says it happened, never the token. */
  const forget = async (token: string): Promise<void> => {
    try {
      const { status } = await ask(`${api}/applications/${encodeURIComponent(config.clientId)}/token`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(FORGET_MS),
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`, 'utf8').toString('base64')}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': GITHUB_API_VERSION,
          'User-Agent': 'Sicaya',
        },
        body: JSON.stringify({ access_token: token }),
      });
      if (status !== 204) log(`GitHub did not delete the token of a sign-in (status ${status}). The token stays good until GitHub ends it or the person takes the app off their account.`);
    } catch {
      log('GitHub could not be asked to delete the token of a sign-in. The token stays good until GitHub ends it or the person takes the app off their account.');
    }
  };

  /** Who the token belongs to, and the addresses GitHub vouches for. */
  const personOf = async (token: string, granted: string[]): Promise<Person> => {
    // The person can untick what the app asked to read. Without it GitHub tells the app no address at all.
    if (!granted.includes(GITHUB_SCOPE) && !granted.includes('user')) {
      throw new SignInProblem('no-address', `GitHub vouches for no address of this account: the person did not let the app read the addresses (granted "${granted.join(',').slice(0, 80)}").`);
    }
    const who = await ask(`${api}/user`, { headers: apiHeaders(token) });
    const account = (who.body ?? {}) as Record<string, unknown>;
    const id = account.id;
    const login = text(account.login);
    // Too many calls (403, 429) and a GitHub in trouble are GitHub's, not the person's.
    if (who.status >= 500 || who.status === 403 || who.status === 429) throw new SignInProblem('service', `GitHub could not say whose token this is just now (status ${who.status}).`);
    if (who.status !== 200 || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || !login) {
      throw new SignInProblem('token', `GitHub did not say whose token this is (status ${who.status}).`);
    }
    const listed = await ask(`${api}/user/emails?per_page=${MOST_ADDRESSES}`, { headers: apiHeaders(token) });
    // Not there: GitHub's answer to a token that may not read the addresses.
    if (listed.status === 404) throw new SignInProblem('no-address', 'GitHub vouches for no address of this account: it did not give the addresses (status 404).');
    if (listed.status >= 500 || listed.status === 403 || listed.status === 429) throw new SignInProblem('service', `GitHub could not give the addresses of the account just now (status ${listed.status}).`);
    if (listed.status !== 200 || !Array.isArray(listed.body)) throw new SignInProblem('token', `GitHub did not give the addresses of the account (status ${listed.status}).`);
    const primary: string[] = [];
    const rest: string[] = [];
    for (const entry of listed.body.slice(0, MOST_ADDRESSES) as unknown[]) {
      const row = (entry ?? {}) as Record<string, unknown>;
      // Verified is the word true, nothing else: a row without it, or with "true" as text, does not count.
      if (row.verified !== true) continue;
      const address = plainAddress(row.email);
      if (!address || address.endsWith(NO_REPLY)) continue;
      if (primary.includes(address) || rest.includes(address)) continue;
      (row.primary === true ? primary : rest).push(address);
    }
    const all = [...primary, ...rest];
    if (all.length === 0) throw new SignInProblem('no-address', 'GitHub vouches for no address of this account: none of its addresses is verified.');
    return { address: all[0], others: all.slice(1), name: tidyName(account.name ?? login, all[0]), subject: `${id} ${login.slice(0, 60)}`, account: String(id) };
  };

  return {
    config,
    async authorizeUrl({ redirectUri, state, challenge }) {
      const url = new URL(`${config.issuer}/login/oauth/authorize`);
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('scope', GITHUB_SCOPE);
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      // Always the choice of account: a person with several accounts picks the invited one, also after "Log out".
      url.searchParams.set('prompt', 'select_account');
      return url.toString();
    },
    async redeem({ redirectUri, code, verifier }) {
      const { status, body } = await ask(`${config.issuer}/login/oauth/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'Sicaya' },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: redirectUri,
          code_verifier: verifier,
        }).toString(),
      });
      const answer = (body ?? {}) as Record<string, unknown>;
      // Only what can stand in a header is a token: a text with a line break in it would end up in an error text.
      const token = typeof answer.access_token === 'string' && TOKEN.test(answer.access_token) ? answer.access_token : undefined;
      // GitHub names what went wrong in the answer itself, and the answer may still come with status 200.
      const refused = text(answer.error);
      try {
        if (status !== 200 || refused || !token) {
          const said = [refused, text(answer.error_description)].filter(Boolean).join(': ').slice(0, 300);
          // The primary address of the account is not verified: GitHub lets such an account sign in nowhere.
          if (refused === 'unverified_user_email') throw new SignInProblem('no-address', `GitHub vouches for no address of this account: ${said}.`);
          throw new SignInProblem('service', `GitHub refused the exchange (status ${status})${said ? `: ${said}` : ''}.`);
        }
        if (String(answer.token_type ?? '').toLowerCase() !== 'bearer') throw new SignInProblem('token', 'GitHub gave a token of a kind the app does not know.');
        const granted = String(answer.scope ?? '')
          .split(/[\s,]+/)
          .filter(Boolean);
        return await personOf(token, granted);
      } finally {
        // Whatever the answer was: a token that came is a token to delete.
        if (token) await forget(token);
      }
    },
  };
}
