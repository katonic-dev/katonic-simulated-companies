// Route /activity, on a hosted copy and for its owners only (server/activity.ts): what each person did here. The
// figures are counts; the screen shows nothing of what a person's companies or runs hold.
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { Card, Facts, Loaded, PageHead, Table, usePageTitle } from '../../components/ui';
import NotFoundPage from '../NotFoundPage';
import type { ActivityAnswer, PersonActivity } from '../../../shared/types';

const fmt = (n: number) => n.toLocaleString('en-GB');
const count = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;
/** "2 Jan 2027", in the visitor's own days. */
const day = (iso: string | undefined): string => {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
/** "2 Jan", for a day of UTC written yyyy-mm-dd. */
const shortDay = (utcDay: string): string => new Date(`${utcDay}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function ActivityPage() {
  usePageTitle('Activity');
  const load = useLoad(() => api.get<ActivityAnswer>('/activity'), [], { live: true });
  return (
    <Loaded state={load} notFound={<NotFoundPage />}>
      {(data) => <Activity data={data} />}
    </Loaded>
  );
}

/** "3 of 5", and a bar that shows how much of the limit is used. */
function Used({ n, most, unit }: { n: number; most: number; unit?: string }) {
  const share = most > 0 ? Math.min(1, n / most) : 0;
  return (
    <span className="activity-used">
      <span>
        {fmt(n)} of {fmt(most)}
        {unit ? ` ${unit}` : ''}
      </span>
      <span className={`activity-meter${share >= 1 ? ' activity-meter-full' : ''}`} aria-hidden="true">
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
    </span>
  );
}

function Activity({ data }: { data: ActivityAnswer }) {
  const { totals, limits } = data;
  const most = Math.max(1, ...data.days.map((d) => d.runs));
  const cases = totals.passed + totals.failed + totals.noResult;
  const anyRun = totals.runs > 0;
  return (
    <>
      <PageHead
        label="Activity"
        title="Activity"
        intro="How much each person uses this copy of Sicaya. The figures are counts: nothing of what a person's companies or runs hold is shown here. Runs that came with the app are not counted."
      />
      <Facts
        label="This copy in numbers"
        items={[
          { label: 'May sign in', value: fmt(totals.mayIn), kind: 'number' },
          { label: `Active in the last ${data.activeDays} days`, value: fmt(totals.active), kind: 'number' },
          { label: `Runs in the last ${data.activeDays} days`, value: fmt(totals.runsLately), kind: 'number' },
          { label: 'Runs kept in all', value: fmt(totals.runs), kind: 'number' },
        ]}
      />

      <Card title="Runs started each day" count={`Last ${data.days.length} days`} className="activity-card">
        {data.days.some((d) => d.runs > 0) ? (
          <ol className="activity-days" aria-label={`Runs started on each of the last ${data.days.length} days`}>
            {data.days.map((d) => (
              <li key={d.day} aria-label={`${shortDay(d.day)}: ${count(d.runs, 'run', 'runs')}`}>
                <span className="activity-day-n" aria-hidden="true">
                  {d.runs > 0 ? fmt(d.runs) : ''}
                </span>
                <span className="activity-day-bar" aria-hidden="true">
                  <span style={{ height: `${Math.round((d.runs / most) * 100)}%` }} />
                </span>
                <span className="activity-day-label" aria-hidden="true">
                  {shortDay(d.day)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="help">Nobody started a run in the last {data.days.length} days.</p>
        )}
        <p className="help">Days are days of UTC. A run counts for as long as the person keeps it.</p>
      </Card>

      <Card title="Each person" count={count(data.people.length, 'person', 'people')} className="activity-card activity-people">
        <Table
          minWidth={980}
          stacks
          caption="What each person did on this copy"
          head={[
            { label: 'Person', width: '26%' },
            { label: 'Last active' },
            { label: 'Sign-ins', n: true },
            { label: 'Companies' },
            { label: 'Runs kept' },
            { label: 'Cases' },
            { label: 'Saved data' },
          ]}
        >
          {data.people.map((p) => (
            <Person key={p.address} p={p} limits={limits} />
          ))}
        </Table>
        <p className="help">
          Sign-ins are counted from the day this screen was added. Last active is the latest of a sign-in, a change the person made, and a run they started.
        </p>
        {data.uninvited !== undefined && data.uninvited > 0 && (
          <p className="help">
            {count(data.uninvited, 'person who is not invited also holds', 'people who are not invited also hold')} data here. They are not in these figures.
          </p>
        )}
      </Card>

      <div className="activity-tops">
        <Top title="Most used companies" rows={data.topCompanies} none="No runs yet." />
        <Top title="Most used agents" rows={data.topAgents} none="No runs yet." />
      </div>
      {anyRun && (
        <p className="help activity-sum">
          Of {count(cases, 'case', 'cases')} in the runs people keep: {fmt(totals.passed)} passed, {fmt(totals.failed)} failed, {fmt(totals.noResult)} ended with no result.
        </p>
      )}
    </>
  );
}

function Person({ p, limits }: { p: PersonActivity; limits: ActivityAnswer['limits'] }) {
  const out = p.status === 'removed' ? 'Removed' : p.status === 'blocked' ? 'Blocked' : '';
  const sub = [p.name, p.role === 'owner' ? 'Owner' : '', p.you ? 'You' : '', out].filter(Boolean).join(' · ');
  const cases = p.passed + p.failed + p.noResult;
  return (
    <tr role="row">
      <th scope="row" role="rowheader" className="row-mono people-person">
        {p.address}
        {sub && <span className="people-name">{sub}</span>}
      </th>
      <td role="cell" data-label="Last active">
        {p.lastActive ? day(p.lastActive) : 'Never'}
      </td>
      <td role="cell" className="n" data-label="Sign-ins">
        {fmt(p.signIns)}
      </td>
      <td role="cell" data-label="Companies">
        <Used n={p.ownCompanies} most={limits.companies} unit="of their own" />
        {p.started > 0 && (
          <span className="people-about">
            {fmt(p.started)} they started {p.started === 1 ? 'is' : 'are'} running
          </span>
        )}
      </td>
      <td role="cell" data-label="Runs kept">
        <Used n={p.runs} most={limits.runs} />
      </td>
      <td role="cell" data-label="Cases">
        {cases === 0 ? (
          'None'
        ) : (
          <>
            {fmt(cases)}
            <span className="people-about">
              {fmt(p.passed)} passed · {fmt(p.failed)} failed · {fmt(p.noResult)} no result
            </span>
          </>
        )}
      </td>
      <td role="cell" data-label="Saved data">
        {p.dataMb === undefined ? 'Nothing saved' : <Used n={p.dataMb} most={limits.dataMb} unit="MB" />}
      </td>
    </tr>
  );
}

function Top({ title, rows, none }: { title: string; rows: { name: string; runs: number }[]; none: string }) {
  const most = Math.max(1, ...rows.map((r) => r.runs));
  return (
    <Card title={title} className="activity-top">
      {rows.length === 0 ? (
        <p className="help">{none}</p>
      ) : (
        <ol className="activity-top-list">
          {rows.map((r) => (
            <li key={r.name}>
              <span className="activity-top-name">{r.name}</span>
              <span className="activity-top-n">{count(r.runs, 'run', 'runs')}</span>
              <span className="activity-meter" aria-hidden="true">
                <span style={{ width: `${Math.round((r.runs / most) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
