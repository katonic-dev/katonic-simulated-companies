// Signing in with Microsoft or Google on a hosted copy (OpenID Connect, the authorization code flow with PKCE).
// GitHub, which gives no identity token, has a file of its own (server/github.ts) and shares the types here.
// A "way" knows two things: the address to send the browser to, and, when the browser comes back with a code, who
// the sign-in service says it was.
//
// What is checked before a person is believed (every check failing closed):
//   - the answer comes from the service's own token address over TLS, in exchange for the code, the app's secret and
//     the PKCE verifier that only this browser's sign-in holds;
//   - the identity token is signed (RS256) by a key the service publishes, is made for this app (aud), by this
//     service (iss), a few minutes ago at most (iat, exp), for this very sign-in (nonce);
//   - Microsoft: a work or school account only. The issuer is the account's own tenant, the tenant id is checked
//     against the issuer and against the key that signed (Microsoft's rules for apps open to many tenants).
//     The account must be a MEMBER of that tenant ("acct": 0), not a guest in it, and the address is the "email"
//     claim, taken only when Microsoft says the owner of the address's domain is verified ("xms_edov"). Without the
//     two an administrator of any other tenant could write somebody else's address into an account of theirs, or
//     invite as a guest an account that some other service vouches for. Microsoft's own page on the claim is not
//     exact about guests, so both are asked for; neither rule has been tried against the real Microsoft yet.
//     "email", "xms_edov" and "acct" are optional claims: all three have to be added to the app's registration
//     (README, "Hosting"). Without them nobody signs in with Microsoft.
//   - Google: the address is the "email" claim, and only when Google is the one who hosts it: a Google Workspace
//     account ("email_verified" with "hd"), or a gmail.com address. A Google account made on an address that
//     Google does not host is not taken: Google itself says it cannot vouch for who holds that mailbox today.
//
// The address is what the invitation list is compared with (server/invited.ts). Nothing here reads the list.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify, type JSONWebKeySet, type JWK, type JWTPayload } from 'jose';
import { isLoopback, type WayConfig } from './hosted';
import { plainAddress } from './invited';

export interface Person {
  /** The address the sign-in service vouches for, plain and in small letters. */
  address: string;
  /** More addresses the service vouches for, for a service where an account has several (GitHub, server/github.ts). */
  others?: string[];
  name: string;
  /** Who the sign-in service says this is, for the log: its own lasting id of the account. */
  subject: string;
  /**
   * GitHub only: the lasting number of the account, as digits. A person who is not invited is signed in by it, never
   * by an address, where GitHub is open to anyone (SICAYA_GITHUB_OPEN, server/routes/hosted.ts).
   */
  account?: string;
}

/**
 * Why a sign-in did not end with a person.
 *   service     the sign-in service could not be reached, or refused the exchange
 *   token       its answer could not be trusted
 *   no-address  it vouches for no email address of this account
 *   personal    a personal Microsoft account, where a work or school account is needed
 *   guest       a guest account in somebody else's Microsoft tenant, where the person's own is needed
 * The message is for the log only; the visitor reads the app's own sentence for the kind.
 */
export type ProblemKind = 'service' | 'token' | 'no-address' | 'personal' | 'guest';
export class SignInProblem extends Error {
  kind: ProblemKind;
  constructor(kind: ProblemKind, detail: string) {
    super(detail);
    this.kind = kind;
  }
}

export interface Way {
  config: WayConfig;
  /** The address to send the browser to. `challenge` is the SHA-256 of the PKCE verifier. */
  authorizeUrl(input: { redirectUri: string; state: string; nonce: string; challenge: string }): Promise<string>;
  /** Trade the code the browser came back with for the person. Throws SignInProblem. */
  redeem(input: { redirectUri: string; code: string; verifier: string; nonce: string }): Promise<Person>;
}

export interface WayOptions {
  fetch?: typeof fetch;
  /** The clock, for the tests. */
  now?: () => number;
  /** Where a line about a sign-in goes that is no problem of the person's (server/github.ts). Default: nowhere. */
  log?: (line: string) => void;
}

