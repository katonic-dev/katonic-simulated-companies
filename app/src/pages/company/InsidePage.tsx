// Builder A2. Route /companies/:id/inside (screen 11), inside the company frame.
// ?system=<system>&set=<record set>&record=<record id>&view=start. Without them it opens on the record changed last
// by a run (screen 11 on the seeded data), else on the first record of the first system.
// Additions of journey E (_cross.json): the line "Records in <set>:" with the ids of the set, to choose a record;
// the count chip "No record changed" and the line "Back to starting data." after a reset.
// A reset keeps the record on screen (its system, set and record are written into the address first), so the
// page then shows that record's starting data, as journey gap E of _cross.json says.
// In a window under 1220 px the two nav cards give way to two selects above the record (look.css, "Look inside
// in a narrow window"), so the record's tables get the full row. Both hold the same choices and addresses.
// Record sets, fields, columns and nested keys carry plain names (shared/plainName.ts), with the raw name small beside
// them or in the title. Systems, ids, values and every address stay as the data has them.
import { Fragment, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { plainName, rawAddsSomething } from '../../../shared/plainName';
import type { Company, CompanyRecord, RecordAnswer, RecordExtras, RecordSetAnswer, RecordsOverview } from '../../../shared/types';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import { useCompany } from '../../company/CompanyFrame';
import { BothNames, bothNamesText, ColumnName, KeyName, RawName } from '../../components/company/RecordNames';
import { ActionError, Button, Card, Chip, Columns, Loaded, MainColumn, NavColumn, NavItem, NavList, Select, Table } from '../../components/ui';
import { useKeepPlace } from '../../components/tabs/useKeepPlace';

const NO_DATA = 'This demo build holds no data for it yet.';

/** Column widths as screen 11 draws its two tables (presentation only). */
const WIDTHS: Record<string, { widths: string[]; min: number }> = {
  "Policies in this broker's book": { widths: ['13%', '21%', '10%', '10%', '16%', '15%', '15%'], min: 760 },
  'Call-back requests': { widths: ['16%', '11%', '14%', '45%', '14%'], min: 720 },
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isRows = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.length > 0 && v.every(isObj);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const looksLikeId = (s: string) => /^[A-Z]{2,}-\d[\w-]*$/.test(s);

function text(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(text).join(', ');
  if (isObj(v)) return Object.entries(v).map(([k, x]) => `${plainName(k)}: ${text(x)}`).join('; ');
  return String(v);
}

/** An empty value: nothing to show for it. */
const isEmpty = (v: unknown): boolean =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.every(isEmpty)) || (isObj(v) && Object.values(v).every(isEmpty));

/** A value of a record: a nested object as one line per key (empty keys left out), a list of objects one item a line. */
function Value({ v }: { v: unknown }) {
  if (isObj(v)) {
    const entries = Object.entries(v).filter(([, x]) => !isEmpty(x));
    return (
      <ul className="tabs-kv">
        {entries.map(([k, x]) => (
          <li key={k}>
            <KeyName raw={k} /> <Value v={x} />
          </li>
        ))}
      </ul>
    );
  }
  if (Array.isArray(v) && v.some(isObj)) {
    return (
      <ul className="tabs-kv tabs-kv-items">
        {v.filter((x) => !isEmpty(x)).map((x, i) => (
          <li key={i}>
            <Value v={x} />
          </li>
        ))}
      </ul>
    );
  }
  return <>{text(v)}</>;
}

/** Where the page is: the system, set and record on screen (kept so a reset can stay on them). */
type Place = { system?: string; set?: string; record?: string };

function changedLabel(n: number) {
  return n === 0 ? 'No record changed' : n === 1 ? '1 record changed' : `${n} records changed`;
}

export default function InsidePage() {
  const { company, setCompany } = useCompany();
  const id = company.id;
  const [params, setParams] = useSearchParams();
  const keep = useKeepPlace();
  const place = useRef<Place>({});
  const overview = useLoad(() => api.get<RecordsOverview>(`/companies/${encodeURIComponent(id)}/records`), [id]);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [tick, setTick] = useState(0);
  const reset = useAction(() => api.post<{ company: Company }>(`/companies/${encodeURIComponent(id)}/reset`));

  const doReset = async () => {
    if (reset.busy) return;
    // Stay on the record on screen: once nothing is changed, the default (the record changed last) is gone.
    const { system, set, record } = place.current;
    if (system && (params.get('system') !== system || (set && params.get('set') !== set) || (record && params.get('record') !== record))) {
      const next = new URLSearchParams(params);
      next.set('system', system);
      if (set) next.set('set', set);
      else next.delete('set');
      if (record) next.set('record', record);
      else next.delete('record');
      keep();
      setParams(next, { replace: true });
    }
    const r = await reset.run();
    if (r) {
      setCompany(r.company);
      await overview.reload();
      setTick((t) => t + 1);
      setResetDone(true);
    }
  };

  return (
    <>
      <section className="tabs-head">
        <h1 className="h1">Look inside</h1>
        <p className="intro">See the company's records as its own staff would. Nothing here goes through your agent.</p>
      </section>
      <Loaded state={overview}>
        {(ov) => (
          <InsideBody
            ov={ov}
            tick={tick}
            place={place}
            onlyChanged={onlyChanged}
            setOnlyChanged={(v) => {
              setOnlyChanged(v);
              setResetDone(false);
            }}
            source={
              <Card className="tabs-source" as="section">
                <div className="tabs-source-text">
                  <h2 className="h2">Where this comes from</h2>
                  <p>This is the company's own data, read from its record. A reset puts every system back to its starting data.</p>
                </div>
                <div className="tabs-source-action">
                  <Button aria-disabled={reset.busy || undefined} onClick={doReset}>
                    Reset to starting data
                  </Button>
                  {resetDone && !reset.busy && (
                    <p className="note" role="status">
                      Back to starting data.
                    </p>
                  )}
                </div>
                {/* A failed reset: a strip the width of the card (look.css), not a small line under the button. */}
                <ActionError error={reset.error} />
              </Card>
            }
          />
        )}
      </Loaded>
    </>
  );
}

function InsideBody({
  ov,
  tick,
  place,
  onlyChanged,
  setOnlyChanged,
  source,
}: {
  ov: RecordsOverview;
  tick: number;
  place: MutableRefObject<Place>;
  onlyChanged: boolean;
  setOnlyChanged: (v: boolean) => void;
  source: ReactNode;
}) {
  const { company } = useCompany();
  const [params, setParams] = useSearchParams();
  const keep = useKeepPlace();
  const navigate = useNavigate();
  const view = params.get('view') === 'start' ? 'start' : 'now';

  // Systems in the drawn order (the company's systemList), with their record sets from the records store.
  const order = (company.systemList ?? []).map((s) => s.id);
  for (const s of ov.systems) if (!order.includes(s.system)) order.push(s.system);
  const info = (sys: string) => ov.systems.find((s) => s.system === sys);
  const systems = onlyChanged ? order.filter((s) => (info(s)?.changed ?? 0) > 0) : order;

  // With "Only what changed" ticked, only a system the filter keeps can be shown; with none kept, none is shown.
  const asked = params.get('system');
  const pool = onlyChanged ? systems : order;
  const system: string | undefined =
    (asked && pool.includes(asked) ? asked : undefined) ?? (ov.changed > 0 ? pool.find((s) => (info(s)?.changed ?? 0) > 0) : undefined) ?? pool[0];
  const allSets = system ? (info(system)?.sets ?? []) : [];
  const sets = onlyChanged ? allSets.filter((s) => s.changed > 0) : allSets;
  const askedSet = params.get('set');
  const set = (askedSet && allSets.some((s) => s.id === askedSet) ? askedSet : undefined) ?? (allSets.find((s) => s.changed > 0) ?? sets[0] ?? allSets[0])?.id;
  place.current = { system, set, record: system === place.current.system && set === place.current.set ? place.current.record : undefined };

  const q = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...p, view: view === 'start' ? 'start' : undefined })) if (v) u.set(k, v);
    const s = u.toString();
    return `/companies/${company.id}/inside${s ? `?${s}` : ''}`;
  };
  const setView = (v: 'now' | 'start') => {
    const next = new URLSearchParams(params);
    if (v === 'start') next.set('view', 'start');
    else next.delete('view');
    keep();
    setParams(next, { replace: true });
  };

  return (
    <Columns className="tabs-inside-cols">
      {systems.length > 0 && system && (
        <div className="tabs-inside-picks">
          <div className="field-group">
            <label htmlFor="inside-system" className="label-filter">
              System
            </label>
            <Select id="inside-system" value={system} onChange={(e) => navigate(q({ system: e.target.value }))}>
              {(systems.includes(system) ? systems : [system, ...systems]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          {set && (
            <div className="field-group">
              <label htmlFor="inside-set" className="label-filter">
                Record set
              </label>
              <Select id="inside-set" value={set} onChange={(e) => navigate(q({ system, set: e.target.value }))}>
                {(sets.some((s) => s.id === set) ? sets : allSets).map((s) => (
                  <option key={s.id} value={s.id}>
                    {bothNamesText(s.id, 'set')}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      )}
      <NavColumn>
        <Card nav as="nav" aria-label="Systems" title="Systems">
          {systems.length ? (
            <NavList mono>
              {systems.map((s) => (
                <NavItem key={s} to={q({ system: s })} current={s === system}>
                  {s}
                </NavItem>
              ))}
            </NavList>
          ) : (
            <p className="tabs-empty">{onlyChanged ? 'No record changed' : NO_DATA}</p>
          )}
        </Card>
        {system && (
          <Card nav as="nav" aria-label={`Record sets of ${system}`} title={`Record sets of ${system}`}>
            {sets.length ? (
              <NavList className="tabs-nav-sets">
                {sets.map((s) => (
                  <NavItem key={s.id} to={q({ system, set: s.id })} current={s.id === set}>
                    <BothNames raw={s.id} kind="set" />
                  </NavItem>
                ))}
              </NavList>
            ) : (
              <p className="tabs-empty">{onlyChanged ? 'No record changed' : NO_DATA}</p>
            )}
          </Card>
        )}
      </NavColumn>
      <MainColumn>
        {/* An address that names a system or a record set this company does not hold says so, then shows the nearest. */}
        {asked && !order.includes(asked) && (
          <p className="note" role="status">
            This company has no system {asked}. Showing {system ?? 'nothing'} instead.
          </p>
        )}
        {!(asked && !order.includes(asked)) && askedSet && !allSets.some((s) => s.id === askedSet) && (
          <p className="note" role="status">
            {system} has no record set {askedSet}. Showing {set ? plainName(set, 'set') : 'nothing'} instead.
          </p>
        )}
        <div className="tabs-view-bar">
          <div role="group" aria-label="Which data to show" className="tabs-toggle">
            <button type="button" aria-pressed={view === 'now'} onClick={() => setView('now')}>
              As it is now
            </button>
            <button type="button" aria-pressed={view === 'start'} onClick={() => setView('start')}>
              Starting data
            </button>
          </div>
          <div className="tabs-only">
            <label>
              <input type="checkbox" className="check" name="only-changed" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
              Only what changed since the last reset
            </label>
            <Chip kind={ov.changed > 0 ? 'gold' : 'grey'}>{changedLabel(ov.changed)}</Chip>
          </div>
        </div>
        {system && set ? (
          <SetPanel key={`${system}/${set}/${view}/${tick}`} system={system} set={set} view={view} onlyChanged={onlyChanged} askedRecord={params.get('record')} sayMissing={!(asked && !order.includes(asked)) && !(askedSet && !allSets.some((s) => s.id === askedSet))} q={q} place={place} />
        ) : (
          <Card>
            <p className="tabs-empty">{onlyChanged ? 'No record changed' : NO_DATA}</p>
          </Card>
        )}
        {source}
      </MainColumn>
    </Columns>
  );
}

function SetPanel({
  system,
  set,
  view,
  onlyChanged,
  askedRecord,
  sayMissing,
  q,
  place,
}: {
  system: string;
  set: string;
  view: 'now' | 'start';
  onlyChanged: boolean;
  askedRecord: string | null;
  /** False when the address already named a system or set that is not there (that note says enough). */
  sayMissing: boolean;
  q: (p: Record<string, string | undefined>) => string;
  place: MutableRefObject<Place>;
}) {
  const { company } = useCompany();
  const base = `/companies/${encodeURIComponent(company.id)}/records/${encodeURIComponent(system)}/${encodeURIComponent(set)}`;
  const load = useLoad(() => api.get<RecordSetAnswer>(`${base}${view === 'start' ? '?view=start' : ''}`), [base, view]);
  const setName = plainName(set, 'set');
  return (
    <Loaded state={load}>
      {({ set: data, changes }) => {
        const ids = data.records.map((r) => String(r[data.idField]));
        const changedIds = new Set(changes.map((c) => c.recordId));
        const shownIds = onlyChanged ? ids.filter((i) => changedIds.has(i)) : ids;
        const record = (askedRecord && ids.includes(askedRecord) ? askedRecord : undefined) ?? shownIds.find((i) => changedIds.has(i)) ?? shownIds[0];
        if (place.current.system === system && place.current.set === set) place.current.record = record;
        return (
          <>
            {sayMissing && askedRecord && !ids.includes(askedRecord) && (
              <p className="note" role="status">
                There is no record {askedRecord} in {setName}. Showing {record === set ? setName : (record ?? 'nothing')} instead.
              </p>
            )}
            {shownIds.length > 1 && (
              <p className="tabs-ids">
                <span>Records in {setName}:</span>
                {shownIds.map((i) => (
                  <Link key={i} to={q({ system, set, record: i })} aria-current={i === record ? 'true' : undefined}>
                    {i}
                  </Link>
                ))}
              </p>
            )}
            {record ? (
              <RecordView key={record} base={base} system={system} set={set} recordId={record} view={view} idField={data.idField} />
            ) : (
              <article className="card tabs-record">
                <div className="tabs-record-head">
                  <SetLabel system={system} set={set} />
                  <p className="tabs-empty">{onlyChanged ? 'No record changed' : NO_DATA}</p>
                </div>
              </article>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

/** The small label over a record: "servicing · Brokers", then the set's raw name in its own letters, to copy from here. */
function SetLabel({ system, set }: { system: string; set: string }) {
  return (
    <div className="step-label">
      {system} · <BothNames raw={set} kind="set" />
    </div>
  );
}

function RecordView({ base, system, set, recordId, view, idField }: { base: string; system: string; set: string; recordId: string; view: 'now' | 'start'; idField: string }) {
  const load = useLoad(() => api.get<RecordAnswer & RecordExtras>(`${base}/${encodeURIComponent(recordId)}`), [base, recordId]);
  return (
    <Loaded state={load}>
      {(ans) => {
        const rec: CompanyRecord | null = view === 'start' ? ans.start : ans.now;
        const eyebrow = <SetLabel system={system} set={set} />;
        if (!rec)
          return (
            <article className="card tabs-record">
              <div className="tabs-record-head">
                {eyebrow}
                <p className="small">{view === 'start' ? 'This record is not in the starting data.' : 'This record is not in the records now.'}</p>
              </div>
            </article>
          );
        const name = typeof rec.name === 'string' ? rec.name : undefined;
        const shownId = String(rec[idField] ?? recordId);
        const fields = Object.entries(rec).filter(([k, v]) => !(Array.isArray(v) && (isRows(v) || k in ans.arrayColumns)));
        const arrays = Object.entries(rec).filter(([k, v]) => Array.isArray(v) && (isRows(v) || k in ans.arrayColumns)) as [string, Record<string, unknown>[]][];
        return (
          <article className="card tabs-record">
            <div className="tabs-record-head">
              {eyebrow}
              <h2 className="tabs-record-h2">
                {/* A set that is one record has the set's own name as its id: the heading is then the plain set name. */}
                {shownId === set ? <span className="tabs-record-name">{plainName(set, 'set')}</span> : <span className="tabs-record-id">{shownId}</span>}
                {name && <span className="tabs-record-name">{name}</span>}
              </h2>
            </div>
            <Table minWidth={480} head={[{ label: 'Field', width: '42%' }, { label: 'Value', width: '58%' }]}>
              {fields.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row" className="tabs-field">
                    <BothNames raw={k} breakable />
                  </th>
                  <td>
                    <Value v={v} />
                  </td>
                </tr>
              ))}
            </Table>
            {ans.related.map((t) => (
              <section key={t.title} className="tabs-sub">
                <h3 className="h3">{t.title}</h3>
                <SubTable title={t.title} columns={t.columns} rows={t.rows} />
                {t.note && <p className="tabs-sub-note">{t.note}</p>}
              </section>
            ))}
            {arrays.map(([k, items]) => {
              const startItems = (ans.start?.[k] as Record<string, unknown>[] | undefined) ?? [];
              const added = view === 'now' ? items.filter((x) => !startItems.some((y) => same(x, y))) : [];
              const columns = ans.arrayColumns[k] ?? [...new Set(items.flatMap((x) => Object.keys(x)))];
              const title = ans.arrayTitles[k] ?? plainName(k);
              return (
                <section key={k} className="tabs-sub">
                  <div className="tabs-sub-head">
                    <h3 className="h3">{title}</h3>
                    {rawAddsSomething(k, title) && <RawName raw={k} />}
                    {added.length > 0 && <Chip kind="gold">{ans.change?.runId === null ? 'Changed outside a run' : 'Changed in a run'}</Chip>}
                    {added.length > 0 && ans.change?.runId && ans.change.caseId && <Link to={`/runs/${encodeURIComponent(ans.change.runId)}/cases/${encodeURIComponent(ans.change.caseId)}`}>See the proof</Link>}
                  </div>
                  <SubTable title={title} columns={columns} rows={items.map((x) => columns.map((c) => x[c]))} changed={items.map((x) => added.includes(x))} />
                  {startItems.length === 0 && ans.beforeRun[k] && <p className="tabs-sub-before">{ans.beforeRun[k]}</p>}
                </section>
              );
            })}
          </article>
        );
      }}
    </Loaded>
  );
}

function SubTable({ title, columns, rows, changed }: { title: string; columns: string[]; rows: unknown[][]; changed?: boolean[] }) {
  const w = WIDTHS[title];
  return (
    <Table minWidth={w?.min} head={columns.map((c, i) => ({ label: <ColumnName raw={c} />, width: w?.widths[i], key: c }))}>
      {rows.map((r, i) => (
        <tr key={i} className={changed?.[i] ? 'changed' : undefined}>
          {r.map((v, j) => (
            <Fragment key={j}>
              <td className={typeof v === 'string' && looksLikeId(v) ? 'mono' : undefined}>
                <Value v={v} />
              </td>
            </Fragment>
          ))}
        </tr>
      ))}
    </Table>
  );
}
