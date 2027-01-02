// createApp(): the dummy back end as an Express app, every route under /api.
// Route modules are found in server/routes/*.ts: add a file, there is no list to edit. They mount in
// file-name order. Two modules that define the same method and path stop the server with an error naming
// both files, so no module can take over another one's route by its name.
// Each visitor has a store of their own (server/stores.ts), and the route modules are set up once for each store,
// so a route reaches only the data of the visitor who asks.
import express, { type ErrorRequestHandler, type Router } from 'express';
import { HttpError, type Ctx, type HostedParts, type RouteModule } from './context';
import { hostedOf } from './hosted';
import { createBlocked } from './blocked';
import { createActivity } from './activity';
import { createInvited } from './invited';
import { createPeople } from './people';
import { createAnswers, createShare, LimitReached, NOT_SAVED_TEXT, SHARE_TEXT, TOLD, tooLargeText, Unavailable } from './limits';
import { PERSIST, savedOwners, sweepTemps } from './persist';
import { createRecord } from './record';
import { createGitHubWay, githubOpenOf } from './github';
import { createWay } from './oidc';
import { createSessions, isNewcomerId } from './session';
import { createSigner } from './signed';
import type { Store } from './store';
import { createStores, heapBytes, MEMORY_SHARE, type Stores } from './stores';

/** The most a hosted copy reads of one request body. */
export const HOSTED_BODY = '64kb';
/** A request whose body was read: when the body was here, so the time to take it apart is counted (hosted copy). */
type Timed = { bodyAt?: number };

export const QUIET_HEADER = 'X-Sicaya-Quiet';
export const STATUS_HEADER = 'X-Sicaya-Status';
const QUIET_STATUSES = new Set([400, 404, 409]);
/** The changes whose refusal is an expected answer to a wrong value the visitor typed, and which statuses of it
 *  are expected: a wrong password at sign in, a company form the server refuses (a name already taken). */
const QUIET_CHANGES: Record<string, Set<number>> = {
  'POST /session': new Set([401]),
  'POST /companies': new Set([400]),
  // The People screen: an address that is not one, or a person who is invited, removed or blocked already.
  'POST /people': new Set([400, 409]),
  'POST /people/remove': new Set([400, 409]),
  'POST /people/block': new Set([400, 409]),
  'POST /people/unblock': new Set([400, 409]),
};

/** The statuses that a request asking to be quiet gets back as 200, or null when it cannot be quiet. */
export function quietStatuses(method: string, path: string): Set<number> | null {
  if (method === 'GET') return QUIET_STATUSES;
  return QUIET_CHANGES[`${method} ${path.replace(/\/+$/, '') || '/'}`] ?? null;
}

const modules = import.meta.glob<{ default: RouteModule }>('./routes/*.ts', { eager: true });

/**
 * The parts of a hosted copy, or null on a laptop. Throws, with a message that names what is missing or wrong, when
 * SICAYA_HOSTED is set and the copy cannot be a safe one: the app then does not start at all (server/hosted.ts).
 */
/** "Microsoft", "Microsoft or Google", "Microsoft, Google or GitHub". */
const listOf = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : (names[0] ?? ''));

