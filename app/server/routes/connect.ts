// Connect (screens 2 and 14). Owned by builder A2.
//   GET /companies/:id/connection                 Connection (tabs.ts)
//   PUT /companies/:id/connection {systems, doors?}  Connection: the chosen systems and doors, kept while the process runs
//   GET /companies/:id/tools?system=&door=        { tools, note? }
// Data: server/data/connect/<id>.json (tools/seed-connect.ts): the tools of each system from the catalogue, the named
// doors drawn on screen 14, the seed of the connection (screens 2 and 14). The systems and their order are the
// company's systemList (A1); the named doors of a system are the company's namedDoors (C1).
// A company of your own reads the tools of the company it starts from, for the systems it kept.
// Real mode (server/real): the address, the key, the tools and the calls received are those of the running company.
import { createHash } from 'node:crypto';
import { defineRoutes, HttpError } from '../context';
import { readSeedIfExists } from '../data';
import { callRow, catalogueOf, knownCatalogue, type Catalogue } from '../real/catalogue';
import { InsurerError } from '../real/insurer';
import { isReal } from '../real/mode';
import { supervisorOf } from '../real/supervisor';
import type { Store } from '../store';
import type { CallRow, Company, Connection, ConnectSystem, DoorOption, ProductsAnswer } from '../../shared/types';

/** The local address of a running company (screens 2 and 14: "Addresses shown are for a company running on this laptop."). */
const BASE = 'http://127.0.0.1:8216';
const KEY_HEADER = 'X-API-Key';

interface NamedDoorData {
  description: string;
  toolsLine: string;
  note?: string;
  tools: string[];
}

interface ConnectFile {
  systems?: Record<string, { tools: string[] }>;
  doors?: Record<string, Record<string, NamedDoorData>>;
  seed?: { chosen: string[]; doors: Record<string, string>; calls: { firstAt: string | null; rows: CallRow[] } };
}

interface ConnState {
  chosen: string[];
  doors: Record<string, string>;
  calls: { firstAt: string | null; rows: CallRow[] };
}

function companyOf(store: Store, id: string): Company {
  const c = store.companies.get(id);
  if (!c) throw new HttpError(404, 'There is no such company.');
  return c;
}

function fileOf(store: Store, company: Company): ConnectFile {
  const files = store.slot('connect-files', () => new Map<string, ConnectFile>()).get();
  const id = company.startsFrom ?? company.id;
  if (!files.has(id)) files.set(id, readSeedIfExists<ConnectFile>(`connect/${id}.json`) ?? {});
  return files.get(id)!;
}

function stateOf(store: Store, company: Company): ConnState {
  const states = store.slot('connect', () => new Map<string, ConnState>()).get();
  let st = states.get(company.id);
  if (!st) {
    const seed = company.own ? undefined : fileOf(store, company).seed;
    st = structuredClone({ chosen: seed?.chosen ?? [], doors: seed?.doors ?? {}, calls: seed?.calls ?? { firstAt: null, rows: [] } });
    states.set(company.id, st);
  }
  return st;
}

function productName(store: Store, id: string): string {
  const products = store.slot('connect-products', () => readSeedIfExists<ProductsAnswer>('products.json')).get();
  for (const g of products?.groups ?? []) for (const p of g.products) if (p.id === id) return p.name;
  return id;
}

/** "through MCP and OpenAPI" from the system's doors. */
function through(doors: string[] | undefined): string {
  const d = doors && doors.length ? doors : ['MCP', 'OpenAPI'];
  return d.length === 1 ? d[0] : `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}`;
}

/* ---------- Real mode ---------- */

/** What a real company gives in place of the seed. */
interface Live {
  base: string;
  key: string;
  /** Undefined until the company has run once since the app started: the seed's list is shown until then. */
  tools?: Catalogue;
  calls: Connection['calls'];
}

