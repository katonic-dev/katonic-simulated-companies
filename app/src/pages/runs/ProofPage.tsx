// Builder B2. Route /runs/:id/cases/:caseId (screens 4 and 5): the proof of one case of a run, passed or failed.
// Everything shown comes from GET /api/runs/:id/cases/:caseId ({ proof, compareWith }); the page only lays it out.
// Run again: POST /api/runs with proof.runAgain, then the new run. Compare: proof.compareTo (rule 4).
// Share proof: copies this page's address. Open the record: GET .../record in a panel. Download as a file: the
// proof and its record as JSON, built in the browser.
// A case with no true proof (ruling 6) keeps the layout and says proof.noneText where the proof parts would be.
// A real case with no result says its reason in the head of the page, under "No result", so it is read without scrolling.
// Look, second edition: the head of the page is the verdict panel (components/runs/VerdictPanel.tsx): the verdict
// large, the run details, and the picture of where the case went in the company (proof.path).
// Real mode: a case of a run that came with the build says so in the run details, and a template run cannot be run again.
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { CaseRecord, Proof, Run } from '../../../shared/types';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import {
  ActionError,
  Button,
  ButtonLink,
  Card,
  Chip,
  Columns,
  MainColumn,
  PairLabel,
  PairRow,
  Panel,
  SideColumn,
  Table,
  Verdict,
  usePageTitle,
} from '../../components/ui';
import { EXAMPLE_RUN, EXAMPLE_TEMPLATE_RUN, NOT_IN_REAL, SHIPPED, useHosted, useRealCompanies } from '../../components/real';
import { CallCounts, CallsTable, CheckList, MissingLine, Paragraphs } from '../../components/runs/ProofParts';
import { RunsLoaded } from '../../components/runs/RunParts';
import { CasePath, VerdictPanel } from '../../components/runs/VerdictPanel';
import NotFoundPage from '../NotFoundPage';

interface Answer {
  proof: Proof;
  compareWith: string | null;
}

/** Ids and dates in a field value are mono, as on screen 4 (CBK-7503-1, SCL-7804). */
const ID = /^[A-Z]{2,}-\d+(?:-\d+)*$/;

/** The breadcrumb; its last item links to the run too (journey gap D: "Run of 22 Dec 2026" opens the run). */
function ProofCrumbs({ crumbs }: { crumbs: Proof['crumbs'] }) {
  return (
    <nav aria-label="Breadcrumb" className="crumbs">
      {crumbs.map((c, i) => (
        <span key={i} style={{ display: 'contents' }}>
          {c.to ? <Link to={c.to}>{c.label}</Link> : <span>{c.label}</span>}
          {i < crumbs.length - 1 && <span aria-hidden="true">/</span>}
        </span>
      ))}
    </nav>
  );
}

/**
 * The reason a real case has no result (server/real/proof.ts), as the app's sentence and the message it quotes:
 * "The agent ended with an error. Its message was: X" and "The model was over its rate limit, ... The message was: X".
 */
function splitWhy(text: string): { sentence: string; message?: string; from?: string } {
  const agent = /^The agent ended with an error\. Its message was: ([\s\S]+)$/.exec(text);
  if (agent) return { sentence: 'The agent ended with an error, so nothing was marked.', message: agent[1], from: "The agent's message" };
  const model = /^([\s\S]*?) The message was: ([\s\S]+)$/.exec(text);
  if (model) return { sentence: model[1], message: model[2], from: "The model's message" };
  return { sentence: text };
}

function ShareProof({ onShare, quiet }: { onShare?: () => void; quiet?: boolean }) {
  const [copied, setCopied] = useState(false);
  const hosted = useHosted();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const share = async () => {
    // An error still shown under the buttons goes away: "Copied" hangs from the same line.
    onShare?.();
    const text = window.location.href;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 6000);
  };
  return (
    <span className="runs-share">
      <Button variant="primary" onClick={share}>
        Share proof
      </Button>
      <span role="status" className="runs-copied">
        {/* Not while an error hangs from the same line. */}
        {/* What was copied, and who can open it: the link is this page's address. */}
        {copied && !quiet ? (hosted ? 'Copied the link. The reader must be signed in here to open it.' : 'Copied the link. It opens only where this app runs.') : ''}
      </span>
    </span>
  );
}

