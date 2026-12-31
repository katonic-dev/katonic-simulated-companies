import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { RequireAuth } from './auth/RequireAuth';
import { AppShell } from './components/AppShell';
import { Button, ErrorNote, Loading } from './components/ui';
import { CompanyFrame } from './company/CompanyFrame';
import { companyRoutes, shellRoutes, type PageRoute } from './routes';
import SignInPage from './pages/SignInPage';
import NotFoundPage from './pages/NotFoundPage';

const reloadPage = () => window.location.reload();

/**
 * Keeps one broken page (or the company frame) from blanking the app. Resets when the address changes.
 * `onReset` runs when a shown failure is reset or left (a lazy page then loads its chunk again next time).
 */
export class PageBoundary extends Component<{ children: ReactNode; resetKey: string; onReset?: () => void }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.props.onReset?.();
      this.setState({ error: undefined });
    }
  }
  componentWillUnmount() {
    this.props.onReset?.();
  }
  render() {
    if (this.state.error) return <ErrorNote error={{ message: 'This page could not be shown.' }} onRetry={reloadPage} />;
    return this.props.children;
  }
}

/** The last line of defence: anything outside a page that throws (shell, frame, sign-in) shows a plain bar and a reload. */
class RootBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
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
          <div className="empty" role="alert">
            <p className="error-text">Something went wrong and the app could not be shown.</p>
            <Button variant="small" onClick={reloadPage}>
              Reload
            </Button>
          </div>
        </main>
      </div>
    );
  }
}

function PageHost({ Page }: { Page: PageRoute['Page'] }) {
  const { pathname } = useLocation();
  return (
    <PageBoundary resetKey={pathname} onReset={Page.retry}>
      <Suspense fallback={<Loading />}>
        <Page />
      </Suspense>
    </PageBoundary>
  );
}

/** The company frame inside its own boundary, so a bad company record shows a note under the shell. */
function FrameHost() {
  const { pathname } = useLocation();
  return (
    <PageBoundary resetKey={pathname}>
      <CompanyFrame />
    </PageBoundary>
  );
}

/**
 * After a link or a redirect (PUSH, REPLACE) to a new path (not a new query on the same path): scroll to the top and move focus to the page's h1
 * once it is shown, so a screen reader starts at the new page. Back and Forward (POP) keep the browser's
 * own scroll position and focus.
 */
/** The element is an open menu's button (aria-expanded) or sits inside the panel such a button controls. */
function inOpenPopup(el: Element): boolean {
  if (el.closest('[aria-expanded="true"]')) return true;
  return Array.from(document.querySelectorAll('[aria-expanded="true"][aria-controls]')).some((c) =>
    document.getElementById(c.getAttribute('aria-controls') ?? '')?.contains(el),
  );
}

function NavigationEffects() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const first = useRef(true);
  const lastPath = useRef(pathname);
  useEffect(() => {
    // Only a new path is a new page: a change of the query on the same path (a filter, a choice made with
    // setParams and replace) changes the navigation type but keeps the scroll position and the focus.
    const samePath = lastPath.current === pathname;
    lastPath.current = pathname;
    if (first.current) {
      first.current = false;
      return;
    }
    if (samePath || type === 'POP') return;
    window.scrollTo(0, 0);
    const before = document.activeElement;
    const focusH1 = () => {
      // A page that put focus in one of its fields itself (autoFocus) keeps it.
      if (document.activeElement?.matches('main input, main select, main textarea')) return true;
      // Focus the user moved somewhere else while the page was loading (the account menu, say) stays there.
      const now = document.activeElement;
      if (now && now !== before && now !== document.body && document.contains(now)) return true;
      // A menu the user opened while the page was loading (the account menu) keeps its focus too: the new page can
      // come in after the click that opened it, so `before` may already be that menu's button.
      if (now && inOpenPopup(now)) return true;
      const h1 = document.querySelector<HTMLElement>('main h1');
      if (!h1) return false;
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
      return true;
    };
    if (focusH1()) return;
    const observer = new MutationObserver(() => {
      if (focusH1()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const stop = setTimeout(() => observer.disconnect(), 5000);
    return () => {
      observer.disconnect();
      clearTimeout(stop);
    };
  }, [pathname, type]);
  return null;
}

export default function App() {
  return (
    <RootBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <NavigationEffects />
          <Routes>
            <Route path="/sign-in" element={<SignInPage />} />
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/companies" replace />} />
                {shellRoutes.map(({ path, Page }) => (
                  <Route key={path} path={path} element={<PageHost Page={Page} />} />
                ))}
                <Route path="/companies/:id" element={<FrameHost />}>
                  {companyRoutes.map(({ path, Page }) =>
                    path === '' ? (
                      <Route key="index" index element={<PageHost Page={Page} />} />
                    ) : (
                      <Route key={path} path={path} element={<PageHost Page={Page} />} />
                    ),
                  )}
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </RootBoundary>
  );
}
