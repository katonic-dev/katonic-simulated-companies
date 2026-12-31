// The company frame shared by screens 1, 2, 3 and 11 (and 13, 14): the line above the name, the name,
// the Simulated and status chips, the company date, and the tabs Overview, Connect, Cases, Runs, Look inside.
// It is a layout route: it loads the company once and the tab pages read it with useCompany().
//
// Header by tab, as designed:
//   Overview     large: label, h1 + Simulated, intro, overviewNote, status row; buttons on the right
//   Connect, Cases, Runs, Look inside   compact (Look inside was large as screen 11 draws it; compact since 25 Dec
//   2026, so the tabs do not jump 60 px between tabs, with its own title on the page): label, the name as a 20 px link + Simulated + "Running" when running
// Status: "Running" (green chip with its dot, then the company date when the company has one) or
// "Not started" (grey chip). The status row is always drawn on Overview, so <CompanyStatusActions> works
// in both states (e.g. "Start" for a company that is not started: the recommended answer of _cross.json
// for screen 13, "Show the status row when the data has one", adopted by rule 1). The compact header
// shows no "Not started" chip: screen 14 draws a company that is not started with no status in its head.
// Real mode (company.real): the frame asks for the company again every 2 seconds, and the status can also be
// "Starting" or "Failed" with its reason, in every header.
// The browser tab title is "<tab> · <company name> · Sicaya"; pages in the frame do not call usePageTitle.

import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useParams } from 'react-router-dom';
import type { Company } from '../../shared/types';
import { api } from '../api/client';
import { useLoad } from '../api/useLoad';
import { REAL_POLL_MS } from '../components/real';
import { Chip, H1, Intro, Loaded, Monogram, PageLabel, Tabs, usePageTitle } from '../components/ui';
import NotFoundPage from '../pages/NotFoundPage';

interface CompanyCtx {
  company: Company;
  /** Load the company again (e.g. after a change through the API). */
  reload: () => Promise<void>;
  /** Replace the company in place with what a POST returned. */
  setCompany: (c: Company) => void;
  actionsEl: HTMLElement | null;
  statusEl: HTMLElement | null;
}

const Ctx = createContext<CompanyCtx | null>(null);

/** The company of the current /companies/:id page. Only inside the frame. */
export function useCompany(): CompanyCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCompany outside CompanyFrame');
  return c;
}

/** Buttons at the right of the large header (Overview: "Run a template", "Connect your agent"). */
export function CompanyHeaderActions({ children }: { children: ReactNode }) {
  const { actionsEl } = useCompany();
  return actionsEl ? createPortal(children, actionsEl) : null;
}

/** Small buttons at the end of the status row (Overview: "Change date", "Reset to starting data"; "Start" when not started). */
export function CompanyStatusActions({ children }: { children: ReactNode }) {
  const { statusEl } = useCompany();
  return statusEl ? createPortal(children, statusEl) : null;
}

type Variant = 'overview' | 'compact';

function variantOf(pathname: string, id: string): Variant {
  const rest = pathname.replace(/\/+$/, '').slice(`/companies/${id}`.length);
  if (rest === '') return 'overview';
  return 'compact';
}

/** "Company · <area>"; without an area, its industry (the Industry filter value); else "Company". */
export function companyLabel(c: Company): string {
  const area = c.area ?? c.industry;
  return area ? `Company · ${area}` : 'Company';
}

const TAB_NAMES: Record<Variant | string, string> = { overview: 'Overview', inside: 'Look inside', connect: 'Connect', cases: 'Cases', runs: 'Runs' };

function tabName(pathname: string, id: string): string {
  const rest = pathname.replace(/\/+$/, '').slice(`/companies/${id}`.length).split('/')[1] ?? '';
  return rest === '' ? 'Overview' : (TAB_NAMES[rest] ?? rest);
}

