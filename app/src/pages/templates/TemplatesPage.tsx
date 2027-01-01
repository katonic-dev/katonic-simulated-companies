// Builder C2. Route /templates (screen 8): ?pack=<pack id> chooses the pack (Insurance when none is given, as
// drawn), ?q=<text> and ?area=<area> narrow its table. Packs from GET /api/packs, rows from GET /api/templates?pack=.
import { RecordedNote } from '../../components/RecordedNote';
import { useMemo } from 'react';
import { liveParams, useQueryField } from '../../components/named/useQueryField';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import {
  Breadcrumb,
  Card,
  Columns,
  EmptyState,
  Field,
  Input,
  Loaded,
  MainColumn,
  NavGroupLabel,
  NavItem,
  NavList,
  PageHead,
  Select,
  Table,
  Tag,
  usePageTitle,
} from '../../components/ui';
import { WhereItRuns } from '../../components/catalog/CatalogParts';
import type { Pack, PacksAnswer, Template } from '../../../shared/types';

/** The pack shown on plain /templates (screen 8 draws Insurance chosen). */
export const DEFAULT_PACK = 'insurance';
export const ALL_AREAS = 'All areas';

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

export default function TemplatesPage() {
  usePageTitle('Agent templates');
  const [params, setParams] = useSearchParams();
  const packId = params.get('pack') || DEFAULT_PACK;
  const q = params.get('q') ?? '';
  const area = params.get('area') || ALL_AREAS;
  const packs = useLoad(() => api.get<PacksAnswer>('/packs'), []);
  const all = packs.data?.groups.flatMap((g) => g.packs) ?? [];
  const pack = all.find((p) => p.id === packId);

  // A change starts from the address as it is now (liveParams), not from the one this page was last drawn with:
  // the page is drawn a moment after the address changes, and a second control changed inside that moment would
  // otherwise put back what the first one took out.
  const setParam = (key: 'q' | 'area', value: string) => {
    const next = liveParams();
    if (!next.get('pack')) next.set('pack', packId);
    if (!value || (key === 'area' && value === ALL_AREAS)) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Breadcrumb items={pack ? [{ label: 'Agent templates', to: '/templates' }, { label: pack.name }] : [{ label: 'Agent templates' }]} />
      <Loaded state={packs}>
        {(data) => (
          <>
            <PageHead
              title="Agent templates"
              intro={`An agent template is a ready-made agent you can read here, with its instructions, its systems and its cases. ${data.total} agent templates in ${data.packCount} packs.`}
            />
            <RecordedNote />
            <Columns>
              <aside className="catalog-packs">
                <h2 className="h2-side">Packs</h2>
                <nav aria-label="Packs" className="catalog-packs-nav">
                  {data.groups.map((g) => (
                    <div key={g.name} style={{ display: 'contents' }}>
                      <NavGroupLabel>{g.name}</NavGroupLabel>
                      <NavList>
                        {g.packs.map((p) => (
                          <NavItem key={p.id} to={`/templates?pack=${p.id}`} count={p.count} current={p.id === packId}>
                            {p.name}
                          </NavItem>
                        ))}
                      </NavList>
                    </div>
                  ))}
                </nav>
              </aside>
              <MainColumn style={{ flex: '999 1 640px' }}>
                {pack ? (
                  <PackTemplates key={pack.id} pack={pack} q={q} area={area} onQ={(v) => setParam('q', v)} onArea={(v) => setParam('area', v)} />
                ) : (
                  <EmptyState />
                )}
                <WhereItRuns />
              </MainColumn>
            </Columns>
          </>
        )}
      </Loaded>
    </>
  );
}

function PackTemplates({ pack, q, area, onQ, onArea }: { pack: Pack; q: string; area: string; onQ: (v: string) => void; onArea: (v: string) => void }) {
  const rows = useLoad(() => api.get<{ templates: Template[] }>(`/templates?pack=${encodeURIComponent(pack.id)}`), [pack.id]);
  // The field keeps what is typed; the address follows it.
  const [text, setText] = useQueryField(q, onQ);
  const templates = rows.data?.templates ?? [];
  const areas = useMemo(() => [...new Set(templates.map((t) => t.area))], [templates]);
  // An area in the address that is not one of the pack's areas reads as All areas, in the select and in the table.
  const chosenArea = areas.includes(area) ? area : ALL_AREAS;
  const shown = useMemo(() => {
    const ws = words(text);
    return templates.filter((t) => {
      if (chosenArea !== ALL_AREAS && t.area !== chosenArea) return false;
      const hay = `${t.name} ${t.whatItDoes}`.toLowerCase();
      return ws.every((w) => hay.includes(w));
    });
  }, [templates, text, chosenArea]);

  return (
    <Card>
      <div className="catalog-pack-head">
        <h2 className="h2">{pack.name}</h2>
        <p className="catalog-pack-line">{`${pack.count} templates, built against ${pack.companyName} (simulated)`}</p>
      </div>
      <div className="filter-bar">
        <Field label="Find a template" htmlFor="find-template" filter style={{ flex: '1 1 280px' }}>
          <Input
            id="find-template"
            type="search"
            style={{ width: '100%' }}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <Field label="Area" htmlFor="area" filter style={{ flex: '0 1 300px' }}>
          <Select id="area" value={chosenArea} active={chosenArea !== ALL_AREAS} onChange={(e) => onArea(e.target.value)}>
            <option>{ALL_AREAS}</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Loaded state={rows}>
        {() =>
          templates.length === 0 ? (
            <EmptyState />
          ) : (
            <Table
              minWidth={760}
              head={[
                { label: 'Template', width: '22%' },
                { label: 'Area', width: '16%' },
                { label: 'What it does', width: '42%' },
                { label: 'Kind', width: '12%' },
                { label: 'Cases', width: '8%', n: true },
              ]}
            >
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No template matches.
                  </td>
                </tr>
              ) : (
                shown.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link to={`/templates/${t.id}`} className="catalog-name">
                        {t.name}
                      </Link>
                    </td>
                    <td>{t.area}</td>
                    <td>{t.whatItDoes}</td>
                    <td>
                      <Tag>{t.kind}</Tag>
                    </td>
                    <td className="n">{t.cases}</td>
                  </tr>
                ))
              )}
            </Table>
          )
        }
      </Loaded>
    </Card>
  );
}
