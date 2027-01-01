// Parts of the runs area (builder B1, then B2): the run status chip, the status of a case, the runs table of
// /runs and /companies/:id/runs, and the date words of a run.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { CaseStatus, RunStatus, RunSummary } from '../../../shared/types';
import { ActionLink, Chip, Loaded, Mark, PageHead, Table } from '../ui';
import { CAME_WITH_APP } from '../real';

type LoadState<T> = Parameters<typeof Loaded<T>>[0]['state'];

/**
 * Loaded, for the proof and compare pages: an answer that cannot change by asking again (400, 409: no case chosen,
 * the same run twice, a case that was stopped) shows its sentence as the page heading with a way on to the runs,
 * and no "Try again". A network or server failure keeps Loaded's "Try again"; 404 shows notFound.
 */
export function RunsLoaded<T>({ state, label, children, notFound }: { state: LoadState<T>; label: string; children: (data: T) => ReactNode; notFound?: ReactNode }) {
  const e = state.error;
  if (state.data === undefined && e && e.status >= 400 && e.status < 500 && e.status !== 404 && e.status !== 401) {
    return (
      <>
        <PageHead label={label} title={e.message} />
        <div>
          <ActionLink to="/runs">Runs</ActionLink>
        </div>
      </>
    );
  }
  return (
    <Loaded state={state} notFound={notFound}>
      {children}
    </Loaded>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "22 Dec 2026" from a day (yyyy-mm-dd) or an ISO time (its UTC day), as the server words it. */
export function dayWords(dayOrIso: string): string {
  const [y, m, d] = dayOrIso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

type Dated = { createdAt: string; extra?: Record<string, unknown> };
const two = (n: number) => String(n).padStart(2, '0');
/** A run started here (it holds extra.day) is dated in the visitor's own time zone, from the moment it started. */
const startedHere = (r: Dated) => (typeof r.extra?.day === 'string' && !Number.isNaN(Date.parse(r.createdAt)) ? new Date(r.createdAt) : null);
/** "Run of 22 Dec 2026": a run started here by the visitor's own day, a seeded run by the day of createdAt. */
export const runLabel = (r: Dated) => {
  const at = startedHere(r);
  return `Run of ${dayWords(at ? `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}` : r.createdAt)}`;
};
/** The runs lists (ruling 12): "Run of 22 Dec 2026, 21:16", one format for every row. A run started here shows the
 *  time it started on the visitor's own clock; a seeded run gives the time of its createdAt (UTC, as its day). */
export const runListLabel = (r: Dated) => {
  const at = startedHere(r);
  return `${runLabel(r)}, ${at ? `${two(at.getHours())}:${two(at.getMinutes())}` : r.createdAt.slice(11, 16)}`;
};

/** The run's state: Running (pale gold, screen 10), Done or Stopped (grey). Done says the run ended, not how it
 *  went, so it is not green: the result is beside it (RunResult), or in the verdict panel of the run. */
export function RunStatusChip({ status, large }: { status: RunStatus; large?: boolean }) {
  if (status === 'running') return <Chip kind="progress" large={large}>Running</Chip>;
  if (status === 'done') return <Chip kind="grey" large={large}>Done</Chip>;
  return <Chip kind="grey" large={large}>Stopped</Chip>;
}

/** How a run went so far, on a line of its own in the status cell of the runs lists: failed first, then passed,
 *  then the cases with no result. Nothing while no case has ended. */
export function RunResult({ counts }: { counts: RunSummary['counts'] }) {
  if (!counts.failed && !counts.passed && !counts.noResult) return null;
  return (
    <span className="runs-results">
      {counts.failed > 0 && <span className="runs-result runs-result-fail">{counts.failed} failed</span>}
      {counts.passed > 0 && <span className="runs-result runs-result-pass">{counts.passed} passed</span>}
      {counts.noResult ? <span className="runs-result runs-result-none">{counts.noResult} no result</span> : null}
    </span>
  );
}

/** The status cell of a case: Pass or Fail pill, Running (pale gold), Waiting, Stopped or No result (grey). */
export function CaseStatusMark({ status }: { status: CaseStatus }) {
  if (status === 'pass' || status === 'fail') return <Mark pass={status === 'pass'} />;
  if (status === 'running') return <Chip kind="progress">Running</Chip>;
  if (status === 'none') return <Chip kind="grey">No result</Chip>;
  return <Chip kind="grey">{status === 'waiting' ? 'Waiting' : 'Stopped'}</Chip>;
}

/** The runs table (ruling 12): one row per run, each opens the run. On a phone each row is a block (look.css, under
 *  .runs-list, the class of the card on both pages), hence the class of each cell and the written-out roles. */
export function RunsTable({ runs, company = true }: { runs: RunSummary[]; company?: boolean }) {
  const head = [
    { label: 'Run', width: company ? '18%' : '22%' },
    ...(company ? [{ label: 'Company', width: '22%' }] : []),
    { label: 'Agent', width: company ? '20%' : '26%' },
    { label: 'Cases', width: company ? '20%' : '26%' },
    { label: 'Status', width: company ? '20%' : '26%' },
  ];
  return (
    <Table head={head} minWidth={company ? 900 : 700} caption="Runs" stacks>
      {runs.map((r) => (
        <tr key={r.id} role="row">
          <td role="cell" className="runs-cell-run">
            <Link to={`/runs/${r.id}`} className="cell-link">
              {runListLabel(r)}
            </Link>
            {/* A run nobody here started: it came with the app, and the list says so. */}
            {r.seeded && !r.real && <span className="runs-came-with">{CAME_WITH_APP}</span>}
          </td>
          {company && <td role="cell" className="runs-cell-company">{r.companyName}</td>}
          <td role="cell" className="runs-cell-agent">{r.agent.kind === 'own' && /\.\w+$/.test(r.agentLabel) ? <span className="mono runs-mono">{r.agentLabel}</span> : r.agentLabel}</td>
          <td role="cell" className="runs-cell-cases">{r.title}</td>
          <td role="cell" className="runs-cell-status">
            {/* A run that has ended leads with its result; its state is the quiet line under it (look.css). */}
            <span className={r.status === 'running' ? 'runs-status-cell' : 'runs-status-cell runs-status-ended'}>
              <RunStatusChip status={r.status} />
              <span>
                {r.counts.done} of {r.counts.total} done
              </span>
              <RunResult counts={r.counts} />
            </span>
          </td>
        </tr>
      ))}
    </Table>
  );
}
