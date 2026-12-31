// Writes server/data/companies/thornmere/cases.json: every case of the 31 templates of the Insurance pack,
// built against Thornmere Mutual Insurance, read from the catalogue (READ ONLY, through git show on origin/main:
// insurance/agents/<folder>/tests.yaml). Done once by the lead; builder A2 owns the result from now on and may
// add fields and cases, never change an id.
//
//   node tools/seed-cases.ts            write the file (refuses to overwrite)
//   node tools/seed-cases.ts --force    overwrite
//   SICAYA_CATALOG=<path>               the catalogue clone (default katonic-agent-catalog)
//
// Id (shared/ids.ts, ruling 1): the id the test names in brackets at its end, in lower case (BQ-7606 -> bq-7606);
// a test with none gets <template id>-<n>, n its 1-based place in tests.yaml (broker-query-1). Ref: the shown id
// or null ("No id"). Checks: the test name without the bracket. Set: the template id.
// The Broker Query set is checked against the cases table of screen 3 (words and order) before anything is written.
//
//   node tools/seed-cases.ts --others [--force]
//                                       write companies/<id>/cases.json for every other company that templates.json
//                                       names, from each template's <catalogPath>/tests.yaml (A2, review round 1: the
//                                       template pages say the cases are planted in the company, so the company holds
//                                       them). The count of each template must equal its `cases`; ids must be unique.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { caseIdFor } from '../shared/ids.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = process.env.SICAYA_CATALOG ?? 'katonic-agent-catalog';

/** Read a file of the catalogue at origin/main, or list a folder. Never writes there. */
export function catalogShow(rel: string): string {
  const r = spawnSync('git', ['-C', catalog, 'show', `origin/main:${rel}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git show origin/main:${rel} failed: ${r.stderr}`);
  return r.stdout;
}

export function catalogFolders(rel: string): string[] {
  const r = spawnSync('git', ['-C', catalog, 'ls-tree', '--name-only', `origin/main:${rel}`], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ls-tree origin/main:${rel} failed: ${r.stderr}`);
  return r.stdout.trim().split('\n').filter(Boolean);
}

/** The test names of a tests.yaml, in order (the `- name:` items of `tests:`, indented 0 or 2 spaces). */
export function testNames(yaml: string): string[] {
  const out: string[] = [];
  let inTests = false;
  for (const line of yaml.split(/\r?\n/)) {
    if (/^tests:\s*$/.test(line)) inTests = true;
    else if (/^[A-Za-z_]/.test(line)) inTests = false;
    const m = inTests ? line.match(/^(?: {2})?- name:\s*(.+?)\s*$/) : null;
    if (m) out.push(m[1].replace(/^(['"])(.*)\1$/, '$2'));
  }
  return out;
}

export interface SeedCase {
  id: string;
  ref: string | null;
  checks: string;
  set: string;
}

export function casesOfTemplate(templateId: string, folder: string): SeedCase[] {
  return casesAt(templateId, `insurance/agents/${folder}`);
}

/** The cases of a template from <catalogPath>/tests.yaml. */
export function casesAt(templateId: string, catalogPath: string): SeedCase[] {
  return testNames(catalogShow(`${catalogPath}/tests.yaml`)).map((name, i) => {
    const m = name.match(/^(.*?)\s*\(([A-Z]+-\d+)\)$/);
    const ref = m ? m[2] : null;
    return { id: caseIdFor(ref, templateId, i + 1), ref, checks: m ? m[1] : name, set: templateId };
  });
}

/** The cases table of screen 3, as [ref or null, checks]. */
export function casesFromScreen(): [string | null, string][] {
  const raw = fs.readFileSync(path.join(root, 'design', 'screens', 'Cases.dc.html'), 'utf8');
  const $ = cheerio.load(raw);
  const text = (el: Parameters<typeof $>[0]) => $(el).text().replace(/\s+/g, ' ').trim();
  const table = $('table')
    .toArray()
    .find((t) => $(t).find('thead th').toArray().map(text).slice(1, 3).join('|') === 'Case|What it checks');
  if (!table) throw new Error('The cases table was not found on the screen.');
  return $(table)
    .find('tbody tr')
    .toArray()
    .map((tr) => {
      const [, ref, checks] = $(tr).children('th,td').toArray().map(text);
      return [ref === 'No id' ? null : ref, checks];
    });
}

type TemplateRow = { id: string; pack: string; companyId: string; cases: number; catalogPath?: string };

/** --others: the cases of every company but Thornmere, one file per company, in the order of templates.json. */
function writeOthers() {
  const templates = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'templates.json'), 'utf8')) as TemplateRow[];
  const byCompany = new Map<string, TemplateRow[]>();
  for (const t of templates) if (t.companyId !== 'thornmere') byCompany.set(t.companyId, [...(byCompany.get(t.companyId) ?? []), t]);
  for (const [companyId, list] of byCompany) {
    const out = path.join(root, 'server', 'data', 'companies', companyId, 'cases.json');
    if (fs.existsSync(out) && !process.argv.includes('--force')) {
      console.error(`${path.relative(root, out)} exists; pass --force to overwrite it.`);
      process.exit(1);
    }
    const cases: SeedCase[] = [];
    for (const t of list) {
      if (!t.catalogPath) throw new Error(`${t.id}: no catalogPath in templates.json.`);
      const own = casesAt(t.id, t.catalogPath);
      if (own.length !== t.cases) throw new Error(`${t.id}: ${own.length} tests in the catalogue, ${t.cases} in templates.json.`);
      cases.push(...own);
    }
    const ids = new Set(cases.map((c) => c.id));
    if (ids.size !== cases.length) throw new Error(`${companyId}: two cases have the same id.`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify({ cases }, null, 2) + '\n');
    console.log(`Wrote ${cases.length} cases of ${list.length} templates to ${path.relative(root, out)}.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--others')) {
  writeOthers();
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'server', 'data', 'companies', 'thornmere', 'cases.json');
  if (fs.existsSync(out) && !process.argv.includes('--force')) {
    console.error(`${path.relative(root, out)} exists; pass --force to overwrite it.`);
    process.exit(1);
  }
  const templates = (JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'templates.json'), 'utf8')) as { id: string; pack: string; companyId: string; cases: number }[]).filter(
    (t) => t.companyId === 'thornmere',
  );
  const folders = catalogFolders('insurance/agents');
  const squash = (s: string) => s.replace(/-/g, '');
  const cases: SeedCase[] = [];
  for (const t of templates) {
    const folder = folders.find((f) => f === t.id) ?? folders.find((f) => squash(f) === squash(t.id));
    if (!folder) throw new Error(`No catalogue folder for template ${t.id}.`);
    const list = casesOfTemplate(t.id, folder);
    if (list.length !== t.cases) throw new Error(`${t.id}: ${list.length} tests in the catalogue, ${t.cases} on screen 8.`);
    cases.push(...list);
  }
  const ids = new Set(cases.map((c) => c.id));
  if (ids.size !== cases.length) throw new Error('Two cases have the same id.');
  const bq = cases.filter((c) => c.set === 'broker-query').map((c) => [c.ref, c.checks]);
  if (JSON.stringify(bq) !== JSON.stringify(casesFromScreen())) throw new Error('The Broker Query cases differ from screen 3.');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ cases }, null, 2) + '\n');
  console.log(`Wrote ${cases.length} cases of ${templates.length} templates to ${path.relative(root, out)}.`);
}
