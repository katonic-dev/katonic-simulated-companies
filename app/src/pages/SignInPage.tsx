// Lead. Route /sign-in (new page, the same look as the screens).
// On a laptop: the form and the demo account. On a hosted copy (server/hosted.ts): "Sign in with Microsoft",
// "Sign in with Google" and "Sign in with GitHub", for invited people, each shown when the copy is set up for it.
// Where the copy opens GitHub to anyone (a way with `open`), the page says so: anyone with a GitHub account signs in
// there, and the other services stay for invited people.
// Which of the two this copy is comes from GET /api/session/ways.
import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { SignInNote, SignInWays } from '../../shared/types';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { nextPath, WaitPage } from '../auth/RequireAuth';
import { useWays } from '../auth/ways';
import { BuildLine } from '../components/real';
import { SignInArt } from '../components/SignInArt';
import { Button, Card, ErrorNote, Field, H1, Input, Loading, PageLabel, usePageTitle } from '../components/ui';

export default function SignInPage() {
  const { user, unreachable, retry } = useAuth();
  const { search } = useLocation();
  const { ways, retry: askWaysAgain } = useWays();
  usePageTitle('Sign in');

  if (user) return <Navigate to={nextPath(search)} replace />;
  // The service does not answer: say so, rather than a form whose buttons can only fail.
  if (user === undefined && unreachable) return <WaitPage down onRetry={retry} />;

  // A laptop copy with no password chosen, seen from its own computer: nothing to sign in with, one button to go on.
  const open = !!ways && !ways.hosted && ways.form !== true && ways.demo !== false;

  return (
    <div className="page signin-page">
      <div className="signin-hero">
        <header className="topbar">
          <div className="topbar-inner">
            <span className="brand">
              <img src="/sicaya-white.svg" alt="" />
              <span>Sicaya</span>
            </span>
          </div>
        </header>
        <SignInArt />
        {ways && !ways.hosted && ways.facts && <HeroFacts facts={ways.facts} />}
      </div>
      <main className="signin-wrap">
        <section className="page-head">
          <PageLabel>{open ? 'This computer' : 'Sign in'}</PageLabel>
          <H1>{open ? 'Welcome back' : 'Sign in to Sicaya'}</H1>
          <p className="intro">Test your own agent on a simulated company.</p>
        </section>
        {ways === undefined ? (
          <Card>
            <Loading />
          </Card>
        ) : ways === null ? (
          <ErrorNote error={{ message: 'Sicaya cannot reach its service right now. Try again in a moment.' }} onRetry={askWaysAgain} />
        ) : ways.hosted ? (
          <InvitedSignIn ways={ways} next={nextPath(search)} />
        ) : (
          <FormSignIn form={ways.form === true} demo={ways.demo !== false} />
        )}
        <BuildLine />
      </main>
    </div>
  );
}