/** `theStores`: the stores of the app, which are made after these parts; asked for only once a request is here. */
function hostedParts(theStores: () => Stores): HostedParts | null {
  const config = hostedOf(process.env);
  if (!config) return null;
  // One line for each thing that happens here, for the Activity screen of the owners (server/record.ts). A copy
  // without owners has nobody to show it to, and keeps none.
  const record = config.owners.length ? createRecord({ keepMonths: config.recordKeepMonths }) : null;
  let people;
  try {
    // The two files on the computer of the copy, and over them what the owners did on the People screen.
    people = createPeople({
      invited: createInvited(config.invitedFile),
      blocked: createBlocked(config.blockedFile),
      owners: config.owners,
      keepDays: config.removedKeepDays,
      forgetData: (userId) => {
        if (!theStores().forget(userId)) return false;
        // Their lines in the record stay as counts, and nothing in them says any more whose they were. False when
        // a file of the record could not be rewritten: the person is looked at again in an hour (server/people.ts).
        return record ? record.forget(userId) : true;
      },
    });
  } catch (err) {
    throw new Error(`The hosted copy (SICAYA_HOSTED) cannot start:\n- ${err instanceof Error ? err.message : String(err)}`);
  }
  console.log(
    `Hosted copy at ${config.publicUrl.origin}: invited people sign in with ${listOf(config.ways.map((w) => w.label))}.` +
      (config.githubOpen ? ' GitHub is OPEN TO ANYONE (SICAYA_GITHUB_OPEN=1): a person who is not invited signs in with GitHub too, with data of their own.' : ''),
  );
  console.log(
    config.owners.length
      ? `Owners (SICAYA_OWNERS): ${config.owners.length}. They invite, remove and block people on the People screen; the data of a removed person is kept for ${config.removedKeepDays} days. What people do here is kept in a record, for the Activity screen: ${config.recordKeepMonths} ${config.recordKeepMonths === 1 ? 'month' : 'months'} of it, this month included.`
      : 'No owners (SICAYA_OWNERS is not set): the copy has no People screen. People are let in with the invitation list and kept out with the block list.',
  );
  const { limits } = config;
  console.log(
    `Limits for one person: ${limits.companies} companies of their own, ${limits.runs} runs kept, ${limits.casesARun} cases a run, ${limits.casesAMinute} cases started a minute, ${limits.dataMb} MB of saved data, ` +
      (limits.busySeconds >= 60 ? "no limit on the app's time." : `${limits.busySeconds} ${limits.busySeconds === 1 ? 'second' : 'seconds'} of the app's time a minute.`) +
      (config.githubOpen ? ` People who are not invited: ${limits.openPeople} at most.` : ''),
  );
  const mb = (n: number) => Math.round(n / 1_048_576);
  console.log(`Memory: the data of the people at work may take about ${mb(heapBytes() * MEMORY_SHARE)} MB at once (45% of a heap of ${mb(heapBytes())} MB); past that it leaves memory and is read back from disk.`);
  if (!PERSIST) {
    console.log('SICAYA_PERSIST=0: NOTHING IS SAVED on this copy. A restart loses everything, the data limit does nothing and nothing ever leaves memory. That is for the tests only.');
  }
  // A process that was killed in the middle of a save left a half-written file behind: it goes now.
  const leftovers = sweepTemps();
  if (leftovers) console.log(`Removed ${leftovers} half-written ${leftovers === 1 ? 'file' : 'files'} a save left behind when the app was stopped in the middle of it.`);
  // What each person did here, for the owners (server/activity.ts).
  const activity = createActivity({
    people,
    limits: config.limits,
    peek: (userId) => theStores().peek(userId),
    runningAtStart: () => new Set([...theStores().lobby.companies.values()].filter((c) => c.status === 'running').map((c) => c.id)),
    uninvited: () => savedOwners(isNewcomerId).length,
    record,
  });
  return { config, signer: createSigner(config.secret, Date.now, config.publicUrl.origin), invited: people.invited, blocked: people.blocked, people, activity, record, ways: new Map(config.ways.map((w) => [w.id, w.id === 'github' ? createGitHubWay(w, { log: (line) => console.log(line) }) : createWay(w)])) };
}

