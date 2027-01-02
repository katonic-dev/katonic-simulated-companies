// Builder C2. Route /templates/:id (screen 9). The template and its detail from GET /api/templates/:id; the result of
// its latest finished run on its company from GET /api/companies/:id/case-results?set=<id>; "Run its cases" starts a
// template run of all its cases (POST /api/runs; its company is started first when it is not) and opens /runs/:id.
import { RecordedNote } from '../../components/RecordedNote';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import {
  ActionError,
  Breadcrumb,
  Button,
  Card,
  Columns,
  Facts,
  Loaded,
  MainColumn,
  PageHead,
  SideColumn,
  Table,
  Tag,
  usePageTitle,
  Verdict,
} from '../../components/ui';
import { askMode, NOT_IN_REAL, useRealCompanies } from '../../components/real';
import { NotInDemoButton, WhereItRuns } from '../../components/catalog/CatalogParts';
import NotFoundPage from '../NotFoundPage';
import type { CaseResults, Company, TemplateAnswer, TemplateLines } from '../../../shared/types';

const NO_DATA = 'This demo build holds no data for it yet.';
const NO_CASES = 'This demo build holds no cases for it yet.';

export default function TemplatePage() {
  const { id = '' } = useParams();
  const load = useLoad(() => api.get<TemplateAnswer>(`/templates/${encodeURIComponent(id)}`), [id]);
  usePageTitle(load.data?.template.name);
  return (
    <Loaded state={load} notFound={<NotFoundPage />}>
      {(data) => <TemplateView key={data.template.id} data={data} />}
    </Loaded>
  );
}