/** "21:00", in the time of this computer. */
function clock(iso: string): string {
  const at = new Date(iso);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/** Undefined for a scripted company. A real one that is not running has its address and key, and no calls. */
async function liveOf(store: Store, company: Company): Promise<Live | undefined> {
  if (!isReal(store, company.id)) return undefined;
  const supervisor = supervisorOf(company.id);
  const live: Live = { base: supervisor.cfg.base, key: supervisor.key, tools: knownCatalogue(company.id), calls: { firstAt: null, rows: [] } };
  if (!supervisor.running) return live;
  try {
    const tools = await catalogueOf(company.id, (company.systemList ?? []).map((s) => s.id));
    const { items, older_calls_dropped } = await supervisor.insurer.calls();
    // The newest call first. The company drops its oldest calls past 5000; the first one is then not known.
    const firstAt = items.length > 0 && older_calls_dropped === 0 ? clock(items[0].at) : null;
    return { ...live, tools, calls: { firstAt, rows: items.map(callRow).reverse() } };
  } catch (err) {
    if (!(err instanceof InsurerError)) throw err;
    // It was stopped, or it failed, while it was asked.
    if (!supervisor.running) return live;
    supervisor.missedAnswer();
    throw new HttpError(409, 'The company did not answer. It may still be starting, or it has stopped. If this repeats, start it again from the company page.');
  }
}

/** The tools of a system's plain door; undefined when there is no list. */
function plainTools(file: ConnectFile, live: Live | undefined, system: string): string[] | undefined {
  return live?.tools ? live.tools.get(system)?.map((o) => o.id) : file.systems?.[system]?.tools;
}

function systemsOf(store: Store, company: Company, live?: Live): ConnectSystem[] {
  const file = fileOf(store, company);
  const base = live?.base ?? BASE;
  return (company.systemList ?? []).map((s) => {
    const tools = plainTools(file, live, s.id)?.length ?? null;
    const plain: DoorOption = {
      id: 'plain',
      title: 'Plain',
      description: "The system's own tools",
      toolsLine: tools === null ? null : `${tools} tools, through ${through(s.doors)}`,
      tools,
      mcp: `${base}/${s.id}/mcp`,
      openapi: `${base}/${s.id}/openapi.json`,
    };
    const named = (company.namedDoors ?? []).filter((d) => d.system === s.id).flatMap((d) => d.products);
    const doors: DoorOption[] = [plain];
    for (const p of named) {
      const data = file.doors?.[s.id]?.[p];
      doors.push({
        id: p,
        title: `In the shape of ${productName(store, p)}`,
        description: data?.description ?? null,
        toolsLine: data?.toolsLine ?? null,
        tools: data ? data.tools.length : null,
        mcp: `${base}/${s.id}/${p}/mcp`,
      });
    }
    return { id: s.id, tools, doors };
  });
}

/** The made-up key of a company: 24 characters, the same for the same company. */
function keyOf(companyId: string): string {
  return `sk_${createHash('sha256').update(`sicaya-demo-${companyId}`).digest('hex').slice(0, 21)}`;
}

function connectionOf(store: Store, company: Company, live?: Live): Connection {
  const st = stateOf(store, company);
  const systems = systemsOf(store, company, live);
  const chosen = systems.map((s) => s.id).filter((id) => st.chosen.includes(id));
  const doors: Record<string, string> = {};
  for (const s of systems) if (chosen.includes(s.id) && s.doors.length > 1) doors[s.id] = s.doors.some((d) => d.id === st.doors[s.id]) ? st.doors[s.id] : 'plain';
  return {
    companyId: company.id,
    systems,
    chosen,
    doors,
    named: (company.namedDoors ?? []).length > 0,
    key: live?.key ?? keyOf(company.id),
    keyHeader: KEY_HEADER,
    calls: live?.calls ?? st.calls,
  };
}

export default defineRoutes((router, { store }) => {
  router.get('/companies/:id/connection', async (req, res) => {
    const company = companyOf(store, req.params.id);
    res.json(connectionOf(store, company, await liveOf(store, company)));
  });

  router.put('/companies/:id/connection', async (req, res) => {
    const company = companyOf(store, req.params.id);
    const body = (req.body ?? {}) as { systems?: unknown; doors?: unknown };
    if (!Array.isArray(body.systems) || body.systems.some((s) => typeof s !== 'string')) throw new HttpError(400, 'Choose the systems as a list.');
    const live = await liveOf(store, company);
    const systems = systemsOf(store, company, live);
    const ids = new Set(systems.map((s) => s.id));
    const unknown = (body.systems as string[]).find((s) => !ids.has(s));
    if (unknown) throw new HttpError(400, `There is no system ${unknown} in this company.`);
    // Everything is checked before anything is changed: a request that is refused changes nothing, not the systems
    // either when it is the doors that are wrong.
    const doors: [string, string][] = [];
    if (body.doors !== undefined) {
      if (typeof body.doors !== 'object' || body.doors === null || Array.isArray(body.doors)) throw new HttpError(400, 'Choose the doors as system to door.');
      for (const [system, door] of Object.entries(body.doors as Record<string, unknown>)) {
        const s = systems.find((x) => x.id === system);
        if (!s) throw new HttpError(400, `There is no system ${system} in this company.`);
        if (typeof door !== 'string' || !s.doors.some((d) => d.id === door)) throw new HttpError(400, `The ${system} system has no such door.`);
        doors.push([system, door]);
      }
    }
    const st = stateOf(store, company);
    st.chosen = systems.map((s) => s.id).filter((id) => (body.systems as string[]).includes(id));
    for (const [system, door] of doors) st.doors[system] = door;
    res.json(connectionOf(store, company, live));
  });

  router.get('/companies/:id/tools', async (req, res) => {
    const company = companyOf(store, req.params.id);
    const system = typeof req.query.system === 'string' ? req.query.system : '';
    const door = typeof req.query.door === 'string' && req.query.door ? req.query.door : 'plain';
    const live = await liveOf(store, company);
    const s = systemsOf(store, company, live).find((x) => x.id === system);
    if (!s) throw new HttpError(404, 'There is no such system.');
    if (!s.doors.some((d) => d.id === door)) throw new HttpError(404, 'There is no such door.');
    const file = fileOf(store, company);
    if (door === 'plain') return res.json({ tools: plainTools(file, live, system) ?? [] });
    const data = file.doors?.[system]?.[door];
    res.json(data ? { tools: data.tools, note: data.note } : { tools: [] });
  });
});