/** The company status: Running (and the company date when there is one) or Not started. */
export function CompanyStatus({ company, statusRef, runningOnly }: { company: Company; statusRef?: (el: HTMLElement | null) => void; runningOnly?: boolean }) {
  const state = company.real?.state;
  const between = state === 'starting' || state === 'failed';
  // On the Overview the reason stands after "Start again" (components/company/CompanyActions.tsx).
  const reason = !statusRef && state === 'failed' && company.real?.reason;
  if (runningOnly && company.status !== 'running' && !between) return null;
  return (
    <>
      {company.status === 'running' ? (
        // Real mode: a running company that missed its last check or call. Red with a dot, not green, until it answers again.
        company.real?.answering === false ? (
          <span className="chip chip-dot chip-failed chip-lg">
            <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
              <circle cx="5" cy="5" r="4" fill="#C41E3A" />
            </svg>
            Not answering
          </span>
        ) : (
          <Chip kind="running" large />
        )
      ) : (
        <Chip kind={state === 'starting' ? 'progress' : state === 'failed' ? 'failed' : 'grey'} large>
          {state === 'starting' ? 'Starting' : state === 'failed' ? 'Failed' : 'Not started'}
        </Chip>
      )}
      {company.status === 'running' && company.companyDate && <span style={{ fontSize: 14, fontWeight: 500 }}>Company date {company.companyDate}</span>}
      {reason && (
        <p className="error-text" role="alert">
          {reason}
        </p>
      )}
      {statusRef && <span ref={statusRef} style={{ display: 'contents' }} />}
    </>
  );
}

function FrameTitle({ company, pathname }: { company: Company; pathname: string }) {
  usePageTitle(`${tabName(pathname, company.id)} · ${company.name}`);
  return null;
}

/**
 * A real company is loaded again and again. Every part that has not changed stays the same object, so a page that
 * starts afresh when the cases change (the ticks of the Cases tab) does not do so at every load.
 */
function keepParts(was: Company | undefined, now: Company): Company {
  if (!now?.real || was?.id !== now.id) return now;
  const next: Company = { ...now };
  for (const k of Object.keys(next)) if (JSON.stringify(next[k]) === JSON.stringify(was[k])) next[k] = was[k];
  return next;
}

export function CompanyFrame() {
  const { id = '' } = useParams();
  const { pathname } = useLocation();
  const last = useRef<Company>();
  const keep = (company: Company) => (last.current = keepParts(last.current, company));
  const load = useLoad(async () => ({ company: keep((await api.get<{ company: Company }>(`/companies/${encodeURIComponent(id)}`)).company) }), [id], {
    poll: (d) => (d.company?.real ? REAL_POLL_MS : false),
  });
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
  const [statusEl, setStatusEl] = useState<HTMLElement | null>(null);

  return (
    <Loaded state={load} notFound={<NotFoundPage />}>
      {({ company }) => {
        const variant = variantOf(pathname, company.id);
        const base = `/companies/${company.id}`;
        const ctx: CompanyCtx = {
          company,
          reload: load.reload,
          setCompany: (c) => load.setData({ company: keep(c) }),
          actionsEl: variant === 'overview' ? actionsEl : null,
          statusEl: variant === 'overview' ? statusEl : null,
        };
        return (
          <Ctx.Provider value={ctx}>
            <FrameTitle company={company} pathname={pathname} />
            {variant === 'overview' && (
              <section className="page-head-split">
                <div className="page-head-main">
                  <div className="company-id">
                    <Monogram name={company.name} large />
                    <div className="company-id-text">
                      <PageLabel>{companyLabel(company)}</PageLabel>
                      <div className="title-row">
                        <H1>{company.name}</H1>
                        {company.simulated && <Chip kind="simulated" large />}
                      </div>
                    </div>
                  </div>
                  {company.intro && <Intro>{company.intro}</Intro>}
                  {company.overviewNote && <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>{company.overviewNote}</p>}
                  <div className="status-row">
                    <CompanyStatus company={company} statusRef={setStatusEl} />
                  </div>
                </div>
                <div className="page-head-actions" ref={setActionsEl} />
              </section>
            )}
            {variant === 'compact' && (
              <div className="company-compact">
                <Monogram name={company.name} />
                <div className="company-compact-text">
                  <PageLabel>{companyLabel(company)}</PageLabel>
                  <div className="company-compact-row">
                    <Link to={base} className="company-compact-name">
                      {company.name}
                    </Link>
                    {company.simulated && <Chip kind="simulated" large />}
                    <CompanyStatus company={company} runningOnly />
                  </div>
                </div>
              </div>
            )}
            <Tabs
              label="Company"
              items={[
                { label: 'Overview', to: base, end: true },
                { label: 'Connect', to: `${base}/connect` },
                { label: 'Cases', to: `${base}/cases` },
                { label: 'Runs', to: `${base}/runs` },
                { label: 'Look inside', to: `${base}/inside` },
              ]}
            />
            <Outlet />
          </Ctx.Provider>
        );
      }}
    </Loaded>
  );
}
