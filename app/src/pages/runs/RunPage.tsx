// Builder B1. Route /runs/:id (screen 10): a run playing, finished or stopped.
// Everything shown comes from GET /api/runs/:id ({ run, page }); the page reads it again every half second while
// the run is running. "Stop the run" is POST /api/runs/:id/stop; focus then goes to the h1, as the button is gone.
// Words of the finished and stopped states (journey gap C, adopted): "Ran 11 cases", "Done" or "Stopped", no Stop
// button. A stopped run counts the cases that ran ("Ran 8 cases"). A case with no true result reads "No result" and
// is counted neither passed nor failed.
// A run that has ended leads with the verdict panel (components/runs/VerdictPanel.tsx): how many cases passed and,
// on the same line, one square a case in the colour of its result; then its state, and the run details. The
// progress card and "When the run ends" belong to a run that is still playing, so an ended run does not show them;
// its Compare is a button of the panel, and "What happens for each case" lies across the page under the cases.
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Run, RunPage as RunPageWords } from '../../../shared/types';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import {
  ActionError,
  ActionLink,
  Breadcrumb,
  Button,
  ButtonLink,
  Chip,
  Card,
  Columns,
  Counter,
  Counters,
  Facts,
  Loaded,
  MainColumn,
  PageHead,
  SideColumn,
  Table,
  usePageTitle,
} from '../../components/ui';
import { EXAMPLE_RUN, EXAMPLE_TEMPLATE_RUN, SHIPPED, useRealCompanies } from '../../components/real';
import { CaseStatusMark, RunStatusChip } from '../../components/runs/RunParts';
import { VerdictPanel } from '../../components/runs/VerdictPanel';
import NotFoundPage from '../NotFoundPage';

interface Answer {
  run: Run;
  page: RunPageWords;
}

const casesWord = (n: number) => `${n} case${n === 1 ? '' : 's'}`;
/** A run that ran to its end and marked no case: every case ended with no result (a real run whose agent or model failed). */
const noneMarked = (run: Run) => run.status === 'done' && run.counts.passed + run.counts.failed === 0 && (run.counts.noResult ?? 0) > 0;
const runHeading = (run: Run) =>
  run.status === 'running'
    ? `Running ${casesWord(run.counts.total)}`
    : noneMarked(run)
      ? `Ran ${casesWord(run.counts.total)}, ${run.counts.total === 1 ? 'it gave no result' : 'none gave a result'}`
      : `Ran ${casesWord(run.status === 'stopped' ? run.counts.done : run.counts.total)}`;

/**
 * Under the heading of a run that marked no case: why its first case has no result, from that case's proof
 * ("The agent ended with an error."), without the message itself; each proof holds its own.
 */
function WhyNone({ run }: { run: Run }) {
  const first = run.cases.find((c) => c.status === 'none');
  const load = useLoad(
    async () => (first ? (await api.get<{ proof: { noneText?: string } }>(`/runs/${encodeURIComponent(run.id)}/cases/${encodeURIComponent(first.caseId)}`)).proof.noneText : undefined),
    [run.id, first?.caseId],
  );
  const sentence = load.data?.split(/ (?:Its|The) message was: /)[0];
  if (!first || !sentence) return null;
  return (
    <p className="runs-why">
      Case {first.ref ?? first.no}: {sentence} {run.cases.length > 1 ? 'Each proof holds its own reason.' : 'Its proof holds the message.'}
    </p>
  );
}

/** After the Stop button goes, keep keyboard users' place: focus the h1. */
function focusHeading() {
  const h1 = document.querySelector<HTMLElement>('main h1');
  if (!h1) return;
  if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
  h1.focus({ preventScroll: true });
}
const num = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

/**
 * The cases of an ended run of more than one case: one square a case, in the colour of its result. A square of a case that ended opens
 * its proof for a reader with a mouse; the table below holds the same links for everyone, so the squares are left
 * out of the reading order.
 */
function RunSquares({ run }: { run: Run }) {
  return (
    <div className={run.cases.length > 26 ? 'vp-cases vp-cases-dense' : 'vp-cases'} aria-hidden="true">
      {run.cases.map((c) => {
        const ended = c.status === 'pass' || c.status === 'fail' || c.status === 'none';
        return ended ? (
          <Link key={c.caseId} to={`/runs/${run.id}/cases/${c.caseId}`} className={`vp-case vp-case-${c.status}`} data-no={c.no} tabIndex={-1} title={c.ref ?? undefined} />
        ) : (
          <span key={c.caseId} className={`vp-case vp-case-${c.status}`} data-no={c.no} />
        );
      })}
    </div>
  );
}

