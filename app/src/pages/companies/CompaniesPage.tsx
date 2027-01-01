// Builder C1. Route /companies (screens 7 and 15 as one page, ruling 7; ?product=<id> filters by named system).
import { RecordedNote } from '../../components/RecordedNote';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { liveParams, useQueryField } from '../../components/named/useQueryField';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import {
  ActionError,
  Breadcrumb,
  Button,
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  Facts,
  Field,
  Input,
  Loaded,
  PageHead,
  ProposalLine,
  Select,
  Table,
  useNotInDemo,
  usePageTitle,
  Monogram,
} from '../../components/ui';
import { REAL_POLL_MS } from '../../components/real';
import { NamedSystemsLines } from '../../components/named/parts';
import type { Company, CompaniesPageAnswer, CompanyRow, NamedSystemsCell, ProductsAnswer } from '../../../shared/types';

type Row = CompanyRow & { area?: string; products?: string[]; namedSystems?: NamedSystemsCell[] };

interface PageData {
  all: Row[];
  /** The rows of ?product= (GET /api/companies?product=), or null without a product. */
  byProduct: Row[] | null;
  products: ProductsAnswer;
  industries: string[];
}

const ALL_INDUSTRIES = 'All industries';
const fmt = (n: number) => n.toLocaleString('en-GB');

export default function CompaniesPage() {
  usePageTitle('Simulated companies');
  const [params] = useSearchParams();
  const product = params.get('product') ?? '';
  const load = useLoad<PageData>(async () => {
    const [all, byProduct, products, page] = await Promise.all([
      api.get<{ companies: Row[] }>('/companies'),
      product ? api.get<{ companies: Row[] }>(`/companies?product=${encodeURIComponent(product)}`) : Promise.resolve(null),
      api.get<ProductsAnswer>('/products'),
      api.get<CompaniesPageAnswer>('/companies-page'),
    ]);
    return { all: all.companies, byProduct: byProduct?.companies ?? null, products, industries: page.industries };
  }, [product], {
    live: true,
    // A company that runs for real changes its state by itself.
    poll: (d) => (d.all.some((c) => c.real?.state === 'starting' || c.real?.state === 'running') ? REAL_POLL_MS : false),
  });

  return (
    <>
      <Breadcrumb items={[{ label: 'Companies' }]} />
      <Loaded state={load}>{(data) => <Companies data={data} product={product} setData={load.setData} />}</Loaded>
    </>
  );
}

