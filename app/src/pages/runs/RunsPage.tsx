// Builder B1. Route /runs (new, ruling 12): every run, newest first, one table in the screens' look; each row
// opens the run. Data: GET /api/runs.
import type { RunSummary } from '../../../shared/types';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { ActionLink, Card, EmptyState, Loaded, PageHead, usePageTitle } from '../../components/ui';
import { RunsTable } from '../../components/runs/RunParts';

export default function RunsPage() {
  usePageTitle('Runs');
  const load = useLoad(() => api.get<{ runs: RunSummary[] }>('/runs'), [], {
    poll: (d) => (d.runs.some((r) => r.status === 'running') ? 1000 : false),
    live: true,
  });
  return (
    <>
      <PageHead label="Runs" title="Runs" />
      <Loaded state={load}>
        {({ runs }) =>
          runs.length ? (
            <Card className="runs-list">
              <RunsTable runs={runs} />
            </Card>
          ) : (
            <EmptyState action={<ActionLink to="/companies">Companies</ActionLink>}>No runs yet.</EmptyState>
          )
        }
      </Loaded>
    </>
  );
}
