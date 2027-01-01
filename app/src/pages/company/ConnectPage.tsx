// Builder A2. Route /companies/:id/connect (screens 2 and 14 as one page), inside the company frame.
// ?system=<system>&door=<product id or plain> chooses that system and door on arrival (screens 13 and 16 link here).
// A company whose systems have named doors (Tarnwell Group) shows the parts of screen 14: "Choose the system",
// "Choose its door" with the Proposal line, the address of the door, and "What does not change".
// With no system chosen (journey gap C of _cross.json, Q13: one address block per chosen system) step 3 shows no
// address and no snippet but the line "Choose a system first.", and the side column keeps its card with the line
// "Choose a system to see its tools.". A choice never disables the fieldset while it saves, so focus stays on the
// box or the door the user moved; a change made while a save is in flight is ignored (useAction).
// A named door this demo build holds no data for (In the shape of Intercom) can be chosen, but step 3 then gives no
// address, Copy or snippet entry for it: its block says "This demo build holds no data for it yet.", as its tile does.
// A company that runs for real is asked again every 2 seconds, so a call shows soon after it was received.
import { Fragment, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Connection, ConnectionChange, ConnectSystem, ToolsAnswer } from '../../../shared/types';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import { useCompany } from '../../company/CompanyFrame';
import {
  ActionError,
  Button,
  ButtonLink,
  Card,
  CheckTile,
  Columns,
  CopyButton,
  EmptyState,
  Input,
  Loaded,
  MainColumn,
  ProposalLine,
  SideColumn,
  Table,
  Verdict,
} from '../../components/ui';
import { REAL_POLL_MS, useHosted } from '../../components/real';
import { useKeepPlace } from '../../components/tabs/useKeepPlace';

const MASK = '••••••••••••••••••••••••';

export default function ConnectPage() {
  const hosted = useHosted();
  const { company } = useCompany();
  const id = company.id;
  const load = useLoad(() => api.get<Connection>(`/companies/${encodeURIComponent(id)}/connection`), [id], { poll: () => (company.real ? REAL_POLL_MS : false) });
  const save = useAction((body: ConnectionChange) => api.put<Connection>(`/companies/${encodeURIComponent(id)}/connection`, body));
  const [params, setParams] = useSearchParams();
  const keep = useKeepPlace();
  const applied = useRef(false);

  // ?system=&door= from screens 13 and 16: choose that system and door once, then leave the address plain.
  useEffect(() => {
    const conn = load.data;
    const system = params.get('system');
    if (!conn || applied.current || !system) return;
    applied.current = true;
    const s = conn.systems.find((x) => x.id === system);
    if (!s) return;
    const door = params.get('door') ?? undefined;
    const wantDoor = door && s.doors.some((d) => d.id === door) ? door : undefined;
    if (conn.chosen.includes(system) && (!wantDoor || conn.doors[system] === wantDoor)) return;
    const systems = conn.chosen.includes(system) ? conn.chosen : [...conn.chosen, system];
    void save.run({ systems, doors: wantDoor ? { [system]: wantDoor } : undefined }).then((r) => r && load.setData(r));
  }, [load.data, params]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <section className="tabs-head">
        <h1 className="h1">{hosted ? 'How your own agent connects' : 'Connect your own agent'}</h1>
        <p className="intro">
          {hosted
            ? 'Any framework, any model. Your agent runs where you built it. In this preview the steps are shown with an example: your agent cannot reach a company here yet.'
            : 'Any framework, any model. Your agent runs where you built it. Sicaya sees only the calls your agent makes and the replies it gives.'}
        </p>
      </section>
      <Loaded state={load}>
        {(conn) => (
          <ConnectBody
            conn={conn}
            busy={save.busy}
            error={save.error}
            change={async (body) => {
              const r = await save.run(body);
              if (r) {
                load.setData(r);
                if (params.get('system')) {
                  keep();
                  setParams({}, { replace: true });
                }
              }
            }}
          />
        )}
      </Loaded>
    </>
  );
}

