// Builder A1. The systems of the 17 companies that are not drawn, read from the catalogue (read only).
//   server/data/companies/<id>/systems.json   { _source, systemList: CompanySystem[] }
// For each company of server/data/companies.json with a catalogue folder, it reads the systems table of
// <folder>/README.md on origin/main of the catalogue clone (columns System, Path, What it holds, Operations, or the
// same table in Chinese) and writes the systems in the README's order:
//   id          the system's name in the README (for the Chinese companies, which name their systems in Chinese,
//               the path without its slash: registry, legal, ...), as the ids of the app are (README "Ids").
//   holds       the first sentence or clause of "What it holds", word for word (code marks dropped, the first
//               letter in upper case as the screens write it).
//   operations  the number in the Operations column.
//   doors       MCP and OpenAPI: every catalogue company says each of its systems has its own MCP address and its
//               own OpenAPI document (checked below).
// Thornmere and Tarnwell Group are drawn (screens 1 and 13): their systems.json come from the specs
// (tools/seed-company-overview.ts); this script only checks their counts against the catalogue.
// The counts must add up to the row of screen 7 (companies.json: systems, operations). Where they do not, screen 7's
// numbers stay in the row and the script prints the difference (none on 23 Dec 2026).
//
//   node tools/seed-company-systems.ts [--force] [--check]
//
// Reads the catalogue only through `git -C <clone> show origin/main:<path>`; never writes there.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CompanyRow, CompanySystem } from '../shared/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = process.env.SICAYA_CATALOG ?? 'katonic-agent-catalog';
const force = process.argv.includes('--force');
const checkOnly = process.argv.includes('--check');
const DRAWN = new Set(['thornmere', 'tarnwell']);

function catalogShow(rel: string): string {
  return execFileSync('git', ['-C', CATALOG, 'show', `origin/main:${rel}`], {
    encoding: 'utf8',
    env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    maxBuffer: 32 * 1024 * 1024,
  });
}

function catalogCommit(): string {
  return execFileSync('git', ['-C', CATALOG, 'rev-parse', '--short', 'origin/main'], { encoding: 'utf8' }).trim();
}

interface ReadmeSystem {
  name: string;
  path: string;
  holds: string;
  operations: number;
}

/** The systems table of a README: the first table whose head is System | Path | What it holds | Operations (or 系统/系統/システム). */
function readmeSystems(md: string): ReadmeSystem[] {
  const lines = md.split(/\r?\n/);
  const head = lines.findIndex((l) => /^\|\s*(System|系统|系統|システム)\s*\|/.test(l));
  if (head < 0) throw new Error('No systems table.');
  const out: ReadmeSystem[] = [];
  for (let i = head + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    // A cell may hold an escaped bar (\|); the operations are the last cell.
    const cells = lines[i].split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replace(/\\\|/g, '|'));
    if (cells.length < 4) throw new Error(`A row with ${cells.length} cells: ${lines[i]}`);
    const ops = /^(\d+)/.exec(cells[cells.length - 1]);
    if (!ops) throw new Error(`No operations count in: ${lines[i]}`);
    out.push({ name: cells[0], path: cells[1].replace(/`/g, ''), holds: cells.slice(2, -1).join(' | '), operations: Number(ops[1]) });
  }
  return out;
}

/** The first sentence or clause, word for word: up to the first ". " before a capital, or the first "; ", "；", "。". */
function firstPart(text: string): string {
  const plain = text.replace(/`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
  const cut = plain.split(/(?<=[^A-Z.]{2})\. (?=[A-Z])|; |；|。/)[0].replace(/[.。]$/, '').trim();
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}

const isAscii = (s: string) => /^[a-z0-9_-]+$/.test(s);

const rows = JSON.parse(fs.readFileSync(path.join(root, 'server/data/companies.json'), 'utf8')) as CompanyRow[];
const commit = catalogCommit();
const differences: string[] = [];

for (const row of rows) {
  if (!row.catalogFolder) {
    console.log(`${row.id}: no catalogue folder, left out.`);
    continue;
  }
  const md = catalogShow(`${row.catalogFolder}/README.md`);
  if (!/MCP address/.test(md) || !/OpenAPI/.test(md)) throw new Error(`${row.id}: the README does not say each system has an MCP address and an OpenAPI document.`);
  const found = readmeSystems(md);
  const sum = found.reduce((n, s) => n + s.operations, 0);
  if (found.length !== row.systems || sum !== row.operations) {
    differences.push(`${row.id}: catalogue ${found.length} systems, ${sum} operations; screen 7 ${row.systems}, ${row.operations}`);
  }
  if (DRAWN.has(row.id)) {
    const drawn = JSON.parse(fs.readFileSync(path.join(root, `server/data/companies/${row.id}/systems.json`), 'utf8')) as { systemList: CompanySystem[] };
    const a = drawn.systemList.map((s) => `${s.id}:${s.operations}`).join(' ');
    const b = found.map((s) => `${s.name}:${s.operations}`).join(' ');
    if (a !== b) differences.push(`${row.id}: drawn systems ${a} differ from the catalogue ${b}`);
    continue;
  }
  const systemList: CompanySystem[] = found.map((s) => ({
    id: isAscii(s.name) ? s.name : s.path.replace(/^\//, ''),
    holds: firstPart(s.holds),
    operations: s.operations,
    doors: ['MCP', 'OpenAPI'],
  }));
  for (const s of systemList) {
    if (!isAscii(s.id)) throw new Error(`${row.id}: no plain id for a system (${s.id}).`);
    if (/[\u2013\u2014]/.test(s.holds)) throw new Error(`${row.id}/${s.id}: a dash the Words rules forbid.`);
  }
  if (checkOnly) continue;
  const rel = `server/data/companies/${row.id}/systems.json`;
  const file = path.join(root, rel);
  if (fs.existsSync(file) && !force) {
    console.error(`${rel} exists; pass --force to overwrite it.`);
    continue;
  }
  const value = {
    _source: `Catalogue ${CATALOG} at origin/main ${commit}, ${row.catalogFolder}/README.md, the systems table: name (or path for systems named in Chinese), the first sentence or clause of "What it holds", Operations. Written by tools/seed-company-systems.ts.`,
    systemList,
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  console.log(`Wrote ${rel} (${systemList.length} systems, ${sum} operations)`);
}

if (differences.length) {
  console.log('Differences with screen 7 (its numbers stay):');
  for (const d of differences) console.log(`  ${d}`);
} else console.log('Every company adds up to the numbers of screen 7.');
