// Writes, for the overview of a company (screens 1 and 13), done once by the lead; builder A1 owns the results:
//   server/data/companies/<id>/facts.json     { facts: CompanyFact[] } for all 19 companies (ruling 8). Thornmere
//                                             reads as screen 1 and Tarnwell Group as screen 13 (from their specs);
//                                             every other company uses the labels of screen 1 with its own row's
//                                             numbers (systems, operations, the templates of its packs).
//   server/data/companies/<id>/systems.json   { systemList: CompanySystem[] } for thornmere (screen 1) and
//                                             tarnwell (screen 13), in the drawn order. A1 adds the other
//                                             companies from the catalogue by a script of its own.
//
//   node tools/seed-company-overview.ts [--force]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CompanyFact, CompanyRow, CompanySystem } from '../shared/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const readJson = <T,>(rel: string): T => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as T;

interface Spec {
  data: { tables: { id: string; columns: string[]; rows: string[][] }[]; facts: { label: string; value: string; region: string }[] };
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

const BASIS: Record<string, string> = { Systems: '150px', Operations: '150px' };

/** The facts of a drawn screen, in its order. */
function factsFromSpec(spec: Spec): CompanyFact[] {
  const facts: CompanyFact[] = [];
  for (const f of spec.data.facts.filter((x) => x.region === 'facts')) {
    if (f.label.startsWith('Line under ')) {
      facts[facts.length - 1].note = f.value;
      continue;
    }
    const lead = f.label === 'Reachable through';
    facts.push({ label: f.label, value: f.value, kind: lead ? 'lead' : 'number', basis: BASIS[f.label] ?? '200px' });
  }
  return facts;
}

function screenOneFacts(row: CompanyRow): CompanyFact[] {
  const templates = row.packs.reduce((n, p) => n + p.count, 0);
  return [
    { label: 'Systems', value: String(row.systems), kind: 'number', basis: '150px' },
    { label: 'Operations', value: row.operations.toLocaleString('en-GB'), kind: 'number', basis: '150px' },
    { label: 'Templates that work here', value: String(templates), kind: 'number', basis: '200px' },
    { label: 'Reachable through', value: 'MCP and OpenAPI', kind: 'lead', basis: '200px' },
  ];
}

function systemsFromSpec(spec: Spec, doorsColumn: boolean): CompanySystem[] {
  const table = spec.data.tables.find((t) => t.id === 'systems');
  if (!table) throw new Error('No systems table in the spec.');
  return table.rows.map(([id, holds, operations, last]) => ({
    id,
    holds,
    operations: Number(operations),
    doors: doorsColumn ? last.split(', ') : ['MCP', 'OpenAPI'],
  }));
}

const rows = readJson<CompanyRow[]>('server/data/companies.json');
const drawn: Record<string, Spec> = {
  thornmere: readJson<Spec>('design/spec/Company.json'),
  tarnwell: readJson<Spec>('design/spec/CompanyNamed.json'),
};
for (const row of rows) {
  const facts = drawn[row.id] ? factsFromSpec(drawn[row.id]) : screenOneFacts(row);
  const _source = drawn[row.id]
    ? `design/spec/${row.id === 'thornmere' ? 'Company' : 'CompanyNamed'}.json, data.facts (region facts). Written by tools/seed-company-overview.ts.`
    : 'The labels of screen 1 (design/spec/Company.json) with the numbers of this company\'s row of screen 7 (server/data/companies.json: systems, operations, the sum of its packs). Written by tools/seed-company-overview.ts.';
  write(`server/data/companies/${row.id}/facts.json`, { _source, facts });
}
for (const [id, spec] of Object.entries(drawn)) {
  const systemList = systemsFromSpec(spec, id === 'thornmere');
  const row = rows.find((r) => r.id === id)!;
  const sum = systemList.reduce((n, s) => n + s.operations, 0);
  if (systemList.length !== row.systems || sum !== row.operations) throw new Error(`${id}: the systems table does not add up to its row.`);
  write(`server/data/companies/${id}/systems.json`, { _source: `design/spec/${id === 'thornmere' ? 'Company' : 'CompanyNamed'}.json, data.tables systems, in the drawn order (counts checked against the catalogue by tools/seed-company-systems.ts). Written by tools/seed-company-overview.ts.`, systemList });
}