function TemplateView({ data }: { data: TemplateAnswer }) {
  const { template: t, detail: d } = data;
  // Its company holds none of its cases in this demo build: Run its cases says so before it is clicked, and is off.
  const noCases = data.casesHeld === 0;
  // Its company runs for real, and real mode has no template run.
  const realOff = useRealCompanies().includes(t.companyId);
  const off = noCases ? NO_CASES : realOff ? NOT_IN_REAL : undefined;
  const navigate = useNavigate();
  const results = useLoad(() => api.get<CaseResults>(`/companies/${encodeURIComponent(t.companyId)}/case-results?set=${encodeURIComponent(t.id)}`), [t.id, t.companyId]);

  const start = useAction(async () => {
    // A press made before the page knows whether real mode is on waits for the answer.
    if ((await askMode()).includes(t.companyId)) throw new ApiError(409, NOT_IN_REAL);
    const { company } = await api.get<{ company: Company }>(`/companies/${encodeURIComponent(t.companyId)}`);
    const caseIds = (company.cases ?? []).filter((c) => c.set === t.id).map((c) => c.id);
    if (caseIds.length === 0) throw new ApiError(0, NO_CASES);
    // A run needs its company started: a company that is not started yet is started first (as Start on Companies
    // does), so the run never asks for a step the page gives no way to take.
    if (company.status !== 'running') await api.post<{ company: Company }>(`/companies/${encodeURIComponent(t.companyId)}/start`);
    return api.post<{ id: string }>('/runs', { companyId: t.companyId, caseIds, agent: { kind: 'template', templateId: t.id } });
  });
  const runIt = async () => {
    const r = await start.run();
    if (r) navigate(`/runs/${r.id}`);
  };

  const result = results.data?.template ?? null;
  const proofCase = d?.proofCase;
  // The proof case's own run: its verdict may come from an earlier template run than the latest (result.runId).
  const proofRun = result && proofCase ? (result.cases[proofCase]?.runId ?? null) : null;

  const runButton = (
    <Button
      variant="primary"
      onClick={runIt}
      disabled={start.busy || !!off}
      aria-describedby={off ? 'run-note' : start.error ? 'run-error' : undefined}
    >
      Run its cases
    </Button>
  );

  return (
    <>
      <Breadcrumb items={[{ label: 'Agent templates', to: '/templates' }, { label: t.pack, to: `/templates?pack=${t.packId}` }, { label: t.name }]} />
      <PageHead
        label={`Agent template · ${t.pack}`}
        title={t.name}
        actions={
          <>
            <NotInDemoButton>Copy and change</NotInDemoButton>
            <NotInDemoButton>Get the files</NotInDemoButton>
            {off === NOT_IN_REAL ? (
              <span className="status-off">
                {runButton}
                <span className="note" id="run-note">
                  {off}
                </span>
              </span>
            ) : (
              runButton
            )}
            {off === NO_CASES && (
              <div className="catalog-actions-note">
                <p className="note" id="run-note">
                  {off}
                </p>
              </div>
            )}
            {!off && start.error && (
              <div className="catalog-actions-note">
                <ActionError error={start.error} id="run-error" />
              </div>
            )}
          </>
        }
      >
        <div className="catalog-chips">
          {d && <Tag>{d.kindLabel}</Tag>}
          <Tag>{t.area}</Tag>
        </div>
        <p className="catalog-desc">{d ? d.description : t.whatItDoes}</p>
      </PageHead>
      <RecordedNote template={t} />

      {d && (
        <Facts
          label="Template details"
          items={[
            { label: 'Started by', value: d.startedBy, basis: '170px' },
            { label: 'Meets people through', value: d.meetsPeopleThrough, basis: '170px' },
            { label: 'Built against', value: d.builtAgainst, basis: '260px' },
            { label: 'Tools', value: String(d.tools.length), basis: '90px' },
            { label: 'Cases', value: String(t.cases), basis: '90px' },
          ]}
        />
      )}

      <Columns>
        <MainColumn>
          <Card title="What it needs connected">
            {d && d.needs.length ? (
              <Table
                minWidth={560}
                head={[
                  { label: 'Need', width: '70%' },
                  { label: 'Kind', width: '15%' },
                  { label: 'Required', width: '15%' },
                ]}
              >
                {d.needs.map((n, i) => (
                  <tr key={i}>
                    <td>{n.need}</td>
                    <td>
                      <span className="mono">{n.kind}</span>
                    </td>
                    <td>{n.required}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="card-intro">{NO_DATA}</p>
            )}
          </Card>

          <Card title="Tools it may call">
            {d && d.tools.length ? (
              <>
                <Table
                  minWidth={560}
                  head={[
                    { label: 'Tool', width: '55%' },
                    { label: 'System', width: '25%' },
                    { label: 'Effect', width: '20%' },
                  ]}
                >
                  {d.tools.map((tool) => (
                    <tr key={tool.tool}>
                      <td>
                        <span className="mono">{tool.tool}</span>
                      </td>
                      <td>{tool.system}</td>
                      <td>
                        <Tag gold={tool.effect !== 'Read'}>{tool.effect}</Tag>
                      </td>
                    </tr>
                  ))}
                </Table>
                {d.toolsNote && <p className="card-intro">{d.toolsNote}</p>}
              </>
            ) : (
              <p className="card-intro">{NO_DATA}</p>
            )}
          </Card>

          <Instructions lines={d?.instructions ?? null} />

          <Card title="What it does not do">
            {d?.doesNotDo ? (
              <>
                <SourceLine file={d.doesNotDo.file} rest={d.doesNotDo.shown < d.doesNotDo.total ? `The first ${d.doesNotDo.shown} of ${d.doesNotDo.total} lines.` : undefined} />
                <ul className="catalog-list-14">
                  {d.doesNotDo.lines.slice(0, d.doesNotDo.shown).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="card-intro">{NO_DATA}</p>
            )}
          </Card>

          <Card title="Cases">
            <p className="catalog-p">{`${t.cases} cases with right answers, planted in the company.`}</p>
            {noCases && <p className="note">{NO_CASES}</p>}
            {result && <ResultLine result={result} />}
            <div className="catalog-links">
              {!noCases && (
                <Link to={`/companies/${t.companyId}/cases?template=${t.id}`} state={{ agent: 'template' }}>
                  See the cases
                </Link>
              )}
              {proofRun && proofCase && <Link to={`/runs/${proofRun}/cases/${proofCase}`}>See a proof</Link>}
            </div>
          </Card>
        </MainColumn>

        <SideColumn>
          <Card title="What a template is" side>
            <p className="catalog-p-15">A folder of plain files.</p>
            <dl className="catalog-files">
              <div>
                <dt>agent.yaml</dt>
                <dd>Says what the agent is, what starts it and what it needs connected.</dd>
              </div>
              <div>
                <dt>instructions.md</dt>
                <dd>Holds its instructions, word for word.</dd>
              </div>
              <div>
                <dt>tests.yaml</dt>
                <dd>Holds its tests.</dd>
              </div>
            </dl>
          </Card>
          <WhereItRuns side />
        </SideColumn>
      </Columns>
    </>
  );
}

/** "From <file>, word for word. <rest>" */
function SourceLine({ file, rest }: { file: string; rest?: string }) {
  return (
    <p className="card-intro">
      From <span className="mono">{file}</span>, word for word.{rest ? ` ${rest}` : ''}
    </p>
  );
}

function Instructions({ lines }: { lines: TemplateLines | null }) {
  const [all, setAll] = useState(false);
  if (!lines)
    return (
      <Card title="Instructions">
        <p className="card-intro">{NO_DATA}</p>
      </Card>
    );
  const folds = lines.shown < lines.total;
  const open = all || !folds;
  return (
    <Card title="Instructions">
      <SourceLine file={lines.file} rest={!folds ? undefined : all ? `All ${lines.total} of its lines.` : `The first ${lines.shown} of its ${lines.total} lines.`} />
      <div className="catalog-code" id="instructions-text">
        {(open ? lines.lines : lines.lines.slice(0, lines.shown)).join('\n')}
      </div>
      {folds && (
        <Button style={{ alignSelf: 'flex-start' }} aria-controls="instructions-text" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : 'Show all'}
        </Button>
      )}
    </Card>
  );
}

function ResultLine({ result }: { result: NonNullable<CaseResults['template']> }) {
  const pass = result.passed === result.total;
  const perCase = result.runsPerCase === 1 ? 'one run per case' : `${result.runsPerCase} runs per case`;
  const ranOn = result.ranOn ? `, with ${result.ranOn.charAt(0).toLowerCase()}${result.ranOn.slice(1)}` : '';
  const model = result.model ? `, on ${result.model}` : '';
  // Cases of the run that ended with no result are said, as the run page counts them ("8 no result").
  const noResult = result.noResult ? `${result.noResult} with no result, ` : '';
  return (
    <div className="catalog-result">
      <Verdict pass={pass} />
      <span className="catalog-result-text">{`${result.passed} of ${result.total} passed, ${noResult}${perCase}${model}${ranOn}.`}</span>
    </div>
  );
}