export function createApp() {
  // First of all: a hosted copy that is not set up right must not come up as the open demo.
  // The stores are made a few lines down, with the limits of the hosted copy: its parts ask for them only later.
  const hosted = hostedParts(() => stores);
  const stores = createStores(
    hosted ? { limits: { dataBytes: hosted.config.limits.dataMb * 1_048_576, openPeople: hosted.config.limits.openPeople, isNewcomer: isNewcomerId } } : {},
  );
  const sessions = createSessions(stores, hosted && { signer: hosted.signer, invited: hosted.invited, blocked: hosted.blocked, days: hosted.config.sessionDays, secure: hosted.config.secure, githubOpen: githubOpenOf(hosted.config) });
  const ctxOf = (store: Store): Ctx => ({ store, sessions, people: stores, hosted });
  // A hosted copy: how much of the app's time each person takes within a minute (server/limits.ts).
  const share = hosted ? createShare(hosted.config.limits.busySeconds) : null;
  // A hosted copy: how many answers of one person are under way at once, and the reader of a request body. The
  // largest body the pages send is the form of a company of one's own, under 20 KB (server/limits.ts, SETTINGS_MOST).
  const answers = createAnswers();
  const readBody = express.json({
    limit: HOSTED_BODY,
    verify: (req) => {
      (req as Timed).bodyAt = performance.now();
    },
  });

  /** Every route module, set up for one store. */
  const routesOf = (store: Store): Router => {
    const routes = express.Router();
    const owners = new Map<string, string>();
    for (const file of Object.keys(modules).sort()) {
      const sub = express.Router();
      modules[file].default(sub, ctxOf(store));
      for (const layer of sub.stack as { route?: { path: unknown; methods: Record<string, boolean> } }[]) {
        if (!layer.route) continue;
        for (const method of Object.keys(layer.route.methods)) {
          const key = `${method.toUpperCase()} ${String(layer.route.path)}`;
          const other = owners.get(key);
          if (other && other !== file) throw new Error(`${key} is defined in both ${other} and ${file}.`);
          owners.set(key, file);
        }
      }
      routes.use(sub);
    }
    return routes;
  };
  // Kept by the store itself, so the routes of a store that left memory (server/stores.ts) go with it.
  const routers = new WeakMap<Store, Router>();
  const routerOf = (store: Store): Router => {
    let routes = routers.get(store);
    if (!routes) routers.set(store, (routes = routesOf(store)));
    return routes;
  };
  // Set up once now, for the lobby, so two modules with the same route still stop the server when it starts.
  routerOf(stores.lobby);

  const api = express.Router();
  if (hosted) {
    // A change must come from a page of this copy. The session cookie is sent with requests from any address under
    // the same domain (SameSite=Lax does not stop a neighbouring address), so a browser that says where a change
    // comes from (Origin, Sec-Fetch-Site) is believed, and a change from elsewhere is refused. A caller that is not
    // a browser sends neither and passes: it holds no cookie it was not given.
    const own = hosted.config.publicUrl.origin;
    api.use((req, res, next) => {
      if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
      const from = req.get('origin');
      const site = req.get('sec-fetch-site');
      if ((from !== undefined && from !== own) || (site !== undefined && site !== 'same-origin' && site !== 'none')) {
        return void res.status(403).json({ error: 'This request did not come from a page of Sicaya.' });
      }
      next();
    });
  }
  // One person on their own computer: every body is read here, as it always was. A hosted copy reads a body later
  // and only for a signed-in person who is within their share (below): a body is held whole in memory while it is
  // read, so nobody who has not signed in, and nobody who was asked to wait, has one read.
  if (!hosted) api.use(express.json({ limit: '1mb' }));
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // A quiet read (GET with X-Sicaya-Quiet: 1, sent by the app's own client) answers an expected miss
  // (400, 404, 409) as 200 with the real status in X-Sicaya-Status, so a typed address for something that
  // does not exist shows the not-found page without the browser logging a failed request. The same holds for
  // the expected refusal of the few changes in QUIET_CHANGES (a wrong password, a company name already taken).
  // Every other status, and every other change, stays as it is; a request without the header (tests, scripts)
  // sees the real status.
  api.use((req, res, next) => {
    if (req.get(QUIET_HEADER) !== '1') return next();
    const quiet = quietStatuses(req.method, req.path);
    if (!quiet) return next();
    const status = res.status.bind(res);
    res.status = (code: number) => {
      if (quiet.has(code)) {
        res.setHeader(STATUS_HEADER, String(code));
        return status(200);
      }
      return status(code);
    };
    next();
  });
  api.use(sessions.read);
  api.use(sessions.require);
  // The routes of the visitor who asks, on that visitor's own store. With nobody signed in only the /session routes
  // get this far (sessions.require), and they are served on the lobby store.
  api.use((req, res, next) => {
    // The /session routes need nobody's data (who am I, log out, the sign-in itself). They are served on the lobby
    // store for a signed-in person too, so "Log out" works while that person's saved file cannot be read.
    if (!req.user || req.path === '/session' || req.path.startsWith('/session/')) return void routerOf(stores.lobby)(req, res, next);
    if (!hosted || !share) {
      // One person on their own computer. The visitor's store is held until the answer is out ('close' comes after
      // 'finish', and also when the visitor went away before the answer was sent), so it cannot leave memory in the
      // middle of a request. Every change the API makes is written to disk once the answer is out, as it always was,
      // so a restart keeps it (server/persist.ts). Reads can settle runs (effects on records) too; those are saved
      // with the next change, or worked out again.
      const { store, done } = stores.use(req.user.id);
      res.on('close', done);
      if (req.method !== 'GET' && req.method !== 'HEAD') res.on('finish', () => store.save?.());
      return void routerOf(store)(req, res, next);
    }
    // A hosted copy. The app answers everybody on one thread, so the time it spends on this person is time the others
    // wait: a person who took their share of a minute is asked to wait, before anything is done for them, and before
    // anything they sent with the request is read.
    const userId = req.user.id;
    const wait = share.wait(userId);
    if (wait > 0) {
      hosted.record?.limit(userId, 'pace');
      res.setHeader('Retry-After', String(wait));
      return void res.status(429).json({ error: SHARE_TEXT });
    }
    // Nor does one person have more than so many answers under way at once: an answer that is not read stays in
    // memory, and nothing else counts it (server/limits.ts).
    if (answers.full(userId)) {
      hosted.record?.limit(userId, 'pace');
      res.setHeader('Retry-After', '1');
      return void res.status(429).json({ error: SHARE_TEXT });
    }
    answers.add(userId, res);
    // Now the body, if the request has one. The clock starts when the body is here (reading it off the network is
    // waiting, not work), so taking it apart is part of the person's time, also when it is not valid.
    readBody(req, res, (bodyError?: unknown) => {
      const started = (req as Timed).bodyAt ?? performance.now();
      let counted = false;
      const count = () => {
        if (counted) return;
        counted = true;
        share.add(userId, performance.now() - started);
      };
      if (bodyError) {
        count();
        return next(bodyError);
      }
      // Throws Unavailable when no store can be had now (the memory ceiling, or no room for one more person who is
      // not invited): answered below as 503. Bringing a person's data back into memory is part of their time too.
      // (This runs after the body was read, so what is thrown here is handed on by hand.)
      let held;
      try {
        held = stores.use(userId);
      } catch (err) {
        count();
        return next(err);
      }
      const { store, done, keep, drop, unsaved } = held;
      res.on('close', () => {
        done();
        count();
      });
      const change = req.method !== 'GET' && req.method !== 'HEAD';
      const { dataMb } = hosted.config.limits;
      const end = res.end.bind(res) as (...args: unknown[]) => typeof res;
      let ended = false;
      // A change is written to disk BEFORE its answer goes out, so nobody is told "done" for a change that is not on
      // disk. A change that cannot be written (the disk is full, or the person's data would pass the limit of
      // server/limits.ts) is taken back: the store leaves memory unsaved, the person's next request starts from what
      // is on disk, and the answer says so in place of the route's own.
      res.end = ((...args: unknown[]) => {
        if (ended) return end(...args);
        ended = true;
        const status = Number(res.getHeader(STATUS_HEADER)) || res.statusCode;
        if (status >= 500) {
          // The app itself failed in the middle of this request, so nobody knows how far it got. What is in memory
          // is not kept and never written: the person's next request starts from what is on disk, which holds every
          // change they were told is kept. (Where nothing is on disk, the tests, memory is all there is: it stays.)
          if (PERSIST) drop();
          else if (change) unsaved();
        } else if (change) {
          // A change that was refused (400 and up; a quiet refusal is a 200 with the real status beside it) writes
          // nothing: a wrong request must not cost a whole save. The routes check a request before they change
          // anything; should one of them have changed part of the way all the same, that stays in memory and is
          // written with the person's next change, or when their data leaves memory.
          if (status >= 400) unsaved();
          else {
            const how = keep();
            if (how === 'too-large') hosted.record?.limit(userId, 'saved-data');
            // The change is on disk: what the route noted of it goes into the record (server/record.ts). A change
            // that was not kept leaves no line.
            else if (how !== 'failed') hosted.record?.flush(res, userId);
            if (how === 'too-large' || how === 'failed') {
              drop();
              if (!res.headersSent) {
                for (const name of ['Content-Length', 'Content-Type', 'ETag', 'Location']) res.removeHeader(name);
                count();
                res.status(507).json({ error: how === 'too-large' ? tooLargeText(dataMb) : NOT_SAVED_TEXT, ...TOLD });
                return res;
              }
            }
          }
        }
        // The answer is handed over (a slow reader does not hold the clock), and from here the store is free to
        // leave memory. When this person's data grew past the ceiling, other people's data leaves memory now, and
        // that is this person's time too: the clock stops after it.
        const out = end(...args);
        done();
        count();
        return out;
      }) as typeof res.end;
      routerOf(store)(req, res, next);
    });
  });
  api.use((_req, res) => void res.status(404).json({ error: 'Not found.' }));

  const onError: ErrorRequestHandler = (err, req, res, _next) => {
    // A person who reached one of their limits (server/limits.ts): the record of the copy notes which one.
    if (err instanceof LimitReached && req.user) hosted?.record?.limit(req.user.id, err.limit);
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err instanceof Unavailable) {
      res.setHeader('Retry-After', err.kind === 'busy' ? '5' : '3600');
      return void res.status(503).json({ error: err.message, ...TOLD });
    }
    if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'The request is not valid JSON.' });
    // Other client errors of the body parser (too large, unknown charset or encoding), and an address with a broken
    // percent sign in it (the router's URIError): their own status, a plain sentence, nothing in the log.
    const status = typeof err?.status === 'number' ? err.status : typeof err?.statusCode === 'number' ? err.statusCode : 0;
    if ((err?.expose || err instanceof URIError) && status >= 400 && status < 500) {
      const sentence =
        status === 413 ? 'The request is too large.' : status === 415 ? 'The request is not in a form the server reads.' : 'The request is not valid.';
      return void res.status(status).json({ error: sentence });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  };
  api.use(onError);

  const app = express();
  app.disable('x-powered-by');
  if (hosted) {
    // On every answer of a hosted copy, the pages and files too (server/index.ts serves them through this app).
    const { secure } = hosted.config;
    app.use((_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // No other site may show this app in a frame of its own, where a click could be led astray.
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
      // Other sites learn nothing of where a visitor was. "same-origin" (not "no-referrer") keeps the Origin of the
      // app's own requests, which the check above reads.
      res.setHeader('Referrer-Policy', 'same-origin');
      if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
      next();
    });
  }
  app.use('/api', api);
  return Object.assign(app, { ctx: ctxOf(stores.lobby), stores });
}