/** On the picture side of a laptop copy: what the copy holds, and where to read more. */
function HeroFacts({ facts }: { facts: NonNullable<SignInWays['facts']> }) {
  const rows: [number, string][] = [
    [facts.companies, 'simulated companies'],
    [facts.systems, 'systems'],
    [facts.operations, 'operations'],
  ];
  return (
    <div className="signin-facts">
      <dl>
        {rows.map(([n, label]) => (
          <div key={label}>
            <dt>{n.toLocaleString('en-US')}</dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
      <p>
        Every system can be reached through MCP and OpenAPI.{' '}
        <a href="https://sicaya.ai/docs/" target="_blank" rel="noreferrer">
          Read the docs
        </a>
        <span aria-hidden="true"> · </span>
        <a href="https://github.com/katonic-dev/sicaya" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </p>
    </div>
  );
}

/** True when this copy lets anyone with a GitHub account sign in, invited or not. */
const githubIsOpen = (ways: SignInWays): boolean => ways.ways.some((w) => w.id === 'github' && w.open === true);
/** "Microsoft", "Microsoft and Google". */
const andList = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''));

/** Who this copy is for, in one or two sentences above the buttons. */
function introText(ways: SignInWays): string {
  if (!githubIsOpen(ways)) return 'This preview is by invitation. Sign in with the account your invitation was sent to.';
  const invitedOnly = ways.ways.filter((w) => !w.open).map((w) => w.label);
  const open = 'Anyone with a GitHub account can sign in to this preview.';
  if (invitedOnly.length === 0) return open;
  return `${open} ${andList(invitedOnly)} ${invitedOnly.length > 1 ? 'are' : 'is'} for invited people: use the account your invitation was sent to.`;
}

/** A hosted copy: invited people sign in with Microsoft, Google or GitHub. Each button is a plain link; the browser leaves the app and comes back signed in. */
function InvitedSignIn({ ways, next }: { ways: SignInWays; next: string }) {
  const query = next === '/companies' ? '' : `?next=${encodeURIComponent(next)}`;
  const has = (id: string) => ways.ways.some((w) => w.id === id);
  // What a person has to know before choosing, one short sentence for each service that asks for something.
  const hints = [
    has('microsoft') && 'With Microsoft, use your work or school account.',
    // Open to anyone: an invited person who comes with a GitHub account that does not hold the invited address is
    // signed in all the same, as that account, and would find none of their work. The page says so beforehand.
    has('github') &&
      (githubIsOpen(ways)
        ? 'With GitHub, your account needs a verified email address. If you were invited, that has to be the address of your invitation, or you start with new data.'
        : 'With GitHub, the address of your invitation has to be a verified email address of your account.'),
  ].filter((hint): hint is string => typeof hint === 'string');
  return (
    <Card>
      {ways.note && (
        <p className="signin-note" role="alert">
          {noteText(ways.note, ways)}
        </p>
      )}
      <p className="card-intro">{introText(ways)}</p>
      <div className="signin-ways">
        {ways.ways.map((way) => (
          <a key={way.id} className={`btn signin-way signin-way-${way.id}`} href={`/api/session/start/${way.id}${query}`}>
            {way.id === 'microsoft' && <MicrosoftMark />}
            {way.id === 'google' && <GoogleMark />}
            <span>Sign in with {way.label}</span>
          </a>
        ))}
      </div>
      {hints.length > 0 && <p className="note">{hints.join(' ')}</p>}
      {/* A copy with owners keeps a record of what each person does (server/record.ts, server/activity.ts). Said before
          a person signs in: what it comes to in two sentences, and the whole list one click away. */}
      {ways.watched === true && (
        <div className="signin-kept">
          <p className="note">The owners of this copy can see when you sign in and what you do here. They do not see what your companies or runs hold.</p>
          <details>
            <summary>What they see</summary>
            <p className="note">
              The companies you start or make, the runs you start or stop and how their cases ended, which agent template a run used or that it used your own agent, what
              you reset, the limits you reach, how much data you keep, and the time of each.
              {ways.recordMonths ? ` The record of it is kept for up to ${ways.recordMonths} ${ways.recordMonths === 1 ? 'month' : 'months'}.` : ''}
            </p>
          </details>
        </div>
      )}
    </Card>
  );
}

/** Why the last sign-in of this browser did not end well, in the app's own words. */
function noteText(note: SignInNote, ways: SignInWays): string {
  const label = ways.ways.find((w) => w.id === note.via)?.label ?? 'the sign-in service';
  const other = ways.ways.find((w) => w.id !== note.via)?.label;
  switch (note.kind) {
    case 'not-invited':
      // A GitHub account has several addresses, so no single one is named.
      if (note.via === 'github') return 'No verified email address of that GitHub account is on the invitation list. Sign in with the account your invitation was sent to.';
      // Where GitHub is open to anyone, a person who is not invited has that way in.
      return `${note.address ?? 'This account'} is not on the invitation list. Sign in with the account your invitation was sent to${githubIsOpen(ways) ? ', or with GitHub' : ''}.`;
    case 'cancelled':
      if (note.via === 'github') return 'The sign-in with GitHub was not finished.';
      return `The sign-in with ${label} was not finished. If ${label} asked for an administrator's approval, your organisation has to allow Sicaya first.`;
    case 'expired':
      return 'That sign-in took too long, or was started in another window. Try again.';
    case 'service':
      return `Sicaya could not reach ${label} just now. Try again in a moment.`;
    case 'token':
      return `Sicaya could not confirm the answer from ${label}. Try again.`;
    case 'no-address':
      if (note.via === 'github') {
        return `GitHub gave Sicaya no verified email address for that account. Verify ${githubIsOpen(ways) ? 'an email address' : 'the address of your invitation'} at GitHub, let Sicaya read your email addresses when GitHub asks, and try again.`;
      }
      return note.via === 'microsoft'
        ? 'Microsoft did not confirm an email address for this account. Sign in with a work or school account that has a mailbox.'
        : `Google does not host the email address of this account, so it cannot confirm it. Sign in with a Google Workspace or Gmail account${other ? `, or with ${other}` : ''}.`;
    case 'personal':
      return 'That is a personal Microsoft account. Sign in with a work or school account.';
    case 'guest':
      return 'That account is a guest in another organisation. Sign in with the work or school account of your own organisation.';
    case 'blocked':
      return 'This account cannot sign in to this preview.';
    case 'full':
      return 'This preview is full for now: it holds as many people without an invitation as it has room for. Try again another day.';
  }
}

/**
 * Google's "G", from Google's own file and not drawn here: the middle 80 by 80 px of the light icon button at four
 * times its size in Google's archive of sign-in buttons (signin-assets.zip, fetched 26 Dec 2026; README, "Hosting").
 * Shown at 20 px, the size it has in Google's button, on the white the rules ask for.
 */
function GoogleMark() {
  return <img className="signin-way-mark" src="/google-g.png" alt="" width={20} height={20} />;
}

/** The Microsoft logo as Microsoft draws it: four squares in its own colours, never changed. */
function MicrosoftMark() {
  return (
    <svg className="signin-way-mark" aria-hidden="true" width="21" height="21" viewBox="0 0 21 21">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

/**
 * One person on their own computer. "Continue on this computer", for a browser on that computer; the password, where
 * who started the app chose one (there is one person, so no email is asked). From another computer with no password
 * chosen there is no way in, and the page says why.
 */
function FormSignIn({ form, demo }: { form: boolean; demo: boolean }) {
  const { signIn, signInDemo } = useAuth();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const go = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      navigate(nextPath(search), { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
      if (e instanceof ApiError && e.status === 401) passwordRef.current?.focus();
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Enter the password.');
      passwordRef.current?.focus();
      return;
    }
    void go(() => signIn('', password));
  };
  const onThisComputer = (primary: boolean) => (
    <div>
      <Button variant={primary ? 'primary' : undefined} onClick={() => void go(signInDemo)} disabled={busy}>
        Continue on this computer
      </Button>
    </div>
  );

  if (!form) {
    return (
      <Card>
        {demo ? (
          <>
            <p className="card-intro">This copy runs on your own computer, so it asks for no password.</p>
            {error && (
              <p className="error-text" role="alert" id="signin-error">
                {error}
              </p>
            )}
            {onThisComputer(true)}
          </>
        ) : (
          <p className="card-intro" role="alert">
            This copy of Sicaya is for one person, on the computer it runs on. Open it there. To sign in from another
            computer, the person who started it has to choose a password first: the README of the app says how.
          </p>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <form className="signin-form" onSubmit={submit} noValidate>
        <Field label="Password" htmlFor="password">
          <Input
            ref={passwordRef}
            id="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'signin-error signin-hint' : 'signin-hint'}
          />
        </Field>
        <p className="note signin-hint" id="signin-hint">
          The password chosen when this copy was started.
        </p>
        {error && (
          <p className="error-text" role="alert" id="signin-error">
            {error}
          </p>
        )}
        <div>
          <Button type="submit" variant="primary" disabled={busy}>
            Sign in
          </Button>
        </div>
      </form>
      {demo && (
        <>
          <div className="or-line">or</div>
          <p className="note signin-local">You are on the computer this copy runs on, so no password is needed.</p>
          {onThisComputer(false)}
        </>
      )}
    </Card>
  );
}
