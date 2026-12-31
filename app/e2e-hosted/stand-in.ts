// A stand-in for Microsoft, Google and GitHub, for the tests of the hosted sign-in (server/oidc.ts, server/github.ts).
// One small server on this computer. For Microsoft and Google it speaks OpenID Connect the way the two services do:
// it describes itself, takes the browser at its sign-in address and sends it back with a code, trades the code for
// an identity token, and publishes its keys. For GitHub it speaks GitHub's web application flow: a code, a token for
// the code, and the three addresses of GitHub's API the app asks (the account, its email addresses, delete the token).
// It checks what a real service checks (the app's id and secret, the address to come back to, the PKCE verifier),
// so a sign-in that works here was asked for correctly. A test says who signs in next, and how the service
// misbehaves, with plan(). No real account, no real service and no network beyond this computer is involved.
//
// It runs as a program of its own (the Playwright config and tools/check-hosted.mjs start it):
//   SICAYA_STAND_IN='{"port":8873,"clients":{...}}' node e2e-hosted/stand-in.ts
// and is then told what to do over three addresses of its own, which only this computer can reach:
//   POST /control/plan   { service, plan }     GET /control/seen     POST /control/clear
// Written so that Node runs it as it is (types only, nothing to build) and Playwright does too.
import { createHash, createHmac, createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';

export type Service = 'microsoft' | 'google' | 'github';
/** The two that speak OpenID Connect. */
type OidcService = 'microsoft' | 'google';

/** One address of a GitHub account, as GitHub's API lists it. */
export interface GitHubEmail {
  email: unknown;
  primary?: unknown;
  verified?: unknown;
  visibility?: string | null;
}
/** What the next sign-in at the stand-in's GitHub does, beside the fields every service shares (refuse, state, tokenAnswer). */
export interface GitHubPlan {
  /** The lasting number of the account, its name on GitHub, and the person's name (null: none is set). */
  id?: unknown;
  login?: unknown;
  name?: string | null;
  /** The addresses of the account. Unless given: none. */
  emails?: GitHubEmail[];
  /** What the person let the app read, as GitHub writes it. Unless given: "user:email". */
  scope?: string;
  /** The kind of token. Unless given: "bearer". */
  tokenType?: string;
  /** GitHub's API answers with this when asked for the account, or for its addresses. */
  userAnswer?: { status: number; body: unknown };
  emailsAnswer?: { status: number; body: unknown };
  /** Deleting the token fails with this status. */
  forgetStatus?: number;
  /** More fields of the answer that carries the token, as newer apps get them (expires_in, refresh_token). */
  tokenExtra?: Record<string, unknown>;
}

export interface Client {
  id: string;
  secret: string;
  /** The one address the service sends the browser back to, as registered. */
  redirectUri: string;
}

/** What the next sign-in at a service does. */
export interface Plan {
  /** Claims of the person, laid over the usual ones of the service. */
  claims?: Record<string, unknown>;
  /** Claims to leave out of the identity token. */
  without?: string[];
  /** The person does not finish at the service: the browser comes back with this error. */
  refuse?: string;
  /** Come back with this state, not the one the app sent. */
  state?: string;
  /**
   * How the identity token is signed. 'right' (the default); 'other-key': a key the service does not publish, under
   * the published key's id; 'unknown-kid': a key id nobody publishes; 'none': not signed at all; 'hs256': an HMAC
   * with the published key as its secret; 'foreign-key': a published key that belongs to another issuer.
   */
  sign?: 'right' | 'other-key' | 'unknown-kid' | 'none' | 'hs256' | 'foreign-key';
  /** The token address answers with this, whatever it is asked. */
  tokenAnswer?: { status: number; body: unknown };
  /** For a sign-in at GitHub: the account and what GitHub's API says of it. */
  github?: GitHubPlan;
}

export interface StandIn {
  /** http://127.0.0.1:<port> */
  base: string;
  /** What the app is given as the place to sign in (SICAYA_MICROSOFT_AUTHORITY, SICAYA_GOOGLE_ISSUER). */
  issuerOf(service: Service): string;
  /** Say what the next sign-ins at a service do, until said otherwise. */
  plan(service: Service, plan: Plan): void;
  /**
   * What the app asked: every visit of a sign-in address, and every exchange with how it ended. For GitHub also every
   * call of its API (the token is never kept here in full: its last six characters name it), and the tokens deleted.
   */
  seen: {
    authorize: { service: Service; query: Record<string, string> }[];
    token: { service: Service; status: number; why?: string }[];
    api: { method: string; path: string; status: number; token: string; why?: string }[];
    forgotten: string[];
  };
  close(): Promise<void>;
}

/** The tenant of personal Microsoft accounts. */
export const MICROSOFT_PERSONAL = '9188040d-6c67-4c5b-b112-36a304b66dad';
/** The tenant the stand-in's people belong to unless a plan says otherwise. */
export const TENANT = '3f2c1a9e-7b4d-4c8a-9e21-5d6f7a8b9c01';

const b64 = (value: unknown): string => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8').toString('base64url');
const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

export interface Keys {
  kid: string;
  priv: KeyObject;
  /** The public half, as a service publishes it. */
  jwk: Record<string, unknown>;
  pem: string;
}

/** A signing key made on the spot, for the stand-in and for tests that play a service themselves. */
export function makeKey(kid: string): Keys {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid, priv: privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' }, pem: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** An identity token with these claims, signed the right way (RS256) with this key. */
export function signedToken(key: Keys, claims: Record<string, unknown>, kid: string = key.kid): string {
  const head = `${b64({ alg: 'RS256', typ: 'JWT', kid })}.${b64(claims)}`;
  return `${head}.${createSign('RSA-SHA256').update(head).sign(key.priv).toString('base64url')}`;
}

export async function startStandIn(options: { port: number; clients: Record<OidcService, Client> & { github?: Client } }): Promise<StandIn> {
  const base = `http://127.0.0.1:${options.port}`;
  const published = makeKey('stand-in-key-1');
  const hidden = makeKey('stand-in-key-1'); // same id as the published key, but nobody publishes it
  const foreign = makeKey('stand-in-key-foreign'); // published by "Microsoft" for the tenant of personal accounts only
  const plans: Record<Service, Plan> = { microsoft: {}, google: {}, github: {} };
  const codes = new Map<string, { service: Service; challenge: string; nonce: string; plan: Plan; used: boolean }>();
  /** The tokens the stand-in's GitHub gave: whose sign-in, what it may read, and whether the app had it deleted. */
  const tokens = new Map<string, { plan: Plan; scope: string[]; forgotten: boolean }>();
  const seen: StandIn['seen'] = { authorize: [], token: [], api: [], forgotten: [] };
  const GITHUB = '/github';
  const tail = (token: string): string => token.slice(-6);

  const paths = {
    microsoft: {
      about: '/microsoft/organizations/v2.0/.well-known/openid-configuration',
      authorize: '/microsoft/organizations/oauth2/v2.0/authorize',
      token: '/microsoft/organizations/oauth2/v2.0/token',
      keys: '/microsoft/organizations/discovery/v2.0/keys',
      issuer: `${base}/microsoft/{tenantid}/v2.0`,
    },
    google: {
      about: '/google/.well-known/openid-configuration',
      authorize: '/google/o/oauth2/v2/auth',
      token: '/google/token',
      keys: '/google/oauth2/v3/certs',
      issuer: `${base}/google`,
    },
  } as const;

  const sign = (claims: Record<string, unknown>, how: NonNullable<Plan['sign']>): string => {
    if (how === 'none') return `${b64({ alg: 'none', typ: 'JWT', kid: published.kid })}.${b64(claims)}.`;
    if (how === 'hs256') {
      const head = `${b64({ alg: 'HS256', typ: 'JWT', kid: published.kid })}.${b64(claims)}`;
      return `${head}.${createHmac('sha256', published.pem).update(head).digest('base64url')}`;
    }
    const key = how === 'other-key' ? hidden : how === 'foreign-key' ? foreign : published;
    return signedToken(key, claims, how === 'unknown-kid' ? 'a-key-nobody-publishes' : key.kid);
  };

  const usualClaims = (service: Service, client: Client, nonce: string, plan: Plan): Record<string, unknown> => {
    const now = Math.floor(Date.now() / 1000);
    const email = String(plan.claims?.email ?? 'someone@northwind.example');
    const id = sha(email);
    if (service === 'microsoft') {
      const tid = String(plan.claims?.tid ?? TENANT);
      return {
        ver: '2.0',
        iss: `${base}/microsoft/${tid}/v2.0`,
        aud: client.id,
        sub: `sub-${id.slice(0, 24)}`,
        oid: `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`,
        tid,
        name: 'Someone',
        preferred_username: email,
        email,
        xms_edov: true,
        acct: 0,
        nonce,
        iat: now,
        nbf: now,
        exp: now + 3600,
      };
    }
    return { iss: `${base}/google`, azp: client.id, aud: client.id, sub: `1${BigInt(`0x${id.slice(0, 16)}`).toString().slice(0, 20)}`, email, email_verified: true, name: 'Someone', nonce, iat: now, exp: now + 3600 };
  };

  const send = (res: ServerResponse, status: number, body: unknown, type = 'application/json') => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  const readBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve, reject) => {
      let text = '';
      req.on('data', (chunk) => (text += chunk));
      req.on('end', () => resolve(text));
      req.on('error', reject);
    });

  /** GitHub: the page a person authorizes the app on, the exchange of the code, and three addresses of its API. */
  const github = async (req: IncomingMessage, res: ServerResponse, url: URL, client: Client) => {
    const at = url.pathname.slice(GITHUB.length);
    if (req.method === 'GET' && at === '/login/oauth/authorize') {
      const q = Object.fromEntries(url.searchParams);
      seen.authorize.push({ service: 'github', query: q });
      const wrong =
        q.client_id !== client.id
          ? 'the app id is not known'
          : q.redirect_uri !== client.redirectUri
            ? 'the address to come back to is not the registered one'
            : (q.scope ?? '') !== 'user:email'
              ? 'the scope is not user:email alone'
              : q.code_challenge_method !== 'S256' || !q.code_challenge
                ? 'no PKCE challenge (S256)'
                : !q.state
                  ? 'no state'
                  : '';
      if (wrong) return send(res, 400, `The stand-in refused the sign-in: ${wrong}.`, 'text/plain');
      const plan = plans.github;
      const back = new URL(client.redirectUri);
      if (plan.refuse) {
        back.searchParams.set('error', plan.refuse);
        back.searchParams.set('error_description', 'The user has denied your application access.');
      } else {
        const code = randomBytes(10).toString('hex');
        codes.set(code, { service: 'github', challenge: q.code_challenge, nonce: '', plan, used: false });
        back.searchParams.set('code', code);
      }
      back.searchParams.set('state', plan.state ?? q.state);
      res.writeHead(302, { location: back.toString(), 'cache-control': 'no-store' });
      return res.end();
    }
    if (req.method === 'POST' && at === '/login/oauth/access_token') {
      const form = new URLSearchParams(await readBody(req));
      const grant = codes.get(form.get('code') ?? '');
      const plan = grant?.plan ?? plans.github;
      const answer = (status: number, body: unknown, why?: string) => {
        seen.token.push({ service: 'github', status, ...(why ? { why } : {}) });
        send(res, status, body);
      };
      // GitHub names what went wrong in an answer that still has status 200.
      const refuse = (error: string, why: string) => answer(200, { error, error_description: why, error_uri: 'https://docs.github.com/' }, why);
      if (plan.tokenAnswer) return answer(plan.tokenAnswer.status, plan.tokenAnswer.body, 'planned');
      if (!/json/.test(String(req.headers.accept ?? ''))) return answer(200, 'error=not_asked_for_json', 'the answer was not asked for as JSON');
      if (form.get('client_id') !== client.id || form.get('client_secret') !== client.secret) return refuse('incorrect_client_credentials', 'the app id or secret is wrong');
      if (!grant || grant.service !== 'github') return refuse('bad_verification_code', 'unknown code');
      if (grant.used) return refuse('bad_verification_code', 'code used twice');
      if (form.get('redirect_uri') !== client.redirectUri) return refuse('redirect_uri_mismatch', 'redirect_uri differs');
      if (createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') !== grant.challenge) return refuse('bad_verification_code', 'PKCE verifier is wrong');
      grant.used = true;
      const token = `gho_${randomBytes(18).toString('base64url')}`;
      const scope = plan.github?.scope ?? 'user:email';
      tokens.set(token, { plan, scope: scope.split(',').filter(Boolean), forgotten: false });
      return answer(200, { access_token: token, token_type: plan.github?.tokenType ?? 'bearer', scope, ...(plan.github?.tokenExtra ?? {}) });
    }
    // The app deletes its token: its own id and secret as name and password, the token in the body.
    const forget = /^\/api\/v3\/applications\/([^/]+)\/token$/.exec(at);
    if (req.method === 'DELETE' && forget) {
      const told = JSON.parse((await readBody(req)) || '{}') as { access_token?: unknown };
      const token = typeof told.access_token === 'string' ? told.access_token : '';
      const note = (status: number, why?: string) => {
        seen.api.push({ method: 'DELETE', path: '/applications/:id/token', status, token: tail(token), ...(why ? { why } : {}) });
        res.writeHead(status, { 'cache-control': 'no-store' });
        res.end();
      };
      const basic = `Basic ${Buffer.from(`${client.id}:${client.secret}`, 'utf8').toString('base64')}`;
      if (decodeURIComponent(forget[1]) !== client.id || req.headers.authorization !== basic) return note(401, 'the app id or secret is wrong');
      const held = tokens.get(token);
      if (!held) return note(422, 'unknown token');
      if (held.plan.github?.forgetStatus) return note(held.plan.github.forgetStatus, 'planned');
      held.forgotten = true;
      seen.forgotten.push(tail(token));
      return note(204);
    }
    if (req.method === 'GET' && (at === '/api/v3/user' || at === '/api/v3/user/emails')) {
      const path = at.slice('/api/v3'.length);
      const token = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''))?.[1] ?? '';
      const note = (status: number, body: unknown, why?: string) => {
        seen.api.push({ method: 'GET', path, status, token: tail(token), ...(why ? { why } : {}) });
        send(res, status, body);
      };
      const held = tokens.get(token);
      if (!held || held.forgotten) return note(401, { message: 'Bad credentials', status: '401' }, held ? 'the token was deleted' : 'unknown token');
      if (!req.headers['x-github-api-version'] || !req.headers['user-agent']) return note(400, { message: 'Missing headers' }, 'no API version or no User-Agent');
      const account = held.plan.github ?? {};
      const emails = account.emails ?? [];
      if (path === '/user') {
        if (account.userAnswer) return note(account.userAnswer.status, account.userAnswer.body, 'planned');
        const first = String(emails[0]?.email ?? 'someone@northwind.example');
        // The public answer: the address here is the one the person shows to everybody, which is none.
        return note(200, {
          login: account.login === undefined ? `gh-${sha(first).slice(0, 10)}` : account.login,
          id: account.id === undefined ? Number.parseInt(sha(first).slice(0, 8), 16) + 1 : account.id,
          name: account.name === undefined ? 'Someone' : account.name,
          email: null,
          type: 'User',
        });
      }
      if (account.emailsAnswer) return note(account.emailsAnswer.status, account.emailsAnswer.body, 'planned');
      // Without the scope GitHub says the address is not there.
      if (!held.scope.includes('user:email') && !held.scope.includes('user')) return note(404, { message: 'Not Found', status: '404' }, 'the token may not read the addresses');
      const most = Number(url.searchParams.get('per_page') ?? 30);
      return note(200, emails.slice(0, most).map((e) => ({ visibility: null, ...e })));
    }
    send(res, 404, 'Not a page of the stand-in.', 'text/plain');
  };

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', base);
    // What a test tells the stand-in, and asks it.
    if (req.method === 'POST' && url.pathname === '/control/plan') {
      const told = JSON.parse((await readBody(req)) || '{}') as { service?: unknown; plan?: Plan };
      if (told.service !== 'microsoft' && told.service !== 'google' && told.service !== 'github') return send(res, 400, 'No such service.', 'text/plain');
      plans[told.service] = told.plan ?? {};
      return send(res, 200, { ok: true });
    }
    if (req.method === 'GET' && url.pathname === '/control/seen') return send(res, 200, seen);
    if (req.method === 'POST' && url.pathname === '/control/clear') {
      plans.microsoft = {};
      plans.google = {};
      plans.github = {};
      seen.authorize.length = 0;
      seen.token.length = 0;
      seen.api.length = 0;
      seen.forgotten.length = 0;
      return send(res, 200, { ok: true });
    }
    if (options.clients.github && (url.pathname === GITHUB || url.pathname.startsWith(`${GITHUB}/`))) return github(req, res, url, options.clients.github);
    for (const service of ['microsoft', 'google'] as const) {
      const p = paths[service];
      const client = options.clients[service];
      if (req.method === 'GET' && url.pathname === p.about) {
        return send(res, 200, {
          issuer: p.issuer,
          authorization_endpoint: base + p.authorize,
          token_endpoint: base + p.token,
          jwks_uri: base + p.keys,
          response_types_supported: ['code'],
          subject_types_supported: ['pairwise'],
          id_token_signing_alg_values_supported: ['RS256'],
        });
      }
      if (req.method === 'GET' && url.pathname === p.keys) {
        const keys =
          service === 'microsoft'
            ? [
                { ...published.jwk, issuer: p.issuer },
                { ...foreign.jwk, issuer: `${base}/microsoft/${MICROSOFT_PERSONAL}/v2.0` },
              ]
            : [published.jwk];
        return send(res, 200, { keys });
      }
      if (req.method === 'GET' && url.pathname === p.authorize) {
        const q = Object.fromEntries(url.searchParams);
        seen.authorize.push({ service, query: q });
        const wrong =
          q.client_id !== client.id
            ? 'the app id is not known'
            : q.redirect_uri !== client.redirectUri
              ? 'the address to come back to is not the registered one'
              : q.response_type !== 'code'
                ? 'response_type is not code'
                : !(q.scope ?? '').split(' ').includes('openid')
                  ? 'the scope has no openid'
                  : q.code_challenge_method !== 'S256' || !q.code_challenge
                    ? 'no PKCE challenge (S256)'
                    : !q.state || !q.nonce
                      ? 'no state or no nonce'
                      : '';
        // Like the real services: a request that is not right is answered on the spot, never sent back to the app.
        if (wrong) return send(res, 400, `The stand-in refused the sign-in: ${wrong}.`, 'text/plain');
        const plan = plans[service];
        const back = new URL(client.redirectUri);
        if (plan.refuse) {
          back.searchParams.set('error', plan.refuse);
          back.searchParams.set('error_description', 'The person did not finish.');
        } else {
          const code = randomBytes(18).toString('base64url');
          codes.set(code, { service, challenge: q.code_challenge, nonce: q.nonce, plan, used: false });
          back.searchParams.set('code', code);
        }
        back.searchParams.set('state', plan.state ?? q.state);
        res.writeHead(302, { location: back.toString(), 'cache-control': 'no-store' });
        return res.end();
      }
      if (req.method === 'POST' && url.pathname === p.token) {
        const form = new URLSearchParams(await readBody(req));
        const grant = codes.get(form.get('code') ?? '');
        const plan = grant?.plan ?? plans[service];
        const answer = (status: number, body: unknown, why?: string) => {
          seen.token.push({ service, status, ...(why ? { why } : {}) });
          send(res, status, body);
        };
        if (plan.tokenAnswer) return answer(plan.tokenAnswer.status, plan.tokenAnswer.body, 'planned');
        if (form.get('client_id') !== client.id || form.get('client_secret') !== client.secret) return answer(401, { error: 'invalid_client' }, 'the app id or secret is wrong');
        if (form.get('grant_type') !== 'authorization_code') return answer(400, { error: 'unsupported_grant_type' }, 'grant_type');
        if (!grant || grant.service !== service) return answer(400, { error: 'invalid_grant', error_description: 'The code is not known.' }, 'unknown code');
        if (grant.used) return answer(400, { error: 'invalid_grant', error_description: 'The code was used before.' }, 'code used twice');
        if (form.get('redirect_uri') !== client.redirectUri) return answer(400, { error: 'invalid_grant' }, 'redirect_uri differs');
        const verifier = form.get('code_verifier') ?? '';
        if (createHash('sha256').update(verifier).digest('base64url') !== grant.challenge) return answer(400, { error: 'invalid_grant', error_description: 'PKCE verification failed.' }, 'PKCE verifier is wrong');
        grant.used = true;
        const claims = { ...usualClaims(service, client, grant.nonce, plan), ...(plan.claims ?? {}) };
        for (const name of plan.without ?? []) delete claims[name];
        return answer(200, { token_type: 'Bearer', access_token: randomBytes(12).toString('base64url'), expires_in: 3600, id_token: sign(claims, plan.sign ?? 'right') });
      }
    }
    send(res, 404, 'Not a page of the stand-in.', 'text/plain');
  };

  const server: Server = createServer((req, res) => {
    handle(req, res).catch((err) => send(res, 500, String(err), 'text/plain'));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, '127.0.0.1', () => resolve());
  });

  return {
    base,
    issuerOf: (service) => (service === 'microsoft' ? `${base}/microsoft/organizations/v2.0` : service === 'github' ? `${base}/github` : `${base}/google`),
    plan(service, plan) {
      plans[service] = plan;
    },
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

/** A plan for a person who signs in without trouble. */
export function person(email: string, name: string, more: Record<string, unknown> = {}): Plan {
  return { claims: { email, name, ...more } };
}

// Run as a program: `node e2e-hosted/stand-in.ts`, with its settings in SICAYA_STAND_IN.
const asked = process.argv[1] ? pathToFileURL(process.argv[1]).href.toLowerCase() : '';
if (asked === import.meta.url.toLowerCase()) {
  let settings: { port: number; clients: Record<OidcService, Client> & { github?: Client } } | null = null;
  try {
    settings = JSON.parse(process.env.SICAYA_STAND_IN ?? 'null');
  } catch {
    settings = null;
  }
  if (!settings || !Number.isInteger(settings.port) || !settings.clients?.microsoft || !settings.clients?.google) {
    console.error('The stand-in needs SICAYA_STAND_IN: {"port": <number>, "clients": {"microsoft": {id, secret, redirectUri}, "google": {...}, "github": {...}}}. GitHub can be left out.');
    process.exit(2);
  }
  const running = await startStandIn(settings);
  console.log(`Stand-in for Microsoft, Google and GitHub on ${running.base}. It signs in whoever a test names. Never use it outside a test.`);
  const stop = () => void running.close().then(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
