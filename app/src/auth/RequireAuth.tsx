import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '../components/ui';
import { useAuth } from './AuthProvider';

/**
 * The page before the app: the brand bar and one line. Shown while the session is being checked (a slow line shows
 * "Loading Sicaya", never a blank page) and when the service cannot be reached (never the sign-in page then).
 */
export function WaitPage({ down, onRetry }: { down?: boolean; onRetry?: () => void }) {
  return (
    <div className="page">
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/companies" className="brand">
            <img src="/sicaya-white.svg" alt="" />
            <span>Sicaya</span>
          </a>
        </div>
      </header>
      <main className="main">
        {down ? (
          <div className="empty" role="alert">
            <p className="error-text">Sicaya cannot reach its service right now. It tries again by itself every few seconds.</p>
            <Button variant="small" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="loading" role="status">
            Loading Sicaya
          </p>
        )}
      </main>
    </div>
  );
}

/** The guard: a signed-out visitor goes to /sign-in?next=<where they were going>. */
export function RequireAuth() {
  const { user, loggedOut, unreachable, retry } = useAuth();
  const location = useLocation();
  if (user === undefined) return <WaitPage down={unreachable} onRetry={retry} />;
  if (user === null) {
    if (loggedOut) return <Navigate to="/sign-in" replace />;
    const next = location.pathname + location.search;
    return <Navigate to={`/sign-in?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

/**
 * Where to go after signing in: ?next= when it resolves to a page of this app (same origin), else Companies.
 * Resolving it as a URL refuses every form of another site ("//x", "/\\x", "https://x"), which the browser
 * would read as an address elsewhere.
 */
export function nextPath(search: string, origin: string = window.location.origin): string {
  const next = new URLSearchParams(search).get('next');
  if (!next || !next.startsWith('/')) return '/companies';
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return '/companies';
  }
  // "/.//x" loses its dot when read as an address and would come back as "//x", which a browser reads as another site.
  if (url.origin !== origin || url.pathname.startsWith('//') || url.pathname.startsWith('/sign-in')) return '/companies';
  return url.pathname + url.search + url.hash;
}
