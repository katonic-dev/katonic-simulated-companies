// Builder B1. Route /companies/:id/runs (new, the Runs tab, ruling 12), inside the company frame: the company's
// runs, newest first; each row opens the run. A company with no run: an empty state with a link to its cases.
// Data: GET /api/runs?companyId=<id>.
import type { RunSummary } from '../../../shared/types';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { ActionLink, Card, EmptyState, Loaded } from '../../components/ui';
import { RunsTable } from '../../components/runs/RunParts';
import { useCompany } from '../../company/CompanyFrame';

export default function CompanyRunsPage() {
  const { company } = useCompany();
  const load = useLoad(() => api.get<{ runs: RunSummary[] }>(`/runs?companyId=${encodeURIComponent(company.id)}`), [company.id], {
    poll: (d) => (d.runs.some((r) => r.status === 'running') ? 1000 : false),
    live: true,
  });
  // The tab's h1, as on the Cases tab (the frame's compact header holds the company name as a link).
  return (
    <>
      <section className="tabs-head">
        <h1 className="h1">Runs</h1>
      </section>
      <Loaded state={load}>
        {({ runs }) =>
          runs.length ? (
            <Card className="runs-list">
              <RunsTable runs={runs} company={false} />
            </Card>
          ) : (
            <EmptyState action={<ActionLink to={`/companies/${company.id}/cases`}>Choose cases</ActionLink>}>No runs yet.</EmptyState>
          )
        }
      </Loaded>
    </>
  );
}
