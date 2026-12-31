import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '../../shared/types';
import { api, ApiError, setUnauthorizedHandler } from '../api/client';

interface Auth {
  /** undefined while the session is being checked, null when signed out. */
  user: User | null | undefined;
  /** True after "Log out" in this tab, until the next sign in. The guard then drops ?next=. */
  loggedOut: boolean;
  /** True when the session check could not reach the service (no answer, or 5xx): the app says so, not "sign in". */
  unreachable: boolean;
  /** Check the session again (the "Try again" of the service-down page). */
  retry(): void;
  signIn(email: string, password: string): Promise<User>;
  signInDemo(): Promise<User>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

/** Tabs of the app tell each other about a log out, so every tab goes to sign in at once. */
const CHANNEL = 'sicaya-auth';
const openChannel = () => (typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL));

/**
 * GET /api/session: the user, or null when signed out. Calls made while one is on the way share its answer,
 * so checks that overlap (the page load, the window getting the focus, the tab being shown) ask once.
 *
 * An answer can be stale: a sign in or a log out that ends while the question is on its way leaves an answer
 * that describes the session as it was before. Such an answer resolves to undefined and the caller drops it.
 * Without this, a slow "nobody is signed in" undid a sign in made after it was asked, and the page went back
 * to the sign-in page although the browser was signed in.
 */
let inFlight: { asked: number; answer: Promise<User | null> } | null = null;
/** Counts the sign ins and log outs of this page load. */
let sessionChanges = 0;
function sessionChanged(): void {
  sessionChanges++;
  // The next check asks again: the one on its way was asked of the session as it was.
  inFlight = null;
}
function fetchSession(): Promise<User | null | undefined> {
  const mine = (inFlight ??= { asked: sessionChanges, answer: api.get<{ user: User | null }>('/session').then((d) => d.user ?? null) });
  const done = () => {
    if (inFlight === mine) inFlight = null;
  };
  return mine.answer.then(
    (user) => {
      done();
      return mine.asked === sessionChanges ? user : undefined;
    },
    (error: unknown) => {
      done();
      if (mine.asked !== sessionChanges) return undefined;
      throw error;
    },
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [loggedOut, setLoggedOut] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // The session check. A service that does not answer (or answers 5xx) is not a signed-out visitor: the guard then
  // shows "Sicaya cannot reach its service" with Try again, and checks again by itself every few seconds.
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () =>
      fetchSession()
        .then((u) => {
          // undefined: a sign in or a log out came after this check was asked, and it has set the user.
          if (!live || u === undefined) return;
          setUnreachable(false);
          setUser(u);
        })
        .catch((e) => {
          if (!live) return;
          const down = !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
          if (down) {
            setUnreachable(true);
            timer = setTimeout(() => live && void check(), 5000);
          } else {
            setUnreachable(false);
            setUser(null);
          }
        });
    void check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    // A page restored by the Back button from the browser's cache checks the session again,
    // so a signed-out visitor sees nothing of it.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setUser(undefined);
      retry();
    };
    window.addEventListener('pageshow', onShow);
    // Coming back to the tab (or the window) checks the session again: another tab may have logged out.
    // An answer with no user signs this tab out; a failure leaves it as it is.
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      fetchSession()
        .then((next) => {
          if (next === undefined) return;
          setUser((u) => (next && u && u.id === next.id ? u : next));
        })
        .catch(() => undefined);
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    const channel = openChannel();
    if (channel) channel.onmessage = (e) => {
      if (e.data === 'signed-out') {
        setLoggedOut(true);
        setUser(null);
      }
    };
    return () => {
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
      channel?.close();
    };
  }, [retry]);

  const signIn = useCallback(async (email: string, password: string) => {
    const d = await api.post<{ user: User }>('/session', { email, password });
    sessionChanged();
    // A sign in that worked shows the service answers. A check that was dropped as stale can no longer say so.
    setUnreachable(false);
    setLoggedOut(false);
    setUser(d.user);
    return d.user;
  }, []);
  const signInDemo = useCallback(async () => {
    const d = await api.post<{ user: User }>('/session/demo');
    sessionChanged();
    setUnreachable(false);
    setLoggedOut(false);
    setUser(d.user);
    return d.user;
  }, []);
  const signOut = useCallback(async () => {
    try {
      await api.del('/session');
    } finally {
      sessionChanged();
      setLoggedOut(true);
      setUser(null);
      const channel = openChannel();
      channel?.postMessage('signed-out');
      channel?.close();
    }
  }, []);

  const value = useMemo(
    () => ({ user, loggedOut, unreachable, retry, signIn, signInDemo, signOut }),
    [user, loggedOut, unreachable, retry, signIn, signInDemo, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(AuthContext);
  if (!a) throw new Error('useAuth outside AuthProvider');
  return a;
}