function Companies({ data, product, setData }: { data: PageData; product: string; setData: (d: PageData) => void }) {
  const navigate = useNavigate();
  // The search and the Industry live in the address (?q=, ?industry=), so a plain /companies link (the Companies tab,
  // the logo, Clear the filter) clears them, and choosing a product keeps them.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const industryParam = params.get('industry') ?? '';
  const industry = industryParam && data.industries.includes(industryParam) ? industryParam : ALL_INDUSTRIES;
  // A change starts from the address as it is now (liveParams), not from the one this page was last drawn with:
  // the page is drawn a moment after the address changes, and a second control changed inside that moment would
  // otherwise put back what the first one took out.
  const setParam = (name: 'q' | 'industry', value: string) => {
    const next = liveParams();
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };
  // The field keeps what is typed; the address follows it (and a link that changes the address changes the field).
  // A q the field wrote itself never overwrites what was typed since (useQueryField).
  const [text, setQ] = useQueryField(q, (v) => setParam('q', v));
  const setIndustry = (v: string) => setParam('industry', v === ALL_INDUSTRIES ? '' : v);
  // After Start, the Start button is gone: focus goes to the company's name in the same row, not to the page.
  const [focusId, setFocusId] = useState<string>();
  const nameLinks = useRef(new Map<string, HTMLAnchorElement>());
  useEffect(() => {
    if (!focusId) return;
    nameLinks.current.get(focusId)?.focus();
    setFocusId(undefined);
  }, [focusId]);
  const [filesNote, showFilesNote] = useNotInDemo();
  const [startingId, setStartingId] = useState<string>();
  const start = useAction((id: string) => api.post<{ company: Company }>(`/companies/${id}/start`));

  const names = useMemo(() => new Map(data.products.groups.flatMap((g) => g.products.map((p) => [p.id, p.name] as const))), [data.products]);
  const chosen = product ? data.products.groups.flatMap((g) => g.products).find((p) => p.id === product) : undefined;
  const total = data.all.length;
  const systems = data.all.reduce((n, c) => n + c.systems, 0);
  const operations = data.all.reduce((n, c) => n + c.operations, 0);

  const needle = text.trim().toLowerCase();
  const rows = (data.byProduct ?? data.all).filter(
    (c) =>
      (!needle || c.name.toLowerCase().includes(needle) || c.whatItIs.toLowerCase().includes(needle)) &&
      (industry === ALL_INDUSTRIES || c.industry === industry),
  );
  const filtered = Boolean(product || needle || industry !== ALL_INDUSTRIES);
  const named = Boolean(chosen);
  // A ?product= id that is no product: the plain empty state, with the filter row to choose again.
  const unknownProduct = Boolean(product && !chosen);

  const onStart = async (id: string) => {
    setStartingId(id);
    const r = await start.run(id);
    if (!r) return;
    const { status, real } = r.company;
    const mark = (list: Row[] | null) => list && list.map((c) => (c.id === id ? { ...c, status, ...(real ? { real } : {}) } : c));
    setData({ ...data, all: mark(data.all)!, byProduct: mark(data.byProduct) });
    setFocusId(id);
  };

  const head = named
    ? [
        { label: 'Company', width: '15%' },
        { label: 'What it is', width: '14%' },
        { label: 'Systems', width: '8%', n: true },
        { label: 'Operations', width: '10%', n: true },
        { label: 'Templates', width: '16%' },
        { label: 'Named systems', width: '25%' },
        { label: 'Status', width: '12%' },
      ]
    : [
        { label: 'Company', width: '24%' },
        { label: 'What it is', width: '20%' },
        { label: 'Systems', width: '9%', n: true },
        { label: 'Operations', width: '11%', n: true },
        { label: 'Templates', width: '18%' },
        { label: 'Status', width: '18%' },
      ];

  return (
    <>
      <PageHead
        label="Companies"
        title="Simulated companies"
        intro={`${fmt(total)} simulated companies. Every system of every company can be reached through MCP and OpenAPI.`}
      />
      <RecordedNote />
      <Facts
        items={[
          { label: 'Companies', value: fmt(total), kind: 'number', basis: '150px' },
          { label: 'Systems', value: fmt(systems), kind: 'number', basis: '150px' },
          { label: 'Operations', value: fmt(operations), kind: 'number', basis: '150px' },
          { label: 'Reachable through', value: 'MCP and OpenAPI', kind: 'lead', basis: '200px' },
        ]}
      />
      <section aria-label="Find a company" className="filter-bar">
        <Field label="Find a company" htmlFor="find-company" filter style={{ flex: '1 1 200px' }}>
          <Input id="find-company" type="search" value={text} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
        </Field>
        <Field label="Industry" htmlFor="industry" filter style={{ flex: '0 1 240px' }}>
          <Select id="industry" value={industry} active={industry !== ALL_INDUSTRIES} onChange={(e) => setIndustry(e.target.value)}>
            <option>{ALL_INDUSTRIES}</option>
            {data.industries.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </Select>
        </Field>
        <Field label="Has a system shaped like" htmlFor="shaped-like" filter style={{ flex: '0 1 260px' }}>
          <Select
            id="shaped-like"
            value={chosen ? product : ''}
            active={named}
            onChange={(e) => {
              // The search and the Industry stay with the product. The Industry is read from the address as it is
              // now, so one chosen a moment ago, which this page has not drawn yet, stays too.
              const next = new URLSearchParams();
              if (e.target.value) next.set('product', e.target.value);
              if (text) next.set('q', text);
              const chosenIndustry = liveParams().get('industry') ?? '';
              if (data.industries.includes(chosenIndustry)) next.set('industry', chosenIndustry);
              const query = next.toString();
              navigate(query ? `/companies?${query}` : '/companies');
            }}
          >
            <option value="">Any product</option>
            {data.products.groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <div className="named-filter-link">
          <Link to="/named-systems" className="action-link">
            All {fmt(data.products.total)} products
          </Link>
        </div>
        <div className="named-filter-end">
          <ButtonLink to="/companies/new">A company of your own</ButtonLink>
        </div>
      </section>
      {unknownProduct ? (
        <EmptyState action={<Link to="/companies" className="action-link">Clear the filter</Link>} />
      ) : (
      <Card title={named ? `Companies with a system shaped like ${chosen?.name ?? product}` : `All ${fmt(total)} companies`}>
        <Table minWidth={named ? 1080 : 980} head={head}>
          {rows.length === 0 && (
            <tr>
              <td colSpan={head.length} className="muted">
                No company matches.
              </td>
            </tr>
          )}
          {rows.map((c) => (
            <tr key={c.id}>
              <td>
                <div className="named-company-cell">
                <Monogram name={c.name} />
                <div className={named ? 'named-company-row' : 'named-company-col'}>
                  <Link
                    to={`/companies/${c.id}`}
                    className="named-company-name"
                    ref={(el) => {
                      if (el) nameLinks.current.set(c.id, el);
                      else nameLinks.current.delete(c.id);
                    }}
                  >
                    {c.name}
                  </Link>
                  {c.simulated && <Chip kind="simulated" />}
                </div>
                </div>
              </td>
              <td>{c.whatItIs}</td>
              <td className="n">{fmt(c.systems)}</td>
              <td className="n">{fmt(c.operations)}</td>
              <td style={named ? { whiteSpace: 'nowrap' } : undefined}>
                {c.packs.map((p, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {p.pack}, {p.count}
                  </span>
                ))}
              </td>
              {named && <td>{c.namedSystems?.length ? <NamedSystemsLines cells={c.namedSystems} names={names} chosen={product} /> : null}</td>}
              <td>
                {c.status === 'running' ? (
                  <Chip kind="running" />
                ) : c.real?.state === 'starting' ? (
                  <Chip kind="progress">Starting</Chip>
                ) : (
                  <>
                    <div className="row-actions">
                      {c.real?.state === 'failed' ? <Chip kind="failed">Failed</Chip> : <span className="muted">Not started</span>}
                      <Button variant="small" disabled={start.busy && startingId === c.id} onClick={() => onStart(c.id)} aria-label={c.real?.state === 'failed' ? `Start again ${c.name}` : `Start ${c.name}`}>
                        {c.real?.state === 'failed' ? 'Start again' : 'Start'}
                      </Button>
                    </div>
                    {c.real?.state === 'failed' && c.real.reason && (
                      <p className="error-text" role="alert" style={{ paddingTop: 10 }}>
                        {c.real.reason}
                      </p>
                    )}
                    {startingId === c.id && <ActionError error={start.error} />}
                  </>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {filtered && (
          <div className="named-result">
            <span style={{ fontWeight: 500 }}>
              {fmt(rows.length)} of {fmt(total)} companies
            </span>
            <Link to="/companies" style={{ fontWeight: 600, padding: '12px 0' }}>
              Clear the filter
            </Link>
          </div>
        )}
        {named && <ProposalLine>Which system answers as which product is a proposal. No named door is built.</ProposalLine>}
      </Card>
      )}
      {!named && !unknownProduct && (
        <Card title="Where a company runs">
          <ul className="list">
            <li>On your laptop or your infrastructure, from the open source files.</li>
            <li>On Sicaya, hosted (coming soon).</li>
            <li>On Katonic, in your infrastructure.</li>
          </ul>
          <div className="button-row">
            <Button onClick={showFilesNote}>Get the files</Button>
            {filesNote}
          </div>
        </Card>
      )}
    </>
  );
}