function ProofSource({ proof }: { proof: Proof }) {
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState<CaseRecord | null | undefined>(undefined);
  const [error, setError] = useState<string>();
  const path = `/runs/${encodeURIComponent(proof.runId)}/cases/${encodeURIComponent(proof.caseId)}/record`;
  const fetchRecord = async () => {
    if (record !== undefined) return record;
    try {
      const r = (await api.get<{ record: CaseRecord | null }>(path)).record;
      setRecord(r);
      setError(undefined);
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      return undefined;
    }
  };
  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (open) return setOpen(false);
    setOpen(true);
    await fetchRecord();
  };
  const download = async (e: React.MouseEvent) => {
    e.preventDefault();
    const r = await fetchRecord();
    if (r === undefined) return;
    const blob = new Blob([JSON.stringify({ proof, record: r }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = proof.source.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Card side title="Where this proof comes from" style={{ gap: 12 }}>
      <p className="runs-text">{proof.source.text}</p>
      <div className="runs-source-links">
        <a href="#proof-record" onClick={toggle} aria-expanded={open} aria-controls="proof-record">
          {proof.source.openLabel}
        </a>
        <a href={`/api${path}`} download={proof.source.fileName} onClick={download}>
          {proof.source.downloadLabel}
        </a>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      {open && record !== undefined && (
        <div id="proof-record">
          {record ? <pre className="runs-record">{JSON.stringify(record, null, 2)}</pre> : <p className="runs-text">{proof.noneText}</p>}
        </div>
      )}
    </Card>
  );
}

export default function ProofPage() {
  const { id = '', caseId = '' } = useParams();
  const navigate = useNavigate();
  const load = useLoad(() => api.get<Answer>(`/runs/${encodeURIComponent(id)}/cases/${encodeURIComponent(caseId)}`), [id, caseId]);
  usePageTitle(load.data?.proof.title ?? 'Proof');
  const realCompanies = useRealCompanies();
  const real = !!load.data && realCompanies.includes(load.data.proof.companyId);
  const againOff = real && load.data?.proof.runAgain.agent.kind === 'template';
  // The proof does not tell whether its run came with the build. Its run does, and is asked in real mode only.
  const shipped = useLoad(async () => real && (await api.get<{ run: Run }>(`/runs/${encodeURIComponent(id)}`)).run.seeded, [id, real]).data;
  const again = useAction((body: Proof['runAgain']) => api.post<{ id: string }>('/runs', body));
  return (
    <RunsLoaded state={load} label="Proof" notFound={<NotFoundPage />}>
      {({ proof }) => {
        // A real case that ended with no result: Run again is the way on, so it is the main button, and the reason
        // is the app's sentence with the agent's or the model's own message set apart under it.
        const noResult = real && proof.verdict === 'none';
        const why = noResult && proof.none && proof.noneText ? splitWhy(proof.noneText) : undefined;
        return (
        <>
          <ProofCrumbs crumbs={proof.crumbs} />
          <VerdictPanel
            label={proof.label}
            title={proof.title}
            facts={shipped ? [...proof.facts, SHIPPED] : real ? proof.facts : [...proof.facts, proof.runAgain.agent.kind === 'own' ? EXAMPLE_RUN : EXAMPLE_TEMPLATE_RUN]}
            picture={proof.path ? <CasePath path={proof.path} /> : undefined}
            actions={
              <>
                <Button
                  variant={noResult ? 'primary' : 'secondary'}
                  disabled={again.busy || againOff}
                  aria-describedby={againOff ? 'again-off' : undefined}
                  onClick={async () => {
                    // againOf: this run, so a Run again of your own agent after a failed run plays the changed agent (engine.ts).
                    const r = await again.run({ ...proof.runAgain, againOf: id });
                    if (r) navigate(`/runs/${r.id}`);
                  }}
                >
                  Run again
                </Button>
                {/* A case with no result has nothing to compare or to share as a proof. */}
                {!noResult && <ButtonLink to={proof.compareTo}>Compare</ButtonLink>}
                {!noResult && <ShareProof onShare={again.reset} quiet={!!again.error} />}
                {againOff && (
                  <span className="runs-marked runs-again-off" id="again-off">
                    {NOT_IN_REAL}
                  </span>
                )}
                {again.error && (
                  <div className={`runs-action-error${real ? ' runs-again-off' : ''}`}>
                    <ActionError error={again.error} />
                  </div>
                )}
              </>
            }
          >
            <div className="verdict-row">
              {proof.verdict !== 'none' && <Verdict pass={proof.verdict === 'pass'} />}
              {real && proof.verdict === 'none' && (
                <Chip kind="grey" large>
                  No result
                </Chip>
              )}
              {proof.score && <span className="runs-score">{proof.score}</span>}
              {proof.markedBy && <span className="runs-marked">{proof.markedBy}</span>}
              {why && <p className="runs-why">{why.sentence}</p>}
              {why?.message && (
                <div className="runs-why-message">
                  <div className="step-label">{why.from}</div>
                  <pre>{why.message}</pre>
                </div>
              )}
            </div>
          </VerdictPanel>
          <Columns>
            <MainColumn>
              {proof.case && (
                <Card title="The case">
                  <div className="step-label">{proof.case.askedLabel}</div>
                  <Panel as="blockquote" className="runs-asked">
                    <Paragraphs items={proof.case.asked} />
                  </Panel>
                  <div className="step-label">The right answer</div>
                  <ul className="list">
                    {proof.case.rightAnswer.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {/* The head of the page has said it for a real case with no result. */}
              {proof.none && !(real && proof.verdict === 'none' && proof.noneText) && (
                <Card>
                  <p className="runs-text">{proof.noneText}</p>
                </Card>
              )}
              {proof.did && (
                <Card title="What the agent did">
                  <p className="card-intro">{proof.did.note}</p>
                  <CallCounts did={proof.did} />
                  {proof.did.calls.length > 0 && <CallsTable calls={proof.did.calls} />}
                  {proof.did.missing.length > 0 && <MissingLine label={proof.did.missingLabel} operations={proof.did.missing} />}
                </Card>
              )}
              {proof.changed && (
                <Card title="What changed in the company">
                  <p className="card-intro">{proof.changed.note}</p>
                  {proof.changed.record ? (
                    <>
                      {/* A real run gives every record that changed; else there is the one. */}
                      {(proof.changed.records ?? [proof.changed.record]).map((record, i) => (
                        <Fragment key={i}>
                          <div className="runs-record-head">
                            <span className="runs-record-title">{record.title}</span>
                            <span className="mono muted">{record.where}</span>
                          </div>
                          <PairRow>
                            <Panel kind="pair">
                              <PairLabel>Was</PairLabel>
                              <span>{record.was}</span>
                            </Panel>
                            <Panel kind="pair" gold>
                              <PairLabel>Now</PairLabel>
                              <span>{record.now}</span>
                            </Panel>
                          </PairRow>
                          <Table
                            minWidth={520}
                            head={[
                              { label: 'Field', width: '40%' },
                              { label: 'Now', width: '60%' },
                            ]}
                          >
                            {record.fields.map((f) => (
                              <tr key={f.field}>
                                <th scope="row" className="row-mono">
                                  {f.field}
                                </th>
                                <td>{ID.test(f.value) ? <span className="mono">{f.value}</span> : f.value}</td>
                              </tr>
                            ))}
                          </Table>
                        </Fragment>
                      ))}
                      {proof.changed.closing && <p className="card-intro">{proof.changed.closing}</p>}
                    </>
                  ) : (
                    <Panel className="runs-nothing">
                      <span className="runs-nothing-title">{proof.changed.nothing}</span>
                      {proof.changed.nothingNote && <span className="runs-nothing-note">{proof.changed.nothingNote}</span>}
                    </Panel>
                  )}
                </Card>
              )}
              {proof.said && (
                <Card title="What the agent said">
                  <Panel>
                    <Paragraphs items={proof.said} />
                  </Panel>
                </Card>
              )}
            </MainColumn>
            <SideColumn>
              {proof.checks && (
                <Card side title={proof.checks.passedLine ? undefined : 'Checks'}>
                  {proof.checks.passedLine && (
                    <div className="runs-checks-head">
                      <h2 className="h2-side">Checks</h2>
                      <span className="runs-passed-line">{proof.checks.passedLine}</span>
                    </div>
                  )}
                  {proof.checks.groups.map((g, i) => (
                    <div key={g.label} style={{ display: 'contents' }}>
                      <div className={i ? 'step-label runs-group-label' : 'step-label'}>{g.label}</div>
                      <CheckList checks={g.checks} />
                    </div>
                  ))}
                </Card>
              )}
              <ProofSource proof={proof} />
            </SideColumn>
          </Columns>
        </>
        );
      }}
    </RunsLoaded>
  );
}
