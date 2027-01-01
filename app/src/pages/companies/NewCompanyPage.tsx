// Builder C1. Route /companies/new (screen 12): a company of your own, saved by POST /api/companies.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import {
  ActionError,
  Breadcrumb,
  Button,
  Card,
  Checkbox,
  Chip,
  Columns,
  Input,
  Loaded,
  MainColumn,
  PageHead,
  Select,
  SideColumn,
  useNotInDemo,
  usePageTitle,
} from '../../components/ui';
import { count, SideItem } from '../../components/named/parts';
import { useHosted } from '../../components/real';
import type { Company, NewCompanyOptions, NewCompanyRequest, SettingField } from '../../../shared/types';

type StartFrom = NewCompanyOptions['companies'][number];
interface Pair {
  system: string;
  product: string;
}

const DAYS_ERROR = 'Give the days to the final response as a whole number of at least 1.';
/** The most days the form takes, as the back end (server/routes/new-company.ts). */
const DAYS_MAX = 999;
const DAYS_MAX_ERROR = `Give the days to the final response as a whole number of at most ${DAYS_MAX}.`;
const DATE_ERROR = 'Write the company date as year-month-day, for example 2026-11-26.';
const NAME_ERROR = 'Give the company a name.';
/** The longest name the back end takes. */
const NAME_MAX = 120;

/** The error of the days field, or undefined when it holds a whole number from 1 to DAYS_MAX (leading zeros allowed). */
function daysProblem(v: string): string | undefined {
  const t = v.trim();
  if (!/^\d+$/.test(t) || Number(t) < 1) return DAYS_ERROR;
  if (Number(t) > DAYS_MAX) return DAYS_MAX_ERROR;
  return undefined;
}

