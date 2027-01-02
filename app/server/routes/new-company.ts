// A company of your own (screen 12). Owned by builder C1 from now on. The contract (lead) stays:
//   POST /companies NewCompanyRequest -> 201 { id, company }
// The new company is a full Company in store.companies, so GET /api/companies lists it (first, as journey G
// proposes) and GET /api/companies/:id opens it on A1's page with its own data: its row fields, facts with the
// labels of screen 1, the kept systems (systemList), the cases and the starting records of the company it starts
// from (server/records.ts reads the source's starting data for the kept systems), status "not-started".
// It lasts until POST /api/reset or a restart.
//   GET /new-company   NewCompanyOptions: the companies to start from (server/data/new-company.json, from screen 12),
//                      each with its systems and their operations from the company's own systemList.
import { defineRoutes, HttpError } from '../context';
import { slugId } from '../../shared/ids';
import type { Company, CompanyFact, NamedSystemsCell, NewCompanyOptions, NewCompanyRequest, NewCompanySeed, ProductsAnswer } from '../../shared/types';
import { readSeed, readSeedIfExists } from '../data';
import { checkCompanyRoom, companyRoomLeft, SETTING_KEY_MOST, SETTING_VALUE_MOST, SETTINGS_MOST } from '../limits';

/** The longest name a company of your own can carry (the name field of screen 12 holds no more). */
export const NAME_MAX = 120;
/** The most days to the final response the form takes (a whole number from 1). */
export const DAYS_MAX = 999;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-11-26" as the screens write a company date: "26 Nov 2026"; undefined when it is not a date. */
function companyDateOf(iso: string): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return undefined;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return undefined;
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

