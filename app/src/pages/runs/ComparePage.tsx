// Builder B2. Route /compare?a=<run>&b=<run>&case=<case> (screen 6, ruling 4): two runs of one case side by side.
// Everything shown comes from GET /api/compare (the Comparison is built from the two runs' data); the page only
// lays it out. Without b, or with no other run of the case: Run A and "No other run of this case yet."
// Real mode: a run that came with the build says so, and a side with no result carries
// the "No result" chip, on a company that runs for real, as on the run's own pages.
// Addition (journey gap D, adopted): "Open proof" under Run B as under Run A.
import { Link, useSearchParams } from 'react-router-dom';
import type { CompareSide, Comparison, Run } from '../../../shared/types';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { ActionLink, Breadcrumb, Card, Chip, EmptyState, Mark, PageHead, PairLabel, PairRow, Panel, Table, Verdict, usePageTitle } from '../../components/ui';
import { SHIPPED, useRealCompanies } from '../../components/real';
import { Paragraphs } from '../../components/runs/ProofParts';
import { RunsLoaded } from '../../components/runs/RunParts';
import NotFoundPage from '../NotFoundPage';

function SideCard({ side, run }: { side: CompareSide; run?: Run }) {
  // Given only for a run of a company that runs for real.
  const shipped = run?.seeded;
  return (
    <section className="card runs-side" aria-label={side.name}>
      <div className="step-label">{side.name}</div>
      <h2 className={side.agentMono ? 'runs-side-mono' : 'h2'}>{side.agentLabel}</h2>
      {side.description && <p className="runs-side-desc">{side.description}</p>}
      {(side.model || side.connection || side.took || shipped) && (
        <div className="runs-side-meta">
          {side.model && <span>{side.model}</span>}
          {side.connection && <span>{side.connection}</span>}
          {side.took && <span>{side.took}</span>}
          {shipped && <span>{SHIPPED.value}</span>}
        </div>
      )}
      <div className="runs-side-verdict">
        {side.verdict !== 'none' && <Verdict pass={side.verdict === 'pass'} />}
        {run && side.verdict === 'none' && (
          <Chip kind="grey" large>
            No result
          </Chip>
        )}
        {side.score && <span className="runs-score">{side.score}</span>}
        <Link to={side.proofTo} className="runs-open-proof">
          Open proof
        </Link>
      </div>
      {side.none && side.noneText && <p className="runs-text">{side.noneText}</p>}
    </section>
  );
}

function CompareBody({ c, realRuns }: { c: Comparison; realRuns: Run[] }) {
  const b = c.b;
  return (
    <>
      <Breadcrumb items={c.crumbs} />
      <PageHead label={c.label} title={c.title}>
        {c.context && <p className="runs-context">{c.context}</p>}
      </PageHead>
      <div className="runs-sides">
        <SideCard side={c.a} run={realRuns.find((r) => r.id === c.a.runId)} />
        {b && <SideCard side={b} run={realRuns.find((r) => r.id === b.runId)} />}
      </div>
      {!b && <EmptyState>{c.empty}</EmptyState>}
      {c.differs && <p className="runs-differs">{c.differs}</p>}
      {b && c.did && (
        <Card title="What each did">
          <p className="runs-context">{c.did.note}</p>
          <Table
            minWidth={620}
            head={[
              { label: 'Operation', width: '40%' },
              { label: 'Run A', width: '30%' },
              { label: 'Run B', width: '30%' },
            ]}
          >
            {c.did.rows.map((r) => (
              <tr key={r.operation}>
                <th scope="row" className="row-mono">
                  {r.operation}
                </th>
                <td className={r.differs ? 'runs-differs-cell' : undefined}>{r.a ?? ''}</td>
                <td className={r.differs ? 'runs-differs-cell' : undefined}>{r.b ?? ''}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {b && c.changed && (
        <Card title="What changed in the company">
          <PairRow>
            {(['a', 'b'] as const).map((k) => {
              const x = c.changed![k];
              return (
                <Panel key={k} kind="pair" gold={!!x?.changed} style={{ flexBasis: 300 }}>
                  <PairLabel>{k === 'a' ? 'Run A' : 'Run B'}</PairLabel>
                  <span>{x?.text ?? ''}</span>
                </Panel>
              );
            })}
          </PairRow>
        </Card>
      )}
      {b && c.checks && (
        <Card title="Checks">
          {c.checks.map((g, i) => (
            <div key={g.label} style={{ display: 'contents' }}>
              <div className="step-label" style={i ? { paddingTop: 6 } : undefined}>
                {g.label}
              </div>
              <Table
                minWidth={620}
                head={[
                  { label: 'Check', width: '64%' },
                  { label: 'Run A', width: '18%' },
                  { label: 'Run B', width: '18%' },
                ]}
              >
                {g.rows.map((r) => (
                  <tr key={r.text}>
                    <th scope="row" className="runs-check-row">
                      {r.text}
                    </th>
                    <td>{r.a === null ? '' : <Mark pass={r.a} />}</td>
                    <td>{r.b === null ? '' : <Mark pass={r.b} />}</td>
                  </tr>
                ))}
              </Table>
            </div>
          ))}
        </Card>
      )}
      {b && c.said && (
        <Card title="What each said">
          <div className="runs-said-pair">
            {[c.said.a, c.said.b].map((s, i) =>
              s ? (
                <div key={s.label} className="runs-said-side">
                  <div className="step-label">{s.label}</div>
                  <Panel>
                    <Paragraphs items={s.paragraphs} />
                  </Panel>
                </div>
              ) : (
                <div key={i} className="runs-said-side" />
              ),
            )}
          </div>
        </Card>
      )}
    </>
  );
}

export default function ComparePage() {
  const [params] = useSearchParams();
  const a = params.get('a') ?? '';
  const b = params.get('b') ?? '';
  const caseId = params.get('case') ?? '';
  // No run or no case chosen: the plain state, as the API words it (400), without asking the API.
  if (!a || !caseId) return <CompareUnchosen title={!a ? 'Choose a run to compare.' : 'Choose a case to compare.'} />;
  return <CompareLoaded a={a} b={b} caseId={caseId} />;
}

function CompareUnchosen({ title }: { title: string }) {
  usePageTitle(title);
  return (
    <>
      <PageHead label="Compare" title={title} />
      <div>
        <ActionLink to="/runs">Runs</ActionLink>
      </div>
    </>
  );
}

function CompareLoaded({ a, b, caseId }: { a: string; b: string; caseId: string }) {
  const query = new URLSearchParams({ a, ...(b ? { b } : {}), case: caseId }).toString();
  const load = useLoad(() => api.get<{ comparison: Comparison }>(`/compare?${query}`), [query]);
  usePageTitle(load.data?.comparison.title ?? 'Compare');
  // The comparison does not tell the company of a run, or whether the run came with the build. The runs do, and are asked in real mode only.
  const real = useRealCompanies();
  const realRuns = useLoad(async () => {
    if (real.length === 0) return [];
    const runs = await Promise.all([a, b].filter(Boolean).map((id) => api.get<{ run: Run }>(`/runs/${encodeURIComponent(id)}`)));
    return runs.map(({ run }) => run).filter((run) => real.includes(run.companyId));
  }, [a, b, real]).data;
  return (
    <RunsLoaded state={load} label="Compare" notFound={<NotFoundPage />}>
      {({ comparison }) => <CompareBody c={comparison} realRuns={realRuns ?? []} />}
    </RunsLoaded>
  );
}
