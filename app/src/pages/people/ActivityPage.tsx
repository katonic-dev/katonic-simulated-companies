// Route /activity, on a hosted copy and for its owners only (server/activity.ts): what each person did here, and how
// that changes over time (server/record.ts). The figures are counts; the screen shows nothing of what a person's
// companies or runs hold.
import { Fragment, type CSSProperties } from 'react';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { Card, Facts, Loaded, PageHead, Table, usePageTitle } from '../../components/ui';
import NotFoundPage from '../NotFoundPage';
import type { ActivityAnswer, PersonActivity, RecordSums } from '../../../shared/types';

const fmt = (n: number) => n.toLocaleString('en-GB');
const count = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;
/** "2 Jan 2027", in the visitor's own days. */
const day = (iso: string | undefined): string => {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
/** "2 Jan 2027", for a time of the record: its day of UTC, like the days and weeks of the charts. */
const utcDay = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** "2 Jan", for a day of UTC written yyyy-mm-dd. */
const shortDay = (utcDay: string): string => new Date(`${utcDay}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** How far a person got (PersonActivity.step). */
const STEPS = ['Signed in', 'Started a company', 'Started a run', 'Ran their own agent'] as const;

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

/** A row of bars, one for each day or week. `said` is what a bar tells a person who cannot see it. */
function Bars({ label, bars }: { label: string; bars: { key: string; name: string; n: number; said: string }[] }) {
  const most = Math.max(1, ...bars.map((b) => b.n));
  return (
    <ol className="activity-days" aria-label={label} style={{ '--bars': bars.length } as CSSProperties}>
      {bars.map((b) => (
        <li key={b.key} aria-label={`${b.name}: ${b.said}`}>
          <span className="activity-day-n" aria-hidden="true">
            {b.n > 0 ? fmt(b.n) : ''}
          </span>
          <span className="activity-day-bar" aria-hidden="true">
            <span style={{ height: `${Math.round((b.n / most) * 100)}%` }} />
          </span>
          <span className="activity-day-label" aria-hidden="true">
            {b.name}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Activity({ data }: { data: ActivityAnswer }) {
  const { totals, limits, record } = data;
  const cases = totals.passed + totals.failed + totals.noResult;
  const anyRun = totals.runs > 0;
  // The day of the oldest line the record still holds. The record may be older: a month further back than the copy
  // keeps is deleted.
  const began = record?.since ? utcDay(record.since) : '';
  // True when that day is one of the days of the chart: before it, only what people still keep is known.
  const partly = Boolean(record?.since && data.days.length > 0 && record.since.slice(0, 10) > data.days[0].day);
  return (
    <>
      <PageHead
        label="Activity"
        title="Activity"
        intro="How much each person uses this copy of Sicaya, and how that changes week by week. The figures are counts: nothing of what a person's companies or runs hold is shown here. Runs that came with the app are not counted."
      />
      <Facts
        label="This copy in numbers"
        items={[
          { label: 'May sign in', value: fmt(totals.mayIn), kind: 'number' },
          ...(record ? [{ label: 'Signed up', value: fmt(record.signUps), kind: 'number' as const, note: began ? `since ${began}` : undefined }] : []),
          { label: `Active in the last ${data.activeDays} days`, value: fmt(totals.active), kind: 'number' },
          { label: `Runs in the last ${data.activeDays} days`, value: fmt(totals.runsLately), kind: 'number' },
          ...(record ? [] : [{ label: 'Runs kept in all', value: fmt(totals.runs), kind: 'number' as const }]),
        ]}
      />

      {record && <Weeks record={record} began={began} />}

      <Card title="Runs started each day" count={`Last ${data.days.length} days`} className="activity-card">
        {data.days.some((d) => d.runs > 0) ? (
          <Bars
            label={`Runs started on each of the last ${data.days.length} days`}
            bars={data.days.map((d) => ({ key: d.day, name: shortDay(d.day), n: d.runs, said: count(d.runs, 'run', 'runs') }))}
          />
        ) : (
          <p className="help">Nobody started a run in the last {data.days.length} days.</p>
        )}
        <p className="help">
          {!began
            ? 'Days are days of UTC. A run counts for as long as the person keeps it.'
            : partly
              ? `Days are days of UTC. From ${began} on, every run counts: kept or not, and started by a person who is invited or not. Before that, only the runs invited people still keep are counted.`
              : 'Days are days of UTC. Every run counts: kept or not, and started by a person who is invited or not.'}
        </p>
      </Card>

      {record && <Did record={record} began={began} />}

      <Card title="Each person" count={count(data.people.length, 'person', 'people')} className="activity-card activity-people">
        <Table
          minWidth={940}
          stacks
          caption="What each person did on this copy"
          head={[{ label: 'Person', width: '26%' }, { label: 'Last active' }, { label: 'Got as far as' }, { label: 'Companies' }, { label: 'Runs kept' }, { label: 'Saved data' }]}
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
            {count(data.uninvited, 'person who is not invited also holds', 'people who are not invited also hold')} data here. They are not in this list.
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

      {record && (
        <Card title="The record" className="activity-card">
          <p className="card-intro card-intro-capped">
            This copy keeps one line each time a person signs in or is turned away, starts, makes or resets a company, starts or stops a run, starts again or reaches a
            limit, and each time an owner changes something on the People screen.
          </p>
          <p className="card-intro card-intro-capped">
            A line holds the time, the person, names that ship with the app, and counts. It never holds a name a person typed, or anything their companies or runs hold.
            A line is kept for up to {count(record.keepMonths, 'month', 'months')}. When the data of a removed person is deleted, their lines stay as counts: without
            their name, and with the day in place of the time.
          </p>
          <div className="activity-record">
            <a className="btn" href="/api/activity/record.csv" download>
              Download the record
            </a>
            <span className="help">{began ? `A file for a spreadsheet (CSV), with every line since ${began}.` : 'A file for a spreadsheet (CSV). The record is empty so far.'}</span>
          </div>
        </Card>
      )}
    </>
  );
}

/** The past, week by week: who signed up, and who was here. */
function Weeks({ record, began }: { record: RecordSums; began: string }) {
  const weeks = record.weeks.map((w) => ({ ...w, name: shortDay(w.week) }));
  const turned = [
    record.refused.notInvited > 0 && `${fmt(record.refused.notInvited)} not invited`,
    record.refused.blocked > 0 && `${fmt(record.refused.blocked)} blocked`,
    record.refused.full > 0 && `${fmt(record.refused.full)} because the copy was full`,
  ].filter((part): part is string => typeof part === 'string');
  return (
    <Card title="Week by week" count={`Last ${weeks.length} weeks`} className="activity-card">
      <div className="activity-weeks">
        <div>
          <h3 className="h3 activity-sub">People who signed up</h3>
          {weeks.some((w) => w.signUps > 0) ? (
            <Bars
              label={`People who signed up in each of the last ${weeks.length} weeks`}
              bars={weeks.map((w) => ({ key: w.week, name: w.name, n: w.signUps, said: count(w.signUps, 'person signed up', 'people signed up') }))}
            />
          ) : (
            <p className="help">Nobody signed up in the last {weeks.length} weeks.</p>
          )}
        </div>
        <div>
          <h3 className="h3 activity-sub">People who were active</h3>
          {weeks.some((w) => w.active > 0) ? (
            <Bars
              label={`People who were active in each of the last ${weeks.length} weeks`}
              bars={weeks.map((w) => ({ key: w.week, name: w.name, n: w.active, said: count(w.active, 'person was active', 'people were active') }))}
            />
          ) : (
            <p className="help">Nobody was active in the last {weeks.length} weeks.</p>
          )}
        </div>
      </div>
      <p className="help">
        A sign-up is a person's first sign-in on this copy. A person is active in a week in which they signed in, started or made a company, or started a run. Each week is
        named by its Monday, and days are days of UTC.
      </p>
      {turned.length > 0 && (
        <p className="help">
          Turned away at sign-in{began ? ` since ${began}` : ''}: {turned.join(', ')}.
        </p>
      )}
    </Card>
  );
}

/** How many of the people who used the copy did each thing at least once. */
function Did({ record, began }: { record: RecordSums; began: string }) {
  const rows: [string, number][] = [
    ['Started a company', record.did.startedCompany],
    ['Made a company of their own', record.did.madeCompany],
    ['Started a run', record.did.startedRun],
    ['Ran an agent template', record.did.ranTemplate],
    ['Ran their own agent', record.did.ranOwn],
    ['Came back in a later week', record.did.cameBack],
  ];
  return (
    <Card title="How far people got" count={count(record.people, 'person', 'people')} className="activity-card">
      {record.people === 0 ? (
        <p className="help">Nobody has used this copy yet.</p>
      ) : (
        <ol className="activity-top-list" aria-label="How many people did each of these at least once">
          {rows.map(([name, n]) => (
            <li key={name}>
              <span className="activity-top-name">{name}</span>
              <span className="activity-top-n">
                {fmt(n)} of {fmt(record.people)}
              </span>
              <span className="activity-meter" aria-hidden="true">
                <span style={{ width: `${Math.round((n / record.people) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="help">
        Everyone who used this copy{began ? ` since ${began}` : ''}, invited or not: how many of them did each of these at least once.
      </p>
    </Card>
  );
}

function Person({ p, limits }: { p: PersonActivity; limits: ActivityAnswer['limits'] }) {
  const out = p.status === 'removed' ? 'Removed' : p.status === 'blocked' ? 'Blocked' : '';
  const sub = [p.name, p.role === 'owner' ? 'Owner' : '', p.you ? 'You' : '', out].filter(Boolean).join(' · ');
  const cases = p.passed + p.failed + p.noResult;
  // How the cases of the runs they keep ended. Each part stays whole when the line breaks.
  const ended = [`${count(cases, 'case', 'cases')}:`, `${fmt(p.passed)} passed ·`, `${fmt(p.failed)} failed ·`, `${fmt(p.noResult)} no result`];
  return (
    <tr role="row">
      <th scope="row" role="rowheader" className="row-mono people-person">
        {p.address}
        {sub && <span className="people-name">{sub}</span>}
      </th>
      <td role="cell" data-label="Last active">
        <span className="activity-line">{p.lastActive ? day(p.lastActive) : 'Never'}</span>
        {p.signIns > 0 && <span className="people-about">{count(p.signIns, 'sign-in', 'sign-ins')}</span>}
      </td>
      <td role="cell" data-label="Got as far as">
        {p.step === undefined ? 'Not signed in yet' : STEPS[p.step]}
        {p.cameBack && <span className="people-about">Came back in a later week</span>}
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
        {cases > 0 && (
          <span className="people-about">
            {ended.map((part, i) => (
              <Fragment key={i}>
                {i > 0 && ' '}
                <span className="activity-line">{part}</span>
              </Fragment>
            ))}
          </span>
        )}
      </td>
      <td role="cell" data-label="Saved data">
        {p.dataMb === undefined ? <span className="activity-line">Nothing saved</span> : <Used n={p.dataMb} most={limits.dataMb} unit="MB" />}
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