/** The PKCE challenge of a verifier (S256). */
export const challengeOf = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url');

/** The tenant of personal Microsoft accounts. */
const MICROSOFT_PERSONAL = '9188040d-6c67-4c5b-b112-36a304b66dad';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIMEOUT_MS = 8000;
const LARGEST_ANSWER = 1_000_000;
/** How long what a service says about itself (its addresses, its keys) is used before it is asked again. */
const KEEP_MS = 12 * 60 * 60 * 1000;
/** A key that is not known makes the keys be asked again, but not more often than this. */
const KEYS_AGAIN_MS = 60 * 1000;
/** An identity token older than this is not taken: it comes straight from the exchange, seconds old. */
const OLDEST_TOKEN_SECONDS = 10 * 60;
const CLOCK_SECONDS = 60;

interface Discovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 ? value : undefined);
const isTrue = (value: unknown): boolean => value === true || value === 'true';

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A name as the app shows it: one line, no control characters, 80 characters at most. */
export function tidyName(value: unknown, address: string): string {
  const name = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  return name || address.slice(0, address.indexOf('@'));
}

export type Ask = (url: string, init?: RequestInit) => Promise<{ status: number; body: unknown }>;
/** Ask an address of a sign-in service and read its answer as JSON. Never follows a redirect. */
export function askOf(label: string, fetchFn: typeof fetch): Ask {
  return async (url, init) => {
    let res: Response;
    let raw: string;
    try {
      res = await fetchFn(url, { ...init, redirect: 'error', signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) });
      raw = await res.text();
    } catch (err) {
      throw new SignInProblem('service', `${label} did not answer at ${new URL(url).origin}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (raw.length > LARGEST_ANSWER) throw new SignInProblem('service', `${label} answered with more than it should.`);
    let body: unknown = undefined;
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      body = undefined;
    }
    return { status: res.status, body };
  };
}

export function createWay(config: WayConfig, options: WayOptions = {}): Way {
  const fetchFn = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const issuerUrl = new URL(config.issuer);
  /** Plain http is taken only for a stand-in on this computer (server/hosted.ts refuses it anywhere else). */
  const standIn = issuerUrl.protocol === 'http:' && isLoopback(issuerUrl);

  /** An address the service named for itself: https, or the stand-in's own computer. */
  const endpoint = (value: unknown, what: string): string => {
    let url: URL | null = null;
    try {
      url = new URL(String(value));
    } catch {
      url = null;
    }
    const ok = !!url && (url.protocol === 'https:' || (standIn && url.protocol === 'http:' && isLoopback(url)));
    if (!ok) throw new SignInProblem('service', `${config.label} names no usable ${what}: ${String(value).slice(0, 200)}`);
    return url!.toString();
  };

  const ask = askOf(config.label, fetchFn);

  let discovery: { at: number; doc: Discovery } | null = null;
  const describe = async (): Promise<Discovery> => {
    const { status, body } = await ask(`${config.issuer}/.well-known/openid-configuration`, { headers: { Accept: 'application/json' } });
    const d = (body ?? {}) as Record<string, unknown>;
    if (status !== 200 || !text(d.issuer)) throw new SignInProblem('service', `${config.label} did not describe itself (status ${status}).`);
    const issuer = String(d.issuer);
    if (config.id === 'microsoft') {
      // Microsoft names its issuer with a place for the tenant: https://login.microsoftonline.com/{tenantid}/v2.0.
      let named: URL | null = null;
      try {
        named = new URL(issuer.replace('{tenantid}', 'tenant'));
      } catch {
        named = null;
      }
      if (!named || named.origin !== issuerUrl.origin) throw new SignInProblem('service', `Microsoft names an issuer elsewhere: ${issuer.slice(0, 200)}`);
    } else if (issuer !== config.issuer) {
      throw new SignInProblem('service', `${config.label} names another issuer than the one asked: ${issuer.slice(0, 200)}`);
    }
    const doc: Discovery = {
      issuer,
      authorization_endpoint: endpoint(d.authorization_endpoint, 'sign-in address'),
      token_endpoint: endpoint(d.token_endpoint, 'token address'),
      jwks_uri: endpoint(d.jwks_uri, 'key address'),
    };
    discovery = { at: now(), doc };
    return doc;
  };
  let describing: Promise<Discovery> | null = null;
  /** What the service says about itself. Sign-ins that start at the same moment ask it once, not once each. */
  const discover = (): Promise<Discovery> => {
    if (discovery && now() - discovery.at < KEEP_MS) return Promise.resolve(discovery.doc);
    describing ??= describe().finally(() => {
      describing = null;
    });
    return describing;
  };

  let keys: { at: number; set: JSONWebKeySet } | null = null;
  const loadKeys = async (doc: Discovery): Promise<JSONWebKeySet> => {
    const { status, body } = await ask(doc.jwks_uri, { headers: { Accept: 'application/json' } });
    const list = (body as { keys?: unknown } | undefined)?.keys;
    if (status !== 200 || !Array.isArray(list)) throw new SignInProblem('service', `${config.label} did not give its keys (status ${status}).`);
    keys = { at: now(), set: { keys: list as JWK[] } };
    return keys.set;
  };
  /** The key with this id. Keys change now and then, so a key that is not known makes the keys be asked again. */
  const keyOf = async (doc: Discovery, kid: string): Promise<JWK> => {
    const find = (set: JSONWebKeySet) => set.keys.find((k) => k.kid === kid && k.kty === 'RSA' && (k.use === undefined || k.use === 'sig'));
    let found = keys && now() - keys.at < KEEP_MS ? find(keys.set) : undefined;
    if (!found && (!keys || now() - keys.at >= KEYS_AGAIN_MS)) found = find(await loadKeys(doc));
    if (!found) throw new SignInProblem('token', `The identity token is signed with a key ${config.label} does not publish.`);
    return found;
  };

  /** The claims of an identity token that passed every check that is the same for both services. */
  const verified = async (doc: Discovery, idToken: string, nonce: string): Promise<{ claims: JWTPayload; key: JWK }> => {
    let kid: string | undefined;
    let alg: string | undefined;
    try {
      ({ kid, alg } = decodeProtectedHeader(idToken));
    } catch {
      throw new SignInProblem('token', 'The identity token cannot be read.');
    }
    if (alg !== 'RS256' || !kid) throw new SignInProblem('token', `The identity token is not signed the expected way (alg ${String(alg)}).`);
    const key = await keyOf(doc, kid);
    let claims: JWTPayload;
    try {
      ({ payload: claims } = await jwtVerify(idToken, createLocalJWKSet({ keys: [key] }), {
        algorithms: ['RS256'],
        audience: config.clientId,
        clockTolerance: CLOCK_SECONDS,
        maxTokenAge: OLDEST_TOKEN_SECONDS,
        requiredClaims: ['iss', 'sub', 'aud', 'exp', 'iat'],
        currentDate: new Date(now()),
      }));
    } catch (err) {
      throw new SignInProblem('token', `The identity token did not pass: ${err instanceof Error ? err.message : String(err)}`);
    }
    // Made for this app alone: with more than one audience, or with an "authorized party", that party must be this app.
    const many = Array.isArray(claims.aud) && claims.aud.length > 1;
    if ((many || claims.azp !== undefined) && claims.azp !== config.clientId) throw new SignInProblem('token', 'The identity token was made for another app.');
    if (typeof claims.nonce !== 'string' || !sameText(claims.nonce, nonce)) throw new SignInProblem('token', 'The identity token belongs to another sign-in (nonce).');
    return { claims, key };
  };

  const microsoftPerson = (doc: Discovery, claims: JWTPayload, key: JWK): Person => {
    const tid = text(claims.tid);
    if (!tid || !GUID.test(tid)) throw new SignInProblem('token', 'The identity token names no tenant.');
    if (tid === MICROSOFT_PERSONAL) throw new SignInProblem('personal', 'A personal Microsoft account signed in.');
    // The issuer is the account's own tenant: the named issuer with the token's tenant id in its place.
    const expected = doc.issuer.replace('{tenantid}', tid);
    if (claims.iss !== expected) throw new SignInProblem('token', `The identity token names issuer ${String(claims.iss).slice(0, 120)}, not the tenant's own.`);
    // The key that signed must be one for that issuer (the "issuer" of the key, with the tenant id in its place).
    const keyIssuer = (key as JWK & { issuer?: unknown }).issuer;
    if (keyIssuer !== undefined && (typeof keyIssuer !== 'string' || keyIssuer.replace('{tenantid}', tid) !== claims.iss)) {
      throw new SignInProblem('token', 'The identity token is signed with a key of another issuer.');
    }
    // A member of that tenant, not a guest in it. A guest's address is vouched for by wherever the guest comes from
    // (a personal account, another sign-in service, a one-time code), not by the tenant the token names.
    if (claims.acct === undefined) {
      throw new SignInProblem('token', 'The identity token does not say whether the account is a member or a guest (no "acct" claim): add the claim to the app registration (Token configuration).');
    }
    if (claims.acct !== 0 && claims.acct !== '0') throw new SignInProblem('guest', 'A guest account of the tenant signed in, not a member.');
    // Microsoft writes the flag as true, and at times as the text "1".
    const owned = isTrue(claims.xms_edov) || claims.xms_edov === '1';
    const address = owned ? plainAddress(claims.email) : null;
    if (!address) {
      const why = claims.email === undefined ? 'no "email" claim' : claims.xms_edov === undefined ? 'no "xms_edov" claim: add it to the app registration (Token configuration)' : !owned ? 'the owner of the domain of the address is not verified' : 'the address is not a plain address';
      throw new SignInProblem('no-address', `Microsoft vouches for no address of this account: ${why}.`);
    }
    return { address, name: tidyName(claims.name, address), subject: `${tid}/${text(claims.oid) ?? String(claims.sub)}` };
  };

  const googlePerson = (doc: Discovery, claims: JWTPayload): Person => {
    const iss = claims.iss;
    // Google writes its issuer with or without "https://".
    if (iss !== doc.issuer && !(doc.issuer === 'https://accounts.google.com' && iss === 'accounts.google.com')) {
      throw new SignInProblem('token', `The identity token names issuer ${String(iss).slice(0, 120)}.`);
    }
    const address = isTrue(claims.email_verified) ? plainAddress(claims.email) : null;
    const hosted = !!address && (!!text(claims.hd) || address.endsWith('@gmail.com'));
    if (!address || !hosted) {
      const why = claims.email === undefined ? 'no "email" claim' : !isTrue(claims.email_verified) ? 'the address is not verified' : !address ? 'the address is not a plain address' : 'Google does not host this address (no "hd", not gmail.com)';
      throw new SignInProblem('no-address', `Google vouches for no address of this account: ${why}.`);
    }
    return { address, name: tidyName(claims.name, address), subject: String(claims.sub) };
  };

  return {
    config,
    async authorizeUrl({ redirectUri, state, nonce, challenge }) {
      const doc = await discover();
      const url = new URL(doc.authorization_endpoint);
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('scope', 'openid profile email');
      url.searchParams.set('state', state);
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      // Always the choice of account: a person with several accounts picks the invited one, also after "Log out".
      url.searchParams.set('prompt', 'select_account');
      return url.toString();
    },
    async redeem({ redirectUri, code, verifier, nonce }) {
      const doc = await discover();
      const { status, body } = await ask(doc.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code_verifier: verifier,
        }).toString(),
      });
      const answer = (body ?? {}) as Record<string, unknown>;
      const idToken = text(answer.id_token);
      if (status !== 200 || !idToken) {
        const said = [text(answer.error), text(answer.error_description)].filter(Boolean).join(': ').slice(0, 300);
        throw new SignInProblem('service', `${config.label} refused the exchange (status ${status})${said ? `: ${said}` : ''}.`);
      }
      const { claims, key } = await verified(doc, idToken, nonce);
      return config.id === 'microsoft' ? microsoftPerson(doc, claims, key) : googlePerson(doc, claims);
    },
  };
}
