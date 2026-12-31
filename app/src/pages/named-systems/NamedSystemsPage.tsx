// Builder C1. Route /named-systems (screen 16): the 66 products, the order, four filters, eleven groups.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { Card, EmptyState, Facts, Field, Input, Loaded, PageHead, ProposalLine, Select, Table, usePageTitle } from '../../components/ui';
import { count, ProductStatusChip, SystemName } from '../../components/named/parts';
import type { Product, ProductsAnswer } from '../../../shared/types';

const ALL_KINDS = 'All kinds';
const ALL_STATUSES = 'All';
const ALL_STEPS = 'All steps';

export default function NamedSystemsPage() {
  usePageTitle('Named systems');
  const load = useLoad(() => api.get<ProductsAnswer>('/products'), []);
  return (
    <>
      <PageHead
        label="Companies · Named systems"
        title="Named systems"
        intro="Products your agents may already know. Each is a second door on a system of a simulated company. It reaches that company's data, it accepts actions, and the company records every call with the door it came through."
      />
      <Loaded state={load}>{(data) => <Products data={data} />}</Loaded>
    </>
  );
}

/** The Sits on cell: "<company> · <systems in mono>", or the plain sentence of a product that needs a new system. */
function SitsOn({ product }: { product: Product }) {
  const i = product.sitsOn.lastIndexOf(' · ');
  if (i < 0 || product.placements.length === 0) return <>{product.sitsOn}</>;
  return (
    <>
      {product.sitsOn.slice(0, i)} · <SystemName>{product.sitsOn.slice(i + 3)}</SystemName>
    </>
  );
}

function Products({ data }: { data: ProductsAnswer }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState(ALL_KINDS);
  const [status, setStatus] = useState(ALL_STATUSES);
  const [step, setStep] = useState(ALL_STEPS);
  const statuses = [...new Set(data.groups.flatMap((g) => g.products.map((p) => p.statusLabel)))];
  const order: Product['status'][] = ['fits', 'more-data', 'new-system'];
  const statusLabels = order.flatMap((s) => statuses.filter((l) => data.groups.some((g) => g.products.some((p) => p.status === s && p.statusLabel === l))));

  const needle = q.trim().toLowerCase();
  const groups = data.groups
    .filter((g) => kind === ALL_KINDS || g.name === kind)
    .map((g) => ({
      ...g,
      rows: g.products.filter(
        (p) =>
          (!needle || p.name.toLowerCase().includes(needle)) &&
          (status === ALL_STATUSES || p.statusLabel === status) &&
          (step === ALL_STEPS || `Step ${p.step}` === step),
      ),
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <>
      <div className="named-facts">
        <Facts
          items={[
            { label: 'Products', value: String(data.total), kind: 'number', basis: '150px' },
            { label: "Fit today's data", value: String(data.counts.fits), kind: 'number', basis: '150px' },
            { label: 'Need more data', value: String(data.counts.moreData), kind: 'number', basis: '150px' },
            { label: 'Need a new system', value: String(data.counts.newSystem), kind: 'number', basis: '180px' },
          ]}
        />
      </div>
      <ProposalLine>No named door is built. Where each product sits is a first sort.</ProposalLine>
      <Card title="The order">
        <ol className="named-order">
          {data.steps.map((s) => (
            <li key={s.step}>
              <span className="named-order-n">{s.step}</span>
              <span className="named-order-text">{s.text}</span>
              <span className="named-order-count">{count(s.count, 'product', 'products')}</span>
            </li>
          ))}
        </ol>
      </Card>
      <section aria-label="Find a product" className="filter-bar">
        <Field label="Find a product" htmlFor="find-product" filter style={{ flex: '1 1 260px' }}>
          <Input id="find-product" type="search" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
        </Field>
        <Field label="Kind" htmlFor="kind" filter style={{ flex: '0 1 300px' }}>
          <Select id="kind" value={kind} active={kind !== ALL_KINDS} onChange={(e) => setKind(e.target.value)}>
            <option>{ALL_KINDS}</option>
            {data.groups.map((g) => (
              <option key={g.name}>{g.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Status" htmlFor="status" filter style={{ flex: '0 1 260px' }}>
          <Select id="status" value={status} active={status !== ALL_STATUSES} onChange={(e) => setStatus(e.target.value)}>
            <option>{ALL_STATUSES}</option>
            {statusLabels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </Field>
        <Field label="Step" htmlFor="step" filter style={{ flex: '0 1 180px' }}>
          <Select id="step" value={step} active={step !== ALL_STEPS} onChange={(e) => setStep(e.target.value)}>
            <option>{ALL_STEPS}</option>
            {data.steps.map((s) => (
              <option key={s.step}>Step {s.step}</option>
            ))}
          </Select>
        </Field>
      </section>
      {groups.length === 0 && <EmptyState>No product matches.</EmptyState>}
      {groups.map((g) => (
        <Card key={g.name} title={g.name} count={count(g.rows.length, 'product', 'products')}>
          <Table
            minWidth={760}
            head={[
              { label: 'Product', width: '22%' },
              { label: 'Sits on', width: '48%' },
              { label: 'Status', width: '22%' },
              { label: 'Step', width: '8%', n: true },
            ]}
          >
            {g.rows.map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>
                  {p.door ? (
                    <Link to={`/companies/${p.door.companyId}/connect?system=${encodeURIComponent(p.door.system)}&door=${p.id}`} style={{ fontWeight: 600 }}>
                      {p.name}
                    </Link>
                  ) : (
                    p.name
                  )}
                </td>
                <td>
                  <SitsOn product={p} />
                </td>
                <td>
                  <ProductStatusChip product={p} />
                </td>
                <td className="n">{p.step}</td>
              </tr>
            ))}
          </Table>
        </Card>
      ))}
      <Card title="What the three statuses mean">
        <ul className="list" style={{ gap: 6 }}>
          <li>
            <span style={{ fontWeight: 600 }}>Fits today's data.</span> The company already holds this kind of record. The door needs building, the data does not.
          </li>
          <li>
            <span style={{ fontWeight: 600 }}>Needs more data.</span> A system of the company can carry it, once it holds more of what the product holds.
          </li>
          <li>
            <span style={{ fontWeight: 600 }}>Needs a new system.</span> The company holds nothing of this kind yet.
          </li>
        </ul>
      </Card>
    </>
  );
}
