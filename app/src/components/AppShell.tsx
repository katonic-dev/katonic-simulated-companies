import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { askMode, BuildLine } from './real';
import { initialsOf } from './ui';

type Section = 'companies' | 'templates' | 'runs' | 'people' | 'activity';

function sectionOf(pathname: string): Section {
  if (pathname.startsWith('/templates')) return 'templates';
  if (pathname.startsWith('/runs') || pathname.startsWith('/compare')) return 'runs';
  if (pathname.startsWith('/people')) return 'people';
  if (pathname.startsWith('/activity')) return 'activity';
  return 'companies';
}

/**
 * The top bar of every signed-in page: logo, Companies, Agent templates, Runs, and the account menu. An owner of a
 * hosted copy also has People (who may sign in) and Activity (how much each person uses the copy).
 */
export function TopBar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const current = sectionOf(pathname);
  const item = (s: Section, to: string, label: string) => (
    <Link to={to} aria-current={current === s ? 'page' : undefined}>
      {label}
    </Link>
  );
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/companies" className="brand">
          <img src="/sicaya-white.svg" alt="" />
          <span>Sicaya</span>
        </Link>
        <nav aria-label="Main" className="topnav">
          {item('companies', '/companies', 'Companies')}
          {item('templates', '/templates', 'Agent templates')}
          {item('runs', '/runs', 'Runs')}
          {user?.owner && item('people', '/people', 'People')}
          {user?.owner && item('activity', '/activity', 'Activity')}
        </nav>
        <AccountMenu />
      </div>
    </header>
  );
}

/** The account menu at the right end of the top bar: the user's name, the demo line, Log out. */
export function AccountMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Asked before the menu is opened, so that its line is there when it opens.
  useEffect(() => void askMode(), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const inside = box.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) button.current?.focus(); // focus goes back to the account button, not to <body>
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;
  const logOut = async () => {
    setOpen(false);
    await signOut(); // the guard then shows /sign-in
  };
  return (
    <div
      className="account"
      ref={box}
      onBlur={(e) => {
        // Focus leaving the menu (Tab past Log out) closes it. The panel takes focus itself (tabIndex -1),
        // so a click on its text keeps it open.
        if (open && !(e.relatedTarget instanceof Node && box.current?.contains(e.relatedTarget))) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="account-button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? 'account-panel' : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="account-avatar" aria-hidden="true" data-initials={initialsOf(user.name)} />
        {user.name}
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <div className="account-panel" id="account-panel" role="group" aria-label="Account" tabIndex={-1}>
          <div>
            <div className="account-name">{user.name}</div>
            <div className="account-email">{user.email}</div>
          </div>
          <BuildLine keepRoom />
          <div>
            <button type="button" className="btn btn-small" onClick={logOut}>
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Layout route for every signed-in page: top bar, then <main> with the page. */
export function AppShell() {
  return (
    <div className="page">
      <TopBar />
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
