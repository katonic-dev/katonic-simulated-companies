// Writes the named-systems data from design/named-systems.json (never copied by hand). Done once by the lead;
// builder C1 owns the results and this script from now on.
//   server/data/products.json              ProductsAnswer (GET /api/products): the 66 products with ids
//                                          (slugId of the name), status, step, the "Sits on" cell as drawn and
//                                          which systems of which company it sits on.
//   server/data/companies/<id>/named.json  for each company a product sits on:
//                                          products      ids of the products a system of it answers as today
//                                                        (status "Fits today's data"): GET /api/companies?product=
//                                          namedDoors    [{system, products}] per system (screen 13 "Also answers as",
//                                                        screen 14 doors), systems in the order of systemList
//                                          namedSystems  [{systems, products}] the Named systems column of screen 15,
//                                                        one line per "Sits on" cell, in the order of the file
//
//   Every file written carries `_source`. A product's `door` (the one product cell screen 16 draws as a link,
//   Zendesk; ruling 7: no other links) is read from design/screens/NamedSystems.dc.html.
//
//   node tools/seed-products.ts [--force]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { slugId } from '../shared/ids.ts';
import type { CompanyRow, NamedDoor, NamedSystemsCell, Product, ProductsAnswer, ProductStatus } from '../shared/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

interface NamedFile {
  total: number;
  counts: { fits: number; more_data: number; new_system: number; not_placed: number };
  groups: { name: string; count: number; rows: { product: string; sits_on: string; status: string; step: number }[] }[];
  steps: { step: number; count: number; text: string }[];
}

const STATUS: Record<string, ProductStatus> = {
  "Fits today's data": 'fits',
  'Needs more data': 'more-data',
  'Needs a new system': 'new-system',
};

const SOURCE = 'design/named-systems.json (the 66 products, groups, steps, counts); the product links of design/screens/NamedSystems.dc.html (door); written by tools/seed-products.ts';

/** Names of the products whose Product cell is a link on screen 16. */
export function linkedProductsOnScreen(): string[] {
  const raw = fs.readFileSync(path.join(root, 'design', 'screens', 'NamedSystems.dc.html'), 'utf8');
  const $ = cheerio.load(raw);
  return $('table tbody tr')
    .toArray()
    .filter((tr) => $(tr).children('td').first().find('a').length > 0)
    .map((tr) => $(tr).children('td').first().text().replace(/\s+/g, ' ').trim());
}

export function buildProducts(): { answer: ProductsAnswer; named: Map<string, { _source: string; products: string[]; namedDoors: NamedDoor[]; namedSystems: NamedSystemsCell[] }> } {
  const file = JSON.parse(fs.readFileSync(path.join(root, 'design', 'named-systems.json'), 'utf8')) as NamedFile;
  const companies = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'companies.json'), 'utf8')) as CompanyRow[];
  const byName = new Map(companies.map((c) => [c.name, c.id]));
  const groups = file.groups.map((g) => ({
    name: g.name,
    count: g.count,
    products: g.rows.map((r): Product => {
      const status = STATUS[r.status];
      if (!status) throw new Error(`Unknown status "${r.status}" of ${r.product}.`);
      const [companyName, systemsText] = r.sits_on.split(' · ');
      const companyId = systemsText ? byName.get(companyName) : undefined;
      if (systemsText && !companyId) throw new Error(`No company named "${companyName}" (${r.product}).`);
      const placements = companyId ? [{ companyId, systems: systemsText.split(', ') }] : [];
      return { id: slugId(r.product), name: r.product, group: g.name, status, statusLabel: r.status, step: r.step, sitsOn: r.sits_on, placements, answers: status === 'fits' && placements.length > 0 };
    }),
  }));
  const all = groups.flatMap((g) => g.products);
  for (const name of linkedProductsOnScreen()) {
    const p = all.find((x) => x.name === name);
    if (!p || p.placements.length !== 1 || p.placements[0].systems.length !== 1) throw new Error(`The linked product ${name} has no single system to open.`);
    p.door = { companyId: p.placements[0].companyId, system: p.placements[0].systems[0] };
  }
  if (all.length !== file.total || new Set(all.map((p) => p.id)).size !== all.length) throw new Error('Products are missing or two have the same id.');
  const answer: ProductsAnswer = {
    _source: SOURCE,
    total: file.total,
    counts: { fits: file.counts.fits, moreData: file.counts.more_data, newSystem: file.counts.new_system },
    steps: file.steps,
    groups,
  };

  const named = new Map<string, { _source: string; products: string[]; namedDoors: NamedDoor[]; namedSystems: NamedSystemsCell[] }>();
  for (const p of all.filter((x) => x.answers)) {
    for (const pl of p.placements) {
      const entry = named.get(pl.companyId) ?? { _source: SOURCE, products: [], namedDoors: [], namedSystems: [] };
      named.set(pl.companyId, entry);
      if (!entry.products.includes(p.id)) entry.products.push(p.id);
      for (const system of pl.systems) {
        const door = entry.namedDoors.find((d) => d.system === system) ?? entry.namedDoors[entry.namedDoors.push({ system, products: [] }) - 1];
        door.products.push(p.id);
      }
      const cell = entry.namedSystems.find((c) => c.systems.join() === pl.systems.join());
      if (cell) cell.products.push(p.id);
      else entry.namedSystems.push({ systems: [...pl.systems], products: [p.id] });
    }
  }
  // Doors in the order of the company's systems, when its systemList is seeded.
  for (const [id, entry] of named) {
    const sys = path.join(root, 'server', 'data', 'companies', id, 'systems.json');
    if (!fs.existsSync(sys)) continue;
    const order = (JSON.parse(fs.readFileSync(sys, 'utf8')).systemList as { id: string }[]).map((s) => s.id);
    entry.namedDoors.sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system));
  }
  return { answer, named };
}

function write(rel: string, value: unknown) {
  const file = path.join(root, rel);
  if (fs.existsSync(file) && !force) {
    console.error(`${rel} exists; pass --force to overwrite it.`);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  console.log(`Wrote ${rel}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { answer, named } = buildProducts();
  write('server/data/products.json', answer);
  for (const [id, entry] of named) write(`server/data/companies/${id}/named.json`, entry);
}
