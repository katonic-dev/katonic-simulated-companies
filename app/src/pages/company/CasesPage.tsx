// Builder A2. Route /companies/:id/cases (screen 3), inside the company frame. ?template=<id> chooses the case set
// (the cases of that template); without it, the set of the company's latest run, else the first set. The Agent select (journey F of _cross.json) chooses what runs the cases: your own
// agent, or the template of the set when it is built for this company. "Run <n> cases" starts the run through
// POST /api/runs and goes to /runs/:id.
// A company that runs for real (company.real) runs only the case sets marked realRunnable, for your own agent, with
// the test kit. Every other choice is shown, is off, and says so.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { CaseProofs, CaseResults, CaseSet, Company, OwnCaseResult, RecordedAt, StartRunRequest } from '../../../shared/types';
import { api, ApiError } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import { useCompany } from '../../company/CompanyFrame';
import { NOT_IN_REAL } from '../../components/real';
import { ActionError, Button, Card, CellCheckbox, Chip, Columns, EmptyState, Loaded, Mark, Select, SideColumn, Table, useNotInDemo } from '../../components/ui';

/** How often a starting company is asked whether it is up. */
const START_LOOK_MS = 1000;

type Reach = 'hand' | 'kit' | 'address';
const REACH: { id: Reach; lead: string; rest: string }[] = [
  { id: 'hand', lead: 'By hand.', rest: 'Copy the message into your agent, then press Check.' },
  { id: 'kit', lead: 'With the test kit.', rest: 'One command runs every case.' },
  { id: 'address', lead: 'By address.', rest: "Sicaya sends each case to your agent's address." },
];

export default function CasesPage() {
  const { company } = useCompany();
  const id = company.id;
  const sets = useLoad(() => api.get<{ sets: CaseSet[]; latest: string | null; recordedAt?: RecordedAt | null }>(`/companies/${encodeURIComponent(id)}/case-sets`), [id]);

  return (
    <>
      <section className="tabs-head">
        <h1 className="h1">Cases</h1>
        <p className="intro">Cases with right answers, planted in this company. Each run is marked from the company's record.</p>
      </section>
      <Loaded state={sets}>{({ sets: list, latest, recordedAt }) => (list.length === 0 ? <EmptyState /> : <CasesBody sets={list} latest={latest} recordedAt={recordedAt ?? null} />)}</Loaded>
    </>
  );
}

function reachKey(companyId: string) {
  return `sicaya-reach-${companyId}`;
}