function ConnectBody({ conn, busy, error, change }: { conn: Connection; busy: boolean; error: { message: string } | undefined; change: (b: ConnectionChange) => void }) {
  const { company } = useCompany();
  const hosted = useHosted();
  const [shown, setShown] = useState(false);
  const chosen = conn.systems.filter((s) => conn.chosen.includes(s.id));
  const doorOf = (s: ConnectSystem) => s.doors.find((d) => d.id === (conn.doors[s.id] ?? 'plain')) ?? s.doors[0];
  const withDoors = chosen.filter((s) => s.doors.length > 1);
  const noData = (s: ConnectSystem) => {
    const d = doorOf(s);
    return d.id !== 'plain' && d.description === null;
  };
  const reachable = chosen.filter((s) => !noData(s));
  const allNamed = chosen.length > 0 && chosen.every((s) => doorOf(s).id !== 'plain');
  const tools = chosen.reduce((n, s) => n + (s.tools ?? 0), 0);
  let step = 0;
  const next = () => `Step ${++step}`;

  const toggle = (sys: string, on: boolean) => {
    const systems = conn.systems.map((s) => s.id).filter((x) => (x === sys ? on : conn.chosen.includes(x)));
    change({ systems });
  };

  const snippet = JSON.stringify(
    {
      mcpServers: Object.fromEntries(
        reachable.map((s) => {
          const d = doorOf(s);
          return [d.id === 'plain' ? `${company.id}-${s.id}` : `${company.id}-${s.id}-${d.id}`, { url: d.mcp, headers: { [conn.keyHeader]: '<your key>' } }];
        }),
      ),
    },
    null,
    2,
  );

  return (
    <Columns>
      <MainColumn>
        <Card step={next()} title={conn.named ? 'Choose the system' : 'Choose the systems it may reach'}>
          {conn.systems.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              <fieldset className="fieldset" aria-busy={busy || undefined}>
                <legend className="sr">{conn.named ? 'System your agent may reach' : 'Systems your agent may reach'}</legend>
                <div className="tabs-sys-grid">
                  {conn.systems.map((s) => (
                    <CheckTile key={s.id} name="sys" value={s.id} label={s.id} checked={conn.chosen.includes(s.id)} onChange={(on) => toggle(s.id, on)} />
                  ))}
                </div>
              </fieldset>
              <p className="tabs-line">
                {conn.named ? `${chosen.length} of ${conn.systems.length} chosen` : `${chosen.length} of ${conn.systems.length} chosen, ${tools} tools`}
              </p>
            </>
          )}
          <ActionError error={error} />
        </Card>

        {withDoors.length > 0 && (
          <Card step={next()} title="Choose its door">
            {withDoors.map((s) => (
              <fieldset key={s.id} className="fieldset" aria-busy={busy || undefined}>
                <legend className={withDoors.length > 1 ? 'tabs-door-legend mono' : 'sr'}>{withDoors.length > 1 ? s.id : `Door of the ${s.id} system`}</legend>
                {withDoors.length > 1 && <span className="sr">Door of the {s.id} system</span>}
                <div className="tabs-doors">
                  {s.doors.map((d) => {
                    const on = doorOf(s).id === d.id;
                    return (
                      <label key={d.id} className={`tabs-door${on ? ' selected' : ''}`}>
                        <input type="radio" className="check" name={`door-${s.id}`} value={d.id} checked={on} onChange={() => change({ systems: conn.chosen, doors: { [s.id]: d.id } })} />
                        <span className="tabs-door-text">
                          <span className="tabs-door-title">{d.title}</span>
                          {d.description ? <span className="tabs-door-desc">{d.description}</span> : <span className="tabs-door-line">This demo build holds no data for it yet.</span>}
                          {d.toolsLine && <span className="tabs-door-line">{d.toolsLine}</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <ProposalLine>Which system answers as which product is a proposal.</ProposalLine>
          </Card>
        )}

        <Card step={next()} title="Give your agent the address and the key">
          {/* A hosted copy: said before the addresses, not under them, so nobody points an agent at an address that
              reaches nothing. */}
          {hosted && (
            <p className="tabs-hosted-note" role="note">
              <strong>Your agent cannot reach a company in this preview yet.</strong> The addresses and the key below are an example of what a company gives you
              when it runs on your own computer. To test your own agent today, run Sicaya on your own computer:{' '}
              <a href="https://github.com/katonic-dev/sicaya" target="_blank" rel="noreferrer">
                github.com/katonic-dev/sicaya
              </a>
              .
            </p>
          )}
          {chosen.length === 0 && <p className="tabs-note-14">Choose a system first.</p>}
          {chosen.map((s) => {
            const d = doorOf(s);
            const suffix = reachable.indexOf(s) <= 0 ? '' : `-${s.id}`;
            const named = d.id !== 'plain';
            return (
              <Fragment key={s.id}>
                {chosen.length > 1 && <div className="tabs-block-label">{s.id}</div>}
                {noData(s) ? (
                  <p className="tabs-note-14">This demo build holds no data for it yet.</p>
                ) : (
                  <>
                    <div className="field-group">
                      <label htmlFor={`mcp-address${suffix}`} className="label-form">
                        {hosted ? 'MCP address (example)' : 'MCP address'}
                      </label>
                      <div className="copy-row">
                        <Input id={`mcp-address${suffix}`} className="tabs-addr" type="text" mono readOnly value={d.mcp} aria-describedby={named ? `mcp-address-note${suffix}` : undefined} />
                        <CopyButton text={d.mcp} />
                      </div>
                      {named && (
                        <span id={`mcp-address-note${suffix}`} className="note">
                          The form of this address is a proposal.
                        </span>
                      )}
                    </div>
                    {!named && (
                      <div className="field-group">
                        <label htmlFor={`openapi-doc${suffix}`} className="label-form">
                          {hosted ? 'OpenAPI document (example)' : 'OpenAPI document'}
                        </label>
                        <div className="copy-row">
                          <Input id={`openapi-doc${suffix}`} className="tabs-addr" type="text" mono readOnly value={d.openapi ?? ''} />
                          <CopyButton text={d.openapi ?? ''} />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Fragment>
            );
          })}
          <div className="field-group">
            <label htmlFor="api-key" className="tabs-key-label">
              Key{' '}
              <span>
                sent in the header <span className="mono">{conn.keyHeader}</span>
              </span>
            </label>
            <div className="copy-row">
              <Input id="api-key" type="text" mono readOnly value={shown ? conn.key : MASK} className={shown ? 'tabs-addr' : 'tabs-addr tabs-key-input'} />
              <Button onClick={() => setShown((v) => !v)} aria-pressed={shown}>
                {shown ? 'Hide' : 'Show'}
              </Button>
              <CopyButton text={conn.key} />
            </div>
          </div>
          {reachable.length > 0 && !hosted && <p className="tabs-note-14">Addresses shown are for a company running on this laptop.</p>}
          {!allNamed && reachable.length > 0 && (
            <>
              <div className="tabs-snippet-head">
                <div className="step-label">Snippet for an MCP client</div>
                <CopyButton text={snippet} />
              </div>
              <pre className="tabs-snippet">{snippet}</pre>
            </>
          )}
        </Card>

        {!allNamed && (
          <Card step={next()} title="Check the connection">
            <div className="tabs-check">
              <div className="tabs-check-main">
                {conn.calls.rows.length > 0 ? (
                  <>
                    <div className="tabs-check-row">
                      <Verdict pass label="Connected" />
                      {conn.calls.firstAt && <span>First call received at {conn.calls.firstAt}.</span>}
                    </div>
                    {/* Scripted: the calls below come with the build. A company that runs for real shows its own. */}
                    {!company.real && <p className="tabs-note-14">An example of what you see here. No call of your agent has been received.</p>}
                    <Table minWidth={520} head={[{ label: 'Operation', width: '44%' }, { label: 'System', width: '20%' }, { label: 'Door', width: '16%' }, { label: 'Outcome', width: '20%' }]}>
                      {conn.calls.rows.map((r, i) => (
                        <tr key={i}>
                          <td>
                            <span className="mono">{r.operation}</span>
                          </td>
                          <td>{r.system}</td>
                          <td>{r.door}</td>
                          <td>{r.outcome}</td>
                        </tr>
                      ))}
                    </Table>
                  </>
                ) : (
                  <p className="tabs-line">No call received yet.</p>
                )}
              </div>
              <ButtonLink variant="primary" to={`/companies/${company.id}/cases`}>
                Choose cases
              </ButtonLink>
            </div>
          </Card>
        )}
      </MainColumn>
      <SideColumn>
        {chosen.length === 0 && (
          <Card side>
            <p className="small">Choose a system to see its tools.</p>
          </Card>
        )}
        {chosen.map((s) => (
          <ToolsCard key={`${s.id}-${doorOf(s).id}`} system={s} door={doorOf(s).id} />
        ))}
        {withDoors.length > 0 && (
          <Card side title="What does not change">
            <p style={{ margin: 0, fontSize: 14 }}>The data is this company's. Every call and every change is recorded, with the door it came through.</p>
          </Card>
        )}
      </SideColumn>
    </Columns>
  );
}

/** A tool name that may break after each underscore, as screen 14 draws the long Zendesk names. */
function Breakable({ name }: { name: string }) {
  const parts = name.split(/(?<=_)/);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && <wbr />}
        </Fragment>
      ))}
    </>
  );
}

function ToolsCard({ system, door }: { system: ConnectSystem; door: string }) {
  const { company } = useCompany();
  const load = useLoad(
    () => api.get<ToolsAnswer>(`/companies/${encodeURIComponent(company.id)}/tools?system=${encodeURIComponent(system.id)}&door=${encodeURIComponent(door)}`),
    [company.id, system.id, door],
  );
  const named = door !== 'plain';
  const count = load.data?.tools.length ?? system.tools;
  return (
    <Card side title={named ? 'The tools your agent sees through this door' : count ? `The ${count} tools of ${system.id}` : `The tools of ${system.id}`}>
      <Loaded state={load}>
        {({ tools, note }) =>
          tools.length === 0 ? (
            <p className="tabs-empty">This demo build holds no data for it yet.</p>
          ) : (
            <>
              {named ? note && <p className="small">{note}</p> : <p className="card-intro">What your agent sees on the {system.id} system's MCP address.</p>}
              <ul className={named ? 'tabs-tools tabs-tools-named' : 'tabs-tools'}>
                {tools.map((t) => (
                  <li key={t}>{named ? <Breakable name={t} /> : t}</li>
                ))}
              </ul>
            </>
          )
        }
      </Loaded>
    </Card>
  );
}