/** The company date (INSURER_TODAY) is empty (today) or a real date written year-month-day, as the back end checks it. */
function dateOk(v: string): boolean {
  const t = v.trim();
  if (!t) return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export default function NewCompanyPage() {
  usePageTitle('A company of your own');
  const load = useLoad(() => api.get<NewCompanyOptions>('/new-company'), []);
  return (
    <>
      <Breadcrumb items={[{ label: 'Companies', to: '/companies' }, { label: 'A company of your own' }]} />
      <PageHead
        gap={10}
        label="Your company"
        title="A company of your own"
        intro="Start from one of ours and reshape it. Sicaya composes and reshapes. It does not generate a company from a blank page."
      />
      <Loaded state={load}>
        {(data) =>
          data.room === 0 ? (
            // A hosted copy keeps a few companies of their own for each person (server/limits.ts): said before the form, not after it.
            <p className="note" role="status">
              You have {data.most} {data.most === 1 ? 'company' : 'companies'} of your own, the most one person keeps in this preview. <Link to="/companies">Back to Companies</Link>
            </p>
          ) : data.companies.length ? (
            <Form options={data.companies} />
          ) : (
            <p className="note">This demo build holds no data for it yet.</p>
          )
        }
      </Loaded>
    </>
  );
}

const startValues = (c: StartFrom) => Object.fromEntries(c.settings.flatMap((g) => g.fields.map((f) => [f.id, f.value])));
const doorsOf = (c: StartFrom, system: string) => c.secondDoors.find((d) => d.system === system)?.products ?? [];

function Form({ options }: { options: StartFrom[] }) {
  const hosted = useHosted();
  const navigate = useNavigate();
  const [startId, setStartId] = useState(options[0].id);
  const from = options.find((c) => c.id === startId) ?? options[0];
  const [chosen, setChosen] = useState<string[]>(() => from.systems.map((s) => s.id));
  const [values, setValues] = useState<Record<string, string>>(() => startValues(from));
  const [pairs, setPairs] = useState<Pair[]>(() => from.pairs.map((p) => ({ ...p })));
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [daysError, setDaysError] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [casesNote, showCasesNote] = useNotInDemo();
  const [deployNote, showDeployNote] = useNotInDemo();
  const make = useAction((body: NewCompanyRequest) => api.post<{ id: string; company: Company }>('/companies', body));

  const ticked = from.systems.filter((s) => chosen.includes(s.id));
  const allOps = from.systems.reduce((n, s) => n + s.operations, 0);
  const ops = ticked.reduce((n, s) => n + s.operations, 0);
  const key = (p: Pair) => `${p.system} ${p.product}`;
  // The side panel counts the pairs (spec of screen 12: "1 system with a second door", "2 systems with a second door").
  const withDoor = new Set(pairs.filter((p) => p.product && chosen.includes(p.system)).map(key)).size;
  // Every pair a ticked system can still take, in the order of the systems and their products.
  const free = ticked.flatMap((s) => doorsOf(from, s.id).map((d) => ({ system: s.id, product: d.id }))).filter((p) => !pairs.some((x) => key(x) === key(p)));

  // No two pairs hold the same system and product: a pair's selects leave out (disable) what another pair holds.
  const heldByOthers = (i: number) => new Set(pairs.filter((_, j) => j !== i).map(key));
  const productTaken = (i: number, system: string, product: string) => heldByOthers(i).has(key({ system, product }));
  const systemTaken = (i: number, system: string) => {
    const products = doorsOf(from, system);
    if (products.length === 0) return pairs.some((x, j) => j !== i && x.system === system);
    return products.every((d) => productTaken(i, system, d.id));
  };
  // A pair moved to another system takes that system's first product no other pair holds.
  const pairFor = (i: number, system: string): Pair => ({
    system,
    product: doorsOf(from, system).find((d) => !productTaken(i, system, d.id))?.id ?? '',
  });

  const chooseStart = (id: string) => {
    const c = options.find((x) => x.id === id);
    if (!c) return;
    setStartId(id);
    setChosen(c.systems.map((s) => s.id));
    setValues(startValues(c));
    setPairs(c.pairs.map((p) => ({ ...p })));
  };

  const tick = (system: string, on: boolean) => {
    const next = on ? from.systems.map((s) => s.id).filter((id) => id === system || chosen.includes(id)) : chosen.filter((id) => id !== system);
    setChosen(next);
    setFormError(undefined);
    // A system taken out of step 2 leaves step 5 with its pairs; ticked again, its starting pair comes back.
    setPairs((ps) => {
      if (!on) return ps.filter((p) => p.system !== system);
      const back = from.pairs.filter((p) => p.system === system && !ps.some((x) => x.system === p.system && x.product === p.product));
      return [...ps, ...back.map((p) => ({ ...p }))];
    });
  };

  // A new pair takes the first system and product no pair holds yet; with none left, Add another is off.
  const addPair = () => {
    if (free[0]) setPairs((ps) => [...ps, { ...free[0] }]);
  };

  const submit = async () => {
    const trimmed = name.trim();
    const daysField = from.settings.flatMap((g) => g.fields).find((f) => f.kind === 'number');
    const daysWrong = daysField ? daysProblem(values[daysField.id] ?? '') : undefined;
    const dateField = from.settings.flatMap((g) => g.fields).find((f) => f.key === 'INSURER_TODAY');
    const dateWrong = dateField && !dateOk(values[dateField.id] ?? '') ? DATE_ERROR : undefined;
    setNameError(trimmed ? undefined : NAME_ERROR);
    setDaysError(daysWrong);
    setDateError(dateWrong);
    setFormError(chosen.length ? undefined : 'Choose at least one system.');
    if (!trimmed || daysWrong || dateWrong || !chosen.length) {
      // Focus goes to the first field to mend, so its error is in view.
      const first = dateWrong && dateField ? dateField.id : daysWrong && daysField ? daysField.id : !trimmed ? 'company-name' : undefined;
      if (first) document.getElementById(first)?.focus();
      return;
    }
    const settings = Object.fromEntries(from.settings.flatMap((g) => g.fields.map((f) => [f.key, values[f.id] ?? ''])));
    const namedDoors = pairs.filter((p) => p.product && chosen.includes(p.system)).filter((p, i, all) => all.findIndex((x) => x.system === p.system && x.product === p.product) === i);
    const r = await make.run({ name: trimmed, startsFrom: from.id, systems: chosen, settings, namedDoors });
    if (r) navigate(`/companies/${r.id}`);
  };

  const field = (f: SettingField) => {
    const v = values[f.id] ?? '';
    const set = (x: string) => setValues((vs) => ({ ...vs, [f.id]: x }));
    const isDays = f.kind === 'number';
    const isDate = f.key === 'INSURER_TODAY';
    const error = isDays ? daysError : isDate ? dateError : undefined;
    const describedBy = [f.help ? `${f.id}-help` : '', error ? `${f.id}-error` : ''].filter(Boolean).join(' ') || undefined;
    return (
      <div key={f.id} className="field-group">
        <label htmlFor={f.id} className="named-label">
          <span className="label-form">{f.label}</span>
          {/* The setting's own name helps where the company runs on your computer. A hosted copy has no such file to set. */}
          {!hosted && <span className="named-key">{f.key}</span>}
        </label>
        {f.kind === 'select' ? (
          <Select id={f.id} value={v} mono={f.mono} onChange={(e) => set(e.target.value)} aria-describedby={describedBy} style={{ width: '100%' }}>
            {f.options?.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        ) : (
          <Input
            id={f.id}
            type={isDays ? 'number' : 'text'}
            min={f.min}
            max={isDays ? DAYS_MAX : undefined}
            mono={f.mono}
            value={v}
            onChange={(e) => {
              set(e.target.value);
              if (isDays) setDaysError(undefined);
              if (isDate) setDateError(undefined);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            style={{ width: '100%' }}
          />
        )}
        {f.help && (
          <span className="help" id={`${f.id}-help`}>
            {f.help}
          </span>
        )}
        {error && (
          <p className="error-text" role="alert" id={`${f.id}-error`}>
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <Columns>
      <MainColumn>
        <Card step="Step 1" title="Start from a company">
          <div className="field-group">
            <label htmlFor="start-from" className="label-form">
              Company to start from
            </label>
            <Select id="start-from" value={startId} onChange={(e) => chooseStart(e.target.value)} style={{ width: '100%' }}>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          <p className="named-line">
            {count(from.systems.length, 'system', 'systems')}, {count(allOps, 'operation', 'operations')}
          </p>
        </Card>

        <Card step="Step 2" title="Choose its systems">
          <fieldset className="fieldset">
            <legend className="sr">Systems of your company</legend>
            <div className="named-tiles">
              {from.systems.map((s) => (
                <label key={s.id} className="tile named-tile">
                  <Checkbox name="sys" value={s.id} checked={chosen.includes(s.id)} onChange={(e) => tick(s.id, e.target.checked)} />
                  {s.id}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="named-line">
            {ticked.length} of {from.systems.length} chosen, {count(ops, 'operation', 'operations')}
          </p>
        </Card>

        <Card step="Step 3" title="Reshape it" intro="Only the settings the company reads today. A field left as it is keeps its value.">
          {from.settings.length === 0 && <p className="note">This company has no settings to change yet.</p>}
          {from.settings.map((g, gi) => {
            const set = (
              <fieldset key={g.legend} className="named-fieldset">
                {g.key ? (
                  <legend className="legend">
                    <span className="named-legend">
                      <span className="h3">{g.legend}</span>
                      {!hosted && <span className="named-key">{g.key}</span>}
                    </span>
                  </legend>
                ) : (
                  <legend className="h3 legend">{g.legend}</legend>
                )}
                <div className="named-grid">{g.fields.map(field)}</div>
                {g.more && <p className="named-muted">{g.more}</p>}
                {g.panel && (
                  <div className="named-key-panel">
                    <span className="label-form">{g.panel.label}</span>
                    {!hosted && <span className="named-key">{g.panel.key}</span>}
                    <span style={{ fontSize: 14 }}>{g.panel.text}</span>
                  </div>
                )}
              </fieldset>
            );
            return gi === 0 ? (
              set
            ) : (
              <div key={g.legend} className="named-fieldset-next">
                {set}
              </div>
            );
          })}
        </Card>

        <Card step="Step 4" title="Add your own cases">
          <p className="named-body">
            A cases file names the starting states, then the cases. Each case holds what is sent to the agent (<span className="mono">input</span>), the starting state it needs (
            <span className="mono">given</span>) and the checks that mark the run (<span className="mono">checks</span>).
          </p>
          <div className="named-row">
            <Button onClick={showCasesNote}>Add a cases file</Button>
            <span className="named-line">0 cases of your own</span>
            {casesNote}
          </div>
        </Card>

        <Card step="Step 5" title="Named systems">
          <p className="named-body">Give a system a second door, in the shape of a product your agents already know.</p>
          {/* One grid for every pair, so the selects of every row line up at the drawn width: the first row holds
              Add another and All 66 products (as drawn), an added row a small Remove in the same column. */}
          {pairs.length > 0 && (
            <div className="named-pairs">
              {pairs.map((p, i) => {
                const shapes = doorsOf(from, p.system);
                const sid = i === 0 ? 'named-system' : `named-system-${i + 1}`;
                const pid = i === 0 ? 'named-shape' : `named-shape-${i + 1}`;
                return (
                  <div key={i} className="named-pair named-pair-row">
                    <div className="field-group" style={{ flex: '1 1 200px' }}>
                      <label htmlFor={sid} className="label-form">
                        System
                      </label>
                      <Select
                        id={sid}
                        mono
                        value={p.system}
                        onChange={(e) => {
                          const next = pairFor(i, e.target.value);
                          setPairs((ps) => ps.map((x, j) => (j === i ? next : x)));
                        }}
                        style={{ width: '100%' }}
                      >
                        {ticked.map((s) => (
                          <option key={s.id} disabled={s.id !== p.system && systemTaken(i, s.id)}>
                            {s.id}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="field-group" style={{ flex: '1 1 200px' }}>
                      <label htmlFor={pid} className="label-form">
                        Answers as
                      </label>
                      {shapes.length ? (
                        <Select
                          id={pid}
                          value={p.product}
                          onChange={(e) => {
                            const product = e.target.value;
                            setPairs((ps) => ps.map((x, j) => (j === i ? { ...x, product } : x)));
                          }}
                          style={{ width: '100%' }}
                        >
                          {shapes.map((s) => (
                            <option key={s.id} value={s.id} disabled={s.id !== p.product && productTaken(i, p.system, s.id)}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <p className="note named-no-shape" id={pid}>
                          This demo build holds no data for it yet.
                        </p>
                      )}
                    </div>
                    {i === 0 ? (
                      <>
                        <Button onClick={addPair} disabled={free.length === 0}>
                          Add another
                        </Button>
                        <Link to="/named-systems" className="named-all-products">
                          All 66 products
                        </Link>
                      </>
                    ) : (
                      <Button
                        variant="small"
                        className="named-pair-remove"
                        aria-label={`Remove pair ${i + 1}`}
                        onClick={() => setPairs((ps) => ps.filter((_, j) => j !== i))}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {pairs.length === 0 && (
            <div className="named-pair">
              <Button onClick={addPair} disabled={free.length === 0}>
                Add another
              </Button>
              <Link to="/named-systems" className="named-all-products">
                All 66 products
              </Link>
            </div>
          )}
        </Card>

        <Card step="Step 6" title="Make it">
          {/* A form, so Enter in the name field makes the company too. */}
          <form
            className="named-pair"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!make.busy) void submit();
            }}
          >
            <div className="field-group" style={{ flex: '1 1 320px' }}>
              <label htmlFor="company-name" className="label-form">
                Name in your list of companies
              </label>
              <Input
                id="company-name"
                type="text"
                maxLength={NAME_MAX}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(undefined);
                }}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? 'company-name-error' : undefined}
                style={{ width: '100%' }}
              />
            </div>
            <Button variant="primary" type="submit" disabled={make.busy}>
              Make the company
            </Button>
          </form>
          {nameError && (
            <p className="error-text" role="alert" id="company-name-error">
              {nameError}
            </p>
          )}
          {formError && (
            <p className="error-text" role="alert">
              {formError}
            </p>
          )}
          <ActionError error={make.error} />
          <div className="named-editions">
            <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>A company made in one edition runs unchanged in the others.</p>
            <ul className="list" style={{ fontSize: 14 }}>
              <li>Open source: on your laptop or your infrastructure.</li>
              <li>Sicaya, hosted (coming soon).</li>
              <li>Katonic, in your infrastructure.</li>
            </ul>
          </div>
          <div className="named-row">
            <Button onClick={showDeployNote}>Deploy on Katonic</Button>
            {deployNote}
          </div>
        </Card>
      </MainColumn>

      <SideColumn>
        <Card side title="Your company so far">
          <span style={{ alignSelf: 'flex-start' }}>
            <Chip kind="simulated" large />
          </span>
          <ul className="named-side">
            <SideItem label="Starts from">{from.label}</SideItem>
            <SideItem label="Systems">{count(ticked.length, 'system', 'systems')}</SideItem>
            <SideItem label="Operations">{count(ops, 'operation', 'operations')}</SideItem>
            <SideItem label="Doors">{from.doorsLine}</SideItem>
            <SideItem label="Named systems">{count(withDoor, 'system with a second door', 'systems with a second door')}</SideItem>
            <SideItem label="Cases">0 cases of your own</SideItem>
          </ul>
          <p className="named-muted">It is simulated. It holds no real records.</p>
        </Card>
      </SideColumn>
    </Columns>
  );
}