function CasesBody({ sets, latest, recordedAt }: { sets: CaseSet[]; latest: string | null; recordedAt: RecordedAt | null }) {
  const { company, setCompany } = useCompany();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const asked = params.get('template');
  const set = sets.find((s) => s.id === asked) ?? sets.find((s) => s.id === latest) ?? sets[0];
  const real = !!company.real;
  // Real mode does not run this set: its cases can be read, not run.
  const setOff = real && !set.realRunnable;
  const cases = useMemo(() => (company.cases ?? []).filter((c) => c.set === set.id), [company.cases, set.id]);

  const [chosen, setChosen] = useState<Set<string>>(() => new Set(cases.map((c) => c.id)));
  useEffect(() => setChosen(new Set(cases.map((c) => c.id))), [cases]);
  // Arriving from a template page ("See the cases" passes state.agent), the Agent select starts on the template
  // (journey gap F of _cross.json); otherwise on Your agent.
  const fromTemplate = (useLocation().state as { agent?: string } | null)?.agent === 'template';
  const [agent, setAgent] = useState<'own' | 'template'>(() => (fromTemplate && !real && set.runnable && set.id === asked ? 'template' : 'own'));
  useEffect(() => {
    if (!set.runnable) setAgent('own');
  }, [set.runnable]);
  const [reachChosen, setReach] = useState<Reach>(() => (sessionStorage.getItem(reachKey(company.id)) as Reach | null) ?? 'hand');
  const reach: Reach = real ? 'kit' : reachChosen;
  const chooseReach = (r: Reach) => {
    setReach(r);
    sessionStorage.setItem(reachKey(company.id), r);
  };
  const [note, showNote] = useNotInDemo();

  const results = useLoad(() => api.get<CaseResults>(`/companies/${encodeURIComponent(company.id)}/case-results?set=${encodeURIComponent(set.id)}`), [company.id, set.id]);
  const runIds = results.data ? [results.data.template?.runId, ...Object.values(results.data.template?.cases ?? {}).map((r) => r.runId), ...Object.values(results.data.own.cases).map((r) => r.runId)].filter((x): x is string => !!x) : [];
  const runKey = [...new Set(runIds)].sort().join(',');
  const proofs = useLoad(
    () => (runKey ? api.get<CaseProofs>(`/companies/${encodeURIComponent(company.id)}/case-proofs?runs=${encodeURIComponent(runKey)}`) : Promise.resolve({ proofs: {} } as CaseProofs)),
    [company.id, runKey],
  );
  const hasProof = (r: OwnCaseResult, caseId: string) => !!proofs.data?.proofs[r.runId]?.includes(caseId);

  // A run needs its company started: a company that is not started yet (a company of your own is made so) is
  // started first, as on a template page, so Run never asks for a step this page gives no way to take.
  // One that runs for real takes a while to start: the run waits for it, and is not begun once this page is left.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const start = useAction(async (body: StartRunRequest) => {
    if (company.status !== 'running') {
      let r = await api.post<{ company: Company }>(`/companies/${encodeURIComponent(company.id)}/start`);
      setCompany(r.company);
      if (r.company.real) {
        while (r.company.real?.state === 'starting' && here.current) {
          await new Promise((done) => setTimeout(done, START_LOOK_MS));
          r = await api.get<{ company: Company }>(`/companies/${encodeURIComponent(company.id)}`);
        }
        if (!here.current) return undefined;
        if (r.company.real?.state === 'failed') {
          // The header of the company gives the reason, so it is not said a second time here.
          setCompany(r.company);
          if (r.company.real.reason) return undefined;
          throw new ApiError(409, 'The company could not start.');
        }
      }
    }
    return api.post<{ id: string }>('/runs', body);
  });
  const ticked = cases.filter((c) => chosen.has(c.id));
  const all = cases.length > 0 && ticked.length === cases.length;
  const runLabel = `Run ${ticked.length} ${ticked.length === 1 ? 'case' : 'cases'}`;

  const run = async () => {
    const r = await start.run({
      companyId: company.id,
      caseIds: ticked.map((c) => c.id),
      agent: agent === 'template' ? { kind: 'template', templateId: set.id } : { kind: 'own' },
      runsPerCase: 1,
      reach,
    });
    if (r) navigate(`/runs/${encodeURIComponent(r.id)}`);
  };

  const t = results.data?.template;
  const cell = (r: OwnCaseResult | undefined, caseId: string) => {
    if (!r) return <span className="muted">Not run yet</span>;
    const proof = `/runs/${encodeURIComponent(r.runId)}/cases/${encodeURIComponent(caseId)}`;
    // Its proof page gives the reason. case-proofs does not list it, as it holds no calls and no checks.
    if (r.verdict === 'none')
      return (
        <Link to={proof} className="cell-link tabs-proof">
          <Chip kind="grey">No result</Chip>
          <span>Proof</span>
        </Link>
      );
    if (!hasProof(r, caseId)) return <Mark pass={r.verdict === 'pass'} />;
    return (
      <Link to={proof} className="cell-link tabs-proof">
        <Mark pass={r.verdict === 'pass'} />
        <span>Proof</span>
      </Link>
    );
  };

  return (
    <>
      <section aria-label="Run controls" className="tabs-controls">
        <div className="field-group" style={{ flex: '1 1 260px' }}>
          <label htmlFor="case-set" className="label-filter">
            Case set
          </label>
          <Select id="case-set" value={set.id} onChange={(e) => setParams({ template: e.target.value }, { replace: true })}>
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.count} {s.count === 1 ? 'case' : 'cases'}){real && !s.realRunnable && s.id !== set.id && `. ${NOT_IN_REAL}`}
                {!!s.recorded && '. Recorded results'}
              </option>
            ))}
          </Select>
        </div>
        <div className="field-group" style={{ flex: '0 1 140px' }}>
          <label htmlFor="runs-per-case" className="label-filter">
            Runs per case
          </label>
          <Select id="runs-per-case" value="1" onChange={() => undefined}>
            <option value="1">1</option>
          </Select>
        </div>
        <div className="field-group" style={{ flex: '0 1 240px' }}>
          <label htmlFor="agent" className="label-filter">
            Agent
          </label>
          <Select id="agent" value={agent} onChange={(e) => setAgent(e.target.value as 'own' | 'template')}>
            <option value="own">Your agent</option>
            {set.runnable && (
              <option value="template" disabled={real}>
                {set.name}, a template{real && `. ${NOT_IN_REAL}`}
              </option>
            )}
          </Select>
        </div>
        <div className="tabs-controls-buttons">
          <Button onClick={showNote}>Add a case</Button>
          <Button variant="primary" disabled={ticked.length === 0 || start.busy || setOff} aria-describedby={setOff ? 'set-off' : undefined} onClick={run}>
            {runLabel}
          </Button>
        </div>
        {setOff && (
          <p className="note" id="set-off" style={{ flex: '1 1 100%', margin: 0 }}>
            {NOT_IN_REAL}
          </p>
        )}
        {set.recorded === 0 && (
          <p className="tabs-hosted-note" role="note" style={{ flex: '1 1 100%' }}>
            <strong>A run of this case set ends with no result.</strong> This demo build holds no recorded result for it yet.
            {recordedAt && (
              <>
                {' '}
                To see a run with results, open{' '}
                <Link to={`/companies/${encodeURIComponent(recordedAt.companyId)}/cases?template=${encodeURIComponent(recordedAt.setId)}`}>
                  {recordedAt.setName}
                  {recordedAt.companyId !== company.id && ` on ${recordedAt.companyName}`}
                </Link>
                .
              </>
            )}
          </p>
        )}
        {company.status !== 'running' && !setOff && (
          <p className="note" style={{ flex: '1 1 100%', margin: 0 }}>
            {company.real?.state === 'starting'
              ? 'This company is starting. A run you start now begins when it is running.'
              : company.real?.state === 'failed'
                ? 'This company is not running. Running cases starts it again.'
                : 'This company is not started. Running cases starts it first.'}
          </p>
        )}
        {(note || start.error) && (
          <div style={{ flex: '1 1 100%' }}>
            {note}
            <ActionError error={start.error} />
          </div>
        )}
      </section>
      <Columns>
        <Card title={set.name} className="tabs-cases-card">
          {/* The template's result line: only when its run marked some case; the model only when the run names one. */}
          {t && Object.keys(t.cases).length > 0 && (
            <p className="card-intro">
              {t.agentLabel}: {t.passed} of {t.total} passed, {t.noResult ? `${t.noResult} with no result, ` : ''}{t.runsPerCase === 1 ? 'one run per case' : `${t.runsPerCase} runs per case`}
              {t.model ? `, on ${t.model}` : ''}.
            </p>
          )}
          {results.error && !results.data && <ActionError error={results.error} />}
          <Table
            minWidth={700}
            head={[
              {
                label: <CellCheckbox label="Choose all cases" checked={all} onChange={(e) => setChosen(e.target.checked ? new Set(cases.map((c) => c.id)) : new Set())} />,
                width: '7%',
              },
              { label: 'Case', width: '13%' },
              { label: 'What it checks', width: '50%' },
              { label: 'Template', width: '15%' },
              { label: 'Your agent', width: '15%' },
            ]}
          >
            {cases.map((c, i) => (
              <tr key={c.id}>
                <td>
                  <CellCheckbox
                    label={`Choose case ${c.ref ?? i + 1}`}
                    checked={chosen.has(c.id)}
                    onChange={(e) =>
                      setChosen((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(c.id);
                        else next.delete(c.id);
                        return next;
                      })
                    }
                  />
                </td>
                <td>{c.ref ? <span className="mono">{c.ref}</span> : <span className="muted">No id</span>}</td>
                <td>{c.checks}</td>
                <td>{results.data ? cell(t?.cases[c.id], c.id) : null}</td>
                <td>{results.data ? cell(results.data.own.cases[c.id], c.id) : null}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <SideColumn>
          <Card side title="How a case reaches your agent">
            <fieldset className="tabs-reach">
              <legend className="sr">How a case reaches your agent</legend>
              {REACH.map((r) => {
                const off = real && r.id !== 'kit';
                return (
                  <label key={r.id} className={`option${reach === r.id ? ' selected' : ''}${off ? ' option-off' : ''}`}>
                    <input type="radio" className="check" name="reach" value={r.id} checked={reach === r.id} disabled={off} onChange={() => chooseReach(r.id)} />
                    <span>
                      <span style={{ fontWeight: 600 }}>{r.lead}</span> {r.rest}
                      {off && <span className="note"> {NOT_IN_REAL}</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </Card>
        </SideColumn>
      </Columns>
    </>
  );
}