export default function RunPage() {
  const { id = '' } = useParams();
  const load = useLoad(() => api.get<Answer>(`/runs/${encodeURIComponent(id)}`), [id], {
    poll: (d) => (d.run.status === 'running' ? 500 : false),
  });
  usePageTitle(load.data ? runHeading(load.data.run) : 'Run');
  const realCompanies = useRealCompanies();
  const stop = useAction(() => api.post<{ run: Run }>(`/runs/${encodeURIComponent(id)}/stop`));
  const navigate = useNavigate();
  // Offered on a run that marked no case: the same cases, company and agent once more (as Run again on a proof).
  const again = useAction((run: Run) =>
    api.post<{ id: string }>('/runs', { companyId: run.companyId, caseIds: run.cases.map((c) => c.caseId), agent: run.agent, runsPerCase: run.runsPerCase, againOf: run.id }),
  );
  const stoppedHere = useRef(false);
  const status = load.data?.run.status;
  const lastStatus = useRef(status);
  useEffect(() => {
    const was = lastStatus.current;
    lastStatus.current = status;
    if (stoppedHere.current && status && status !== 'running') {
      stoppedHere.current = false;
      focusHeading();
      return;
    }
    // A run that ends while the page is open swaps the running view for the verdict, and the element that had the
    // focus (the running heading, say) goes with it: the focus then moves to the new heading, not to the page body.
    if (was === 'running' && status && status !== 'running') {
      const at = document.activeElement;
      if (!at || at === document.body || !document.contains(at)) focusHeading();
    }
  }, [status]);
  return (
    <Loaded state={load} notFound={<NotFoundPage />}>
      {({ run, page }) => {
        const { counts } = run;
        const pct = counts.total ? Math.round((counts.done / counts.total) * 1000) / 10 : 0;
        const stopped = run.cases.filter((c) => c.status === 'stopped').length;
        const judged = counts.passed + counts.failed;
        const many = run.cases.length > 1;
        // A real run holds no count of model calls (nobody holds it): its column is left out, not shown empty.
        const withModelCalls = !run.real || run.cases.some((c) => typeof c.outcome?.modelCalls === 'number');
        const shippedHere = run.seeded && realCompanies.includes(run.companyId);
        // A scripted run of your own agent repeats an example agent's saved results: the page says so.
        const example = !run.real && run.agent.kind === 'own';
        // A scripted run of a template repeats saved results too, and no model is called: it says so as well.
        const exampleTemplate = !run.real && run.agent.kind !== 'own';
        const facts = [...page.facts, ...(shippedHere ? [SHIPPED] : example ? [EXAMPLE_RUN] : exampleTemplate ? [EXAMPLE_TEMPLATE_RUN] : [])];
        const cases = (
          <Card title="Cases">
            <Table
              minWidth={900}
              head={[
                { label: 'No.', width: '5%' },
                { label: 'Case', width: '10%' },
                { label: 'What it checks', width: withModelCalls ? '45%' : '54%' },
                { label: 'Status', width: '9%' },
                { label: 'Calls', width: '7%', n: true },
                ...(withModelCalls ? [{ label: 'Model calls', width: '9%', n: true }] : []),
                { label: 'Took', width: '7%', n: true },
                { label: 'Proof', width: '8%' },
              ]}
            >
              {run.cases.map((c) => {
                const done = c.status === 'pass' || c.status === 'fail' || c.status === 'none';
                const o = done ? c.outcome : undefined;
                return (
                  <tr key={c.caseId}>
                    <td>{c.no}</td>
                    <td>{c.ref ? <span className="runs-ref">{c.ref}</span> : <span className="muted">No id</span>}</td>
                    <td>
                      {c.checks}
                      {/* A real run: what the case waits for. */}
                      {c.note && (
                        <p className="note" role="status">
                          {c.note}
                        </p>
                      )}
                    </td>
                    <td>
                      <CaseStatusMark status={c.status} />
                    </td>
                    <td className="n">{num(o?.calls)}</td>
                    {withModelCalls && <td className="n">{num(o?.modelCalls)}</td>}
                    <td className="n">{o && o.tookSeconds !== null ? `${o.tookSeconds} s` : ''}</td>
                    <td>
                      {done && (
                        <Link to={`/runs/${run.id}/cases/${c.caseId}`} className="cell-link" aria-label={`Proof of case ${c.ref ?? c.no}`}>
                          Proof
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Table>
          </Card>
        );
        if (run.status !== 'running')
          return (
            <>
              <Breadcrumb items={page.crumbs} />
              <VerdictPanel
                run
                label={page.label}
                title={runHeading(run)}
                facts={facts}
                actions={
                  noneMarked(run) ? (
                    <>
                      <Button
                        variant="primary"
                        disabled={again.busy}
                        onClick={async () => {
                          const r = await again.run(run);
                          if (r) navigate(`/runs/${r.id}`);
                        }}
                      >
                        Run again
                      </Button>
                      {again.error && (
                        <div className="runs-action-error">
                          <ActionError error={again.error} />
                        </div>
                      )}
                    </>
                  ) : page.compareTo ? (
                    <ButtonLink to={page.compareTo}>Compare</ButtonLink>
                  ) : undefined
                }
              >
                <div className="vp-run-row">
                  {judged > 0 && (
                    <span className={counts.failed ? 'vp-result vp-result-fail' : 'vp-result'}>
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        {counts.failed ? <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /> : <path d="M3.5 8.5l3 3 6-7" />}
                      </svg>
                      {counts.passed} of {judged} passed
                    </span>
                  )}
                  {many && <RunSquares run={run} />}
                </div>
                {noneMarked(run) && <WhyNone run={run} />}
                <div className="vp-run-row">
                  <div className="runs-state">
                    {noneMarked(run) ? (
                      <Chip kind="grey" large>
                        No result
                      </Chip>
                    ) : (
                      <RunStatusChip status={run.status} large />
                    )}
                    <span className="runs-done">
                      {counts.done} of {counts.total} done
                    </span>
                    {page.stoppedNote && <span className="runs-marked">{page.stoppedNote}</span>}
                  </div>
                  {/* The counts that "8 of 9 passed" does not say. A run of one case that passed or failed needs none. */}
                  {!noneMarked(run) && (many || judged === 0) && (counts.failed > 0 || stopped > 0 || !!counts.noResult) && (
                    <p className="vp-tally">
                      {counts.failed > 0 && <span className="vp-tally-fail">{counts.failed} failed</span>}
                      {stopped > 0 && <span>{stopped} stopped</span>}
                      {counts.noResult ? <span>{counts.noResult} no result</span> : null}
                    </p>
                  )}
                </div>
              </VerdictPanel>
              {cases}
              <SideColumn className="runs-method">
                <Card side title="What happens for each case">
                  <ol className="runs-steps">
                    {page.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </Card>
              </SideColumn>
            </>
          );
        // A run that is still playing: screen 10 as drawn.
        return (
          <>
            <Breadcrumb items={page.crumbs} />
            <PageHead
              label={page.label}
              title={runHeading(run)}
              actions={
                <div className="runs-stop">
                  <Button
                    disabled={stop.busy}
                    onClick={async () => {
                      if (await stop.run()) {
                        stoppedHere.current = true;
                        await load.reload();
                      }
                    }}
                  >
                    Stop the run
                  </Button>
                  <ActionError error={stop.error} />
                </div>
              }
            >
              <div className="runs-state">
                <RunStatusChip status={run.status} large />
                <span className="runs-done">
                  {counts.done} of {counts.total} done
                </span>
              </div>
            </PageHead>
            <Facts
              label="Run details"
              items={facts.map((f) => ({ label: f.label, value: f.mono ? <span className="runs-mono-value">{f.value}</span> : f.value, kind: 'text' }))}
            />
            <Columns>
              <MainColumn style={{ flex: '999 1 640px' }}>
                <Card title="Progress">
                  <div className="runs-progress">
                    <span id="run-progress-label" className="runs-progress-label">
                      {counts.done} of {casesWord(counts.total)} done
                    </span>
                    <div
                      role="progressbar"
                      aria-labelledby="run-progress-label"
                      aria-valuemin={0}
                      aria-valuemax={counts.total}
                      aria-valuenow={counts.done}
                      aria-valuetext={`${counts.done} of ${casesWord(counts.total)} done`}
                      className="runs-bar"
                      data-state={run.status}
                    >
                      <div className="runs-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                    {/* One cell per case, in the colour of its result. Decoration: the table below says the same in words. */}
                    <div className={run.cases.length > 24 ? 'runs-track runs-track-dense' : 'runs-track'} aria-hidden="true">
                      {run.cases.map((c) => (
                        <span key={c.caseId} className={`runs-seg runs-seg-${c.status}`} />
                      ))}
                    </div>
                  </div>
                  <Counters>
                    <Counter kind={counts.passed ? 'pass' : 'zero'}>{counts.passed} passed</Counter>
                    {counts.failed ? <span className="counter runs-counter-fail">{counts.failed} failed</span> : <Counter kind="zero">0 failed</Counter>}
                    <Counter kind={counts.running ? 'gold' : 'zero'}>{counts.running} running</Counter>
                    <Counter kind={counts.waiting ? 'grey' : 'zero'}>{counts.waiting} waiting</Counter>
                    {counts.noResult ? <Counter kind="grey">{counts.noResult} no result</Counter> : null}
                  </Counters>
                </Card>
                <Card title="When the run ends">
                  <p className="runs-text">{page.whenEnds}</p>
                  {page.compareTo && <ActionLink to={page.compareTo}>Compare</ActionLink>}
                </Card>
              </MainColumn>
              <SideColumn>
                <Card side title="What happens for each case">
                  <ol className="runs-steps">
                    {page.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </Card>
              </SideColumn>
            </Columns>
            {cases}
          </>
        );
      }}
    </Loaded>
  );
}
