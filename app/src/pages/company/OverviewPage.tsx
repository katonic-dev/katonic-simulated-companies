// Builder A1. Route /companies/:id (screens 1 and 13), inside the company frame (the frame draws the header and
// the tabs; this page adds the header actions and the sections). A company with named doors shows the parts of
// screen 13, every other company those of screen 1, all from its data (facts, systemList, namedDoors, packs).
import { RecordedNote } from '../../components/RecordedNote';
import type { Company, CompanyFact, Product, ProductsAnswer } from '../../../shared/types';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { useCompany } from '../../company/CompanyFrame';
import { OverviewHeaderActions, OverviewStatusActions } from '../../components/company/CompanyActions';
import { NamedSystems, PlainSystems, TwoDoors, TwoWaysToTest, WhereItRuns } from '../../components/company/OverviewSections';
import { Facts, Loaded } from '../../components/ui';

/** The facts strip: the company's own (ruling 8); a company without them gets the labels of screen 1 from its row. */
function factsOf(c: Company): CompanyFact[] {
  if (c.facts?.length) return c.facts;
  const templates = (c.packs ?? []).reduce((n, p) => n + p.count, 0);
  return [
    { label: 'Systems', value: String(c.systems), kind: 'number', basis: '150px' },
    { label: 'Operations', value: c.operations.toLocaleString('en-GB'), kind: 'number', basis: '150px' },
    { label: 'Templates that work here', value: String(templates), kind: 'number', basis: '200px' },
    { label: 'Reachable through', value: 'MCP and OpenAPI', kind: 'lead', basis: '200px' },
  ];
}

function Named({ company }: { company: Company }) {
  const load = useLoad(() => api.get<ProductsAnswer>('/products'), []);
  return (
    <Loaded state={load}>
      {(answer) => {
        const products = new Map<string, Product>(answer.groups.flatMap((g) => g.products.map((p) => [p.id, p] as const)));
        return (
          <>
            <NamedSystems company={company} systems={company.systemList ?? []} products={products} total={answer.total} />
            <TwoDoors />
          </>
        );
      }}
    </Loaded>
  );
}

export default function OverviewPage() {
  const { company } = useCompany();
  const named = (company.namedDoors ?? []).length > 0;
  return (
    <>
      <OverviewHeaderActions />
      <OverviewStatusActions />
      {!company.real && <RecordedNote company={company} />}
      <Facts items={factsOf(company)} />
      {named ? (
        <Named company={company} />
      ) : (
        <>
          <TwoWaysToTest company={company} />
          <PlainSystems systems={company.systemList ?? []} />
          <WhereItRuns />
        </>
      )}
    </>
  );
}
