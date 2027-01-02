import type { Router } from 'express';
import type { Blocked } from './blocked';
import type { Hosted, WayId } from './hosted';
import type { Activity } from './activity';
import type { Invited } from './invited';
import type { People } from './people';
import type { ActivityRecord } from './record';
import type { Way } from './oidc';
import type { Signer } from './signed';
import type { Store } from './store';
import type { Sessions } from './session';
import type { Stores } from './stores';
import type { User } from '../shared/types';

/** The parts of a hosted copy (server/hosted.ts), made once for the whole app. */
export interface HostedParts {
  config: Hosted;
  signer: Signer;
  /** The invitation list: the file on the computer of the copy, and what the owners did on the People screen. */
  invited: Invited;
  /** The block list: who is never signed in, invited or not. The file, and the addresses the owners blocked. */
  blocked: Blocked;
  /** The people as the owners keep them in the app (server/people.ts). */
  people: People;
  /** What each person did here, for the owners (server/activity.ts). */
  activity: Activity;
  /** One line for each thing that happens here, for the owners (server/record.ts). Null on a copy without owners. */
  record: ActivityRecord | null;
  /** The ways to sign in that are set up. */
  ways: Map<WayId, Way>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** The signed-in user. Always set inside route modules, except on /session. */
      user?: User;
      sid?: string;
    }
  }
}

/** What every route module receives. */
export interface Ctx {
  /**
   * The data of ONE visitor (server/stores.ts). A route module is set up once for each visitor, with that visitor's
   * store, so a route can reach only the data of the person who asks. With nobody signed in (the /session routes)
   * it is the lobby store: the people and the starting data.
   */
  store: Store;
  sessions: Sessions;
  /** Everyone who can sign in, the same for every visitor. For the session routes. */
  people: Pick<Stores, 'users' | 'addUser' | 'roomFor'>;
  /**
   * Set on a hosted copy only (SICAYA_HOSTED=1): invited people sign in with Microsoft, Google or GitHub, and, where
   * GitHub is open to anyone (SICAYA_GITHUB_OPEN=1), so does anyone with a GitHub account. Null on a laptop.
   */
  hosted: HostedParts | null;
}

/**
 * A route module is a file server/routes/<name>.ts whose default export is made with defineRoutes.
 * The router is mounted at /api and already requires a session (paths under /session excepted).
 * Paths are written without the /api prefix: router.get('/templates', ...).
 * The function runs once for each visitor (see Ctx.store): keep state of your own in `store`, in a slot
 * (`store.slot`), never in a variable of the module, which every visitor would share.
 */
export type RouteModule = (router: Router, ctx: Ctx) => void;

export function defineRoutes(fn: RouteModule): RouteModule {
  return fn;
}

/** Send a JSON error the front end shows as it is: { error: message }. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
