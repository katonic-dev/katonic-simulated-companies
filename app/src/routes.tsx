// Every route of the app and the page file that serves it. Builders replace page files, not this list.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** A page component made by page(): renders the page's chunk; `retry()` forgets a failed load. */
export type LazyPage = ComponentType & {
  /** Called by the page boundary once it has shown a failure and is reset or left: the next render loads again. */
  retry(): void;
};

/**
 * A lazy page. A chunk that fails to load is tried once more after a short wait; if it still fails, the
 * failure is kept, so the page boundary shows "This page could not be shown." with a reload (and the
 * chunk is not asked for again in a loop). Only when that boundary is reset (a new address) or left does
 * `retry()` swap in a fresh lazy, so the next visit tries again (React.lazy alone would keep the failure
 * until a full reload).
 */
const page = (load: () => Promise<{ default: ComponentType }>): LazyPage => {
  let failed = false;
  const fresh = () =>
    lazy(() =>
      load().catch(
        () =>
          new Promise<{ default: ComponentType }>((resolve, reject) =>
            setTimeout(() => {
              load().then(resolve, (err) => {
                failed = true; // keep this failed lazy until the boundary has shown it (see retry)
                reject(err);
              });
            }, 500),
          ),
      ),
    );
  let Lazy: LazyExoticComponent<ComponentType> = fresh();
  // A stable component that renders whichever lazy wrapper is current.
  const Page = () => <Lazy />;
  return Object.assign(Page, {
    retry() {
      if (!failed) return;
      failed = false;
      Lazy = fresh();
    },
  });
};

export interface PageRoute {
  path: string;
  Page: LazyPage;
}

/** Signed-in pages in the app shell, outside the company frame. */
export const shellRoutes: PageRoute[] = [
  { path: '/companies', Page: page(() => import('./pages/companies/CompaniesPage')) },
  { path: '/companies/new', Page: page(() => import('./pages/companies/NewCompanyPage')) },
  { path: '/templates', Page: page(() => import('./pages/templates/TemplatesPage')) },
  { path: '/templates/:id', Page: page(() => import('./pages/templates/TemplatePage')) },
  { path: '/runs', Page: page(() => import('./pages/runs/RunsPage')) },
  { path: '/runs/:id', Page: page(() => import('./pages/runs/RunPage')) },
  { path: '/runs/:id/cases/:caseId', Page: page(() => import('./pages/runs/ProofPage')) },
  { path: '/compare', Page: page(() => import('./pages/runs/ComparePage')) },
  { path: '/named-systems', Page: page(() => import('./pages/named-systems/NamedSystemsPage')) },
  // A hosted copy, for its owners: who may sign in. To everybody else the page says there is nothing here.
  { path: '/people', Page: page(() => import('./pages/people/PeoplePage')) },
  // A hosted copy, for its owners: how much each person uses it.
  { path: '/activity', Page: page(() => import('./pages/people/ActivityPage')) },
];

/** The tabs of /companies/:id, inside the company frame. path is relative; '' is the index (Overview). */
export const companyRoutes: PageRoute[] = [
  { path: '', Page: page(() => import('./pages/company/OverviewPage')) },
  { path: 'connect', Page: page(() => import('./pages/company/ConnectPage')) },
  { path: 'cases', Page: page(() => import('./pages/company/CasesPage')) },
  { path: 'runs', Page: page(() => import('./pages/company/CompanyRunsPage')) },
  { path: 'inside', Page: page(() => import('./pages/company/InsidePage')) },
];
