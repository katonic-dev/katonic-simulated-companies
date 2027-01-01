// Builder A1. The sections of the Overview (screens 1 and 13). A company with named doors (namedDoors not empty)
// shows the parts of screen 13: the systems with "Also answers as", the Proposal line and "Two doors on one system".
// Every other company shows those of screen 1: "Two ways to test", the systems with "Doors", "Where it runs".
import { Link } from 'react-router-dom';
import type { Company, CompanySystem, Product } from '../../../shared/types';
import { ActionLink, Card, Chip, EmptyState, Table, Tag, useNotInDemo } from '../ui';
import { templatesHref } from './CompanyActions';
import { useHosted } from '../real';

/** Screen 1 draws these links as items of their card's column, so their target is the card's full width. */
const STRETCH = { alignSelf: 'stretch' } as const;

const systemsTitle = (n: number) => `The ${n} ${n === 1 ? 'system' : 'systems'}`;

export function TwoWaysToTest({ company }: { company: Company }) {
  const templates = (company.packs ?? []).reduce((n, p) => n + p.count, 0);
  // A hosted copy: an agent cannot reach a company there yet, so the card does not invite to connect one.
  const hosted = useHosted();
  return (
    <section className="company-two-ways" aria-labelledby="two-ways">
      <h2 className="h2" id="two-ways">
        Two ways to test
      </h2>
      <div className="company-way-row">
        <div className="company-way">
          <h3 className="h3">Your own agent</h3>
          <p>
            {hosted
              ? 'Any agent, on any framework, with any model. It connects through MCP or OpenAPI. In this preview you see how; to test your own agent, run Sicaya on your own computer.'
              : 'Any agent, on any framework, with any model. It connects through MCP or OpenAPI.'}
          </p>
          <ActionLink to={`/companies/${company.id}/connect`} style={STRETCH}>
            {hosted ? 'See how an agent connects' : 'Connect your agent'}
          </ActionLink>
        </div>
        <div className="company-way">
          <h3 className="h3">A template</h3>
          <p>Run a ready-made agent as it is, see what a passing run looks like, then change it.</p>
          <ActionLink to={templatesHref(company)} style={STRETCH}>{`See the ${templates} templates`}</ActionLink>
        </div>
      </div>
    </section>
  );
}

export function PlainSystems({ systems }: { systems: CompanySystem[] }) {
  return (
    <Card title={systemsTitle(systems.length)} intro="Each system has its own MCP address and its own OpenAPI document." className="company-systems company-systems-plain">
      {systems.length === 0 ? (
        <EmptyState />
      ) : (
        <Table
          minWidth={680}
          head={[
            { label: 'System', width: '17%' },
            { label: 'What it holds', width: '53%' },
            { label: 'Operations', width: '13%', n: true },
            { label: 'Doors', width: '17%' },
          ]}
        >
          {systems.map((s) => (
            <tr key={s.id}>
              <th scope="row" className="row-mono">
                {s.id}
              </th>
              <td>{s.holds}</td>
              <td className="n">{s.operations.toLocaleString('en-GB')}</td>
              <td>{s.doors.join(', ')}</td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}

export function WhereItRuns() {
  const [note, show] = useNotInDemo();
  return (
    <Card title="Where it runs" className="company-where">
      <p className="company-text">On your laptop, hosted (coming soon), or on Katonic in your infrastructure. The company is the same wherever it runs.</p>
      <a
        href="#"
        className="action-link"
        onClick={(e) => {
          e.preventDefault();
          show();
        }}
      >
        Deploy on Katonic
      </a>
      {note}
    </Card>
  );
}

export function NamedSystems({ company, systems, products, total }: { company: Company; systems: CompanySystem[]; products: Map<string, Product>; total: number }) {
  const doors = new Map((company.namedDoors ?? []).map((d) => [d.system, d.products]));
  return (
    <Card
      title={systemsTitle(systems.length)}
      intro="A named system is a second door on a system the company already holds, on this company's data. Shown here are the products whose kind of records this company holds today."
      className="company-systems"
    >
      {systems.length === 0 ? (
        <EmptyState />
      ) : (
        <Table
          minWidth={760}
          head={[
            { label: 'System', width: '14%' },
            { label: 'What it holds', width: '50%' },
            { label: 'Operations', width: '12%', n: true },
            { label: 'Also answers as', width: '24%' },
          ]}
        >
          {systems.map((s) => {
            const named = doors.get(s.id) ?? [];
            return (
              <tr key={s.id}>
                <th scope="row" className="row-mono">
                  {named.length ? (
                    <Link to={`/companies/${company.id}/connect?system=${encodeURIComponent(s.id)}&door=${encodeURIComponent(named[0])}`} className="company-system-link">
                      {s.id}
                    </Link>
                  ) : (
                    s.id
                  )}
                </th>
                <td>{s.holds}</td>
                <td className="n">{s.operations.toLocaleString('en-GB')}</td>
                <td>
                  {named.length > 0 && (
                    <span className="company-tags">
                      {named.map((p) => (
                        <Tag key={p}>{products.get(p)?.name ?? p}</Tag>
                      ))}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <p className="proposal-line">
        <Chip kind="proposal" />
        <span>Which system answers as which product is a proposal. No named door is built.</span>
        <Link to="/named-systems" className="action-link">{`All ${total} products`}</Link>
      </p>
    </Card>
  );
}

export function TwoDoors() {
  return (
    <Card title="Two doors on one system">
      <div className="company-door-row">
        <div className="company-door">
          <h3 className="h3">Plain door</h3>
          <p>The system's own tools, through MCP and OpenAPI.</p>
        </div>
        <div className="company-door">
          <h3 className="h3">Named door</h3>
          <p>The product's tools, through MCP.</p>
        </div>
      </div>
      <p className="company-text company-strong">Both doors reach the same data, and the company records every call with the door it came through.</p>
    </Card>
  );
}