export default defineRoutes((router, { store, hosted }) => {
  // A hosted copy: how many companies of their own one person keeps (server/limits.ts). None on a laptop.
  const limits = hosted?.config.limits;

  const products = () => store.slot('products', () => readSeed<ProductsAnswer>('products.json')).get();

  router.get('/new-company', (_req, res) => {
    const seed = readSeed<NewCompanySeed>('new-company.json');
    const all = products().groups.flatMap((g) => g.products);
    const answer: NewCompanyOptions = {
      companies: seed.companies
        .filter((c) => store.companies.get(c.id)?.systemList?.length)
        .map((c) => ({
          ...c,
          systems: (store.companies.get(c.id)!.systemList ?? []).map((s) => ({ id: s.id, operations: s.operations })),
          secondDoors: c.secondDoors.map((d) => ({
            system: d.system,
            products: d.products.flatMap((id) => {
              const p = all.find((x) => x.id === id);
              return p ? [{ id: p.id, name: p.name }] : [];
            }),
          })),
        })),
    };
    // A hosted copy says how many more companies of their own the person can make, so the page can say so first.
    const room = companyRoomLeft(store, limits);
    res.json(room === undefined ? answer : { ...answer, room, most: limits!.companies });
  });

  router.post('/companies', (req, res) => {
    const body = (req.body ?? {}) as Partial<Record<keyof NewCompanyRequest, unknown>>;
    checkCompanyRoom(store, limits);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) throw new HttpError(400, 'Give the company a name.');
    if (name.length > NAME_MAX) throw new HttpError(400, `Give a name of at most ${NAME_MAX} characters.`);
    const lower = name.toLowerCase();
    for (const c of store.companies.values())
      if (c.name.trim().toLowerCase() === lower) throw new HttpError(400, 'There is already a company with this name. Give it another name.');
    const source = typeof body.startsFrom === 'string' ? store.companies.get(body.startsFrom) : undefined;
    if (!source || source.own || !source.systemList?.length) throw new HttpError(400, 'Choose a company to start from.');
    const all = source.systemList;
    const keepIds = body.systems === undefined ? all.map((s) => s.id) : body.systems;
    if (!Array.isArray(keepIds) || keepIds.length === 0) throw new HttpError(400, 'Choose at least one system.');
    for (const id of keepIds) if (!all.some((s) => s.id === id)) throw new HttpError(400, `There is no system ${String(id)} in ${source.name}.`);
    const systemList = all.filter((s) => keepIds.includes(s.id));
    const settings: Record<string, string> = {};
    if (body.settings !== undefined) {
      if (typeof body.settings !== 'object' || body.settings === null || Array.isArray(body.settings)) throw new HttpError(400, 'The settings are not valid.');
      const sent = Object.entries(body.settings);
      // Far more than the form sends (step 3 has 15 settings, each a word or a line): a company is not a place to keep text.
      if (sent.length > SETTINGS_MOST) throw new HttpError(400, 'The settings are not valid.');
      for (const [k, v] of sent) {
        if (typeof v !== 'string' || k.length > SETTING_KEY_MOST || v.length > SETTING_VALUE_MOST) throw new HttpError(400, 'The settings are not valid.');
        settings[k] = v;
      }
    }
    if (settings.complaint_final_days !== undefined) {
      const days = settings.complaint_final_days.trim();
      if (!/^\d+$/.test(days) || Number(days) < 1) throw new HttpError(400, 'Give the days to the final response as a whole number of at least 1.');
      if (Number(days) > DAYS_MAX) throw new HttpError(400, `Give the days to the final response as a whole number of at most ${DAYS_MAX}.`);
      // Leading zeros are dropped: 007 is kept as 7.
      settings.complaint_final_days = String(Number(days));
    }
    // The company date of step 3 (INSURER_TODAY): a date gives the company its date; left empty it is today, so no date is shown.
    const today = settings.INSURER_TODAY;
    let companyDate = source.companyDate;
    if (today !== undefined) {
      if (today.trim() === '') companyDate = undefined;
      else {
        companyDate = companyDateOf(today);
        if (!companyDate) throw new HttpError(400, 'Write the company date as year-month-day, for example 2026-11-26.');
      }
    }
    const productIds = new Set(
      products().groups.flatMap((g) => g.products.map((p) => p.id)),
    );
    const pairs = body.namedDoors === undefined ? [] : body.namedDoors;
    if (!Array.isArray(pairs)) throw new HttpError(400, 'The named systems are not valid.');
    const namedDoors: { system: string; products: string[] }[] = [];
    for (const p of pairs as { system?: unknown; product?: unknown }[]) {
      if (typeof p?.system !== 'string' || !systemList.some((s) => s.id === p.system)) throw new HttpError(400, 'Choose a system of the new company for each named system.');
      if (typeof p.product !== 'string' || !productIds.has(p.product)) throw new HttpError(400, 'There is no such product.');
      const door = namedDoors.find((d) => d.system === p.system) ?? namedDoors[namedDoors.push({ system: p.system, products: [] }) - 1];
      if (!door.products.includes(p.product)) door.products.push(p.product);
    }
    const namedSystems: NamedSystemsCell[] = namedDoors.map((d) => ({ systems: [d.system], products: d.products }));

    let id = slugId(name) || 'company';
    if (store.companies.has(id) || id === 'new') {
      let n = 2;
      while (store.companies.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    const operations = systemList.reduce((n, s) => n + s.operations, 0);
    // Only the templates whose tools all sit on the kept systems work here: they set the count, the packs and the cases.
    const kept = new Set(systemList.map((s) => s.id));
    const works = (templateId: string) => {
      const detail = /^[a-z0-9-]+$/.test(templateId) ? readSeedIfExists<{ tools?: { system?: string }[] }>(`templates/${templateId}.json`) : undefined;
      return (detail?.tools ?? []).every((t) => !t.system || kept.has(t.system));
    };
    const sourceTemplates = [...store.templates.values()].filter((t) => t.companyId === source.id);
    const working = sourceTemplates.filter((t) => works(t.id));
    const workingIds = new Set(working.map((t) => t.id));
    const packs = sourceTemplates.length
      ? source.packs
          .map((p) => ({ ...p, count: working.filter((t) => t.pack === p.pack || t.packId === slugId(p.pack)).length }))
          .filter((p) => p.count > 0)
      : structuredClone(source.packs);
    const templates = sourceTemplates.length ? working.length : source.packs.reduce((n, p) => n + p.count, 0);
    const cases = (source.cases ?? []).filter((c) => !sourceTemplates.length || !c.set || workingIds.has(c.set));
    const facts: CompanyFact[] = [
      { label: 'Systems', value: String(systemList.length), kind: 'number', basis: '150px' },
      { label: 'Operations', value: operations.toLocaleString('en-GB'), kind: 'number', basis: '150px' },
      { label: 'Templates that work here', value: String(templates), kind: 'number', basis: '200px' },
      { label: 'Reachable through', value: 'MCP and OpenAPI', kind: 'lead', basis: '200px' },
    ];
    const company: Company = {
      id,
      name,
      whatItIs: `Started from ${source.name}`,
      systems: systemList.length,
      operations,
      packs,
      status: 'not-started',
      industry: source.industry,
      simulated: true,
      catalogFolder: source.catalogFolder,
      area: source.area,
      intro: source.intro,
      ...(companyDate ? { companyDate } : {}),
      facts,
      systemList: structuredClone(systemList),
      cases: structuredClone(cases),
      ...(namedDoors.length ? { namedDoors, namedSystems, products: [...new Set(namedDoors.flatMap((d) => d.products))] } : {}),
      own: true,
      startsFrom: source.id,
      settings,
      createdAt: new Date().toISOString(),
    };
    // First in the list (journey G): rebuild the map with the new company in front.
    const rest = [...store.companies.entries()];
    store.companies.clear();
    store.companies.set(id, company);
    for (const [k, v] of rest) store.companies.set(k, v);
    // For the record of a hosted copy: named by the company it was started from, never by the name just typed.
    hosted?.record?.note(res, 'company-made', { company: source.id, own: true });
    res.status(201).json({ id, company });
  });
});
