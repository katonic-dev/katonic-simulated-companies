// Builder C2. Writes the data of screens 8 and 9 from the screens and from the catalogue (READ ONLY, through
// `git show origin/main:<path>` and `git ls-tree`; nothing is ever written there):
//
//   server/data/packs.json               the Packs list of screen 8: groups, names, counts in the screen's order,
//                                        each pack with its catalogue folder and the company it is built against
//   server/data/templates.json           644 templates: the 31 Insurance rows exactly as screen 8 draws them, the
//                                        other 24 packs from the catalogue (name, area, what it does, kind, cases)
//   server/data/templates/<id>.json      the detail of screen 9 for every template: Broker Query as screen 9 draws it
//                                        (design/spec/Template.json) with all its instructions lines from the
//                                        catalogue; every other template from its catalogue folder
//
//   node tools/catalog-templates.ts            check, then write
//   node tools/catalog-templates.ts --check    check only, write nothing
//   SICAYA_CATALOG=<path>                      the catalogue clone (default katonic-agent-catalog)
//
// Every file written carries `_source` (each template row too, as templates.json is a list).
//
// How a catalogue folder <pack>/agents/<folder>/ becomes a row (each rule is checked against the 31 rows of screen 8):
//   name        agent.yaml name
//   area        agent.yaml area
//   whatItDoes  the first sentence of agent.yaml summary, with the next one added while the text is under 40
//               characters ("For servicing staff. Reads ...")
//   kind        agent.yaml platform.kind: chat -> "Chat", workflow -> "Workflow", team -> "Team"
//   cases       the number of tests in tests.yaml
//   order       Insurance: the order of screen 8; the others: the order of the pack's README table of agents,
//               then any folder it does not list, by name
// Ids (shared/ids.ts): slugId(name); the Insurance ids stay as seeded. A name with no latin letters (the Chinese
// packs) uses the catalogue id; an id already taken gets the pack id in front (banking-complaint-handling).
//
// Detail (screen 9): kindLabel "Chat agent" (platform.kind chat) or the Kind word of screen 8; description = summary;
// startedBy, meetsPeopleThrough from agent.yaml; builtAgainst "<company>, simulated"; needs = needs (label, kind
// "API" for api, required Yes or No); tools = the operations of the needs in order, the system whose OpenAPI
// operations hold it (server/data/connect/<company>.json, A2's copy of the catalogue), else the one the need's id names; effect Read, or Draft for a change that waits for nobody, or
// "Waits for approval"; toolsNote only where every tool reads or drafts and one drafts; instructions = instructions.md
// line by line (12 shown); doesNotDo = the bullet lines of the README section "What it does not do" (6 shown).

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { slugId } from '../shared/ids.ts';
import { templatesFromScreen } from './seed-templates.ts';
import type { Pack, Template, TemplateDetail, TemplateLines, TemplateNeed, TemplateTool } from '../shared/types.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = process.env.SICAYA_CATALOG ?? 'katonic-agent-catalog';
const dataDir = path.join(root, 'server', 'data');

/* ---------- reading the catalogue (read only) ---------- */

function git(args: string[]): string {
  const r = spawnSync('git', ['-C', catalog, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}
/** Every file of the pack folders at origin/main, read in one `git cat-file --batch` (read only). */
const files = new Map<string, string>();
function preload(folders: string[]) {
  const paths = git(['ls-tree', '-r', '--name-only', 'origin/main', ...folders])
    .split('\n')
    .filter((p) => /^[^/]+\/(README\.md|agents\/[^/]+\/(agent\.yaml|tests\.yaml|instructions\.md|README\.md))$/.test(p));
  const r = spawnSync('git', ['-C', catalog, 'cat-file', '--batch'], { input: paths.map((p) => `origin/main:${p}`).join('\n') + '\n', maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git cat-file failed: ${r.stderr}`);
  const buf = r.stdout as Buffer;
  let at = 0;
  for (const p of paths) {
    const nl = buf.indexOf(10, at);
    const head = buf.subarray(at, nl).toString('utf8');
    const size = Number(head.split(' ')[2]);
    if (!/ blob \d+$/.test(head)) throw new Error(`git cat-file: ${head} for ${p}`);
    files.set(p, buf.subarray(nl + 1, nl + 1 + size).toString('utf8').replace(/\r/g, ''));
    at = nl + 1 + size + 1;
  }
}
const showIfExists = (rel: string) => files.get(rel) ?? null;
const show = (rel: string) => {
  const t = files.get(rel);
  if (t === undefined) throw new Error(`The catalogue holds no ${rel}.`);
  return t;
};
const lsTree = (rel: string) => [...new Set([...files.keys()].filter((p) => p.startsWith(rel + '/')).map((p) => p.slice(rel.length + 1).split('/')[0]))].sort();
const commit = () => git(['rev-parse', '--short', 'origin/main']).trim();

/* ---------- a small reader for the agent.yaml shapes of the catalogue ---------- */

const unquote = (s: string) => s.replace(/^(['"])(.*)\1$/, '$2');
/** A plain scalar without its trailing comment. */
const plain = (s: string) => unquote(s.replace(/\s+#.*$/, '').trim());

/** The lines of a top-level block `key:` up to the next top-level key. */
function block(y: string, key: string): string[] {
  const lines = y.split('\n');
  const i = lines.findIndex((l) => new RegExp(`^${key}:`).test(l));
  if (i < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(i + 1)) {
    if (/^[A-Za-z_]/.test(l)) break;
    out.push(l);
  }
  return out;
}

/** A scalar `key: value` at a given indent, with folded (`>`) and literal (`|`) blocks. */
function scalarIn(lines: string[], key: string, indent = ''): string | undefined {
  const i = lines.findIndex((l) => l.startsWith(`${indent}${key}:`) && /^\s*$/.test(l.slice(0, indent.length)));
  if (i < 0) return undefined;
  const rest = lines[i].slice(indent.length + key.length + 1).trim();
  if (/^[>|][-+]?(\s+#.*)?$/.test(rest)) {
    const folded = rest.startsWith('>');
    const body: string[] = [];
    for (const l of lines.slice(i + 1)) {
      if (l.trim() !== '' && l.length - l.trimStart().length <= indent.length) break;
      body.push(l.trim());
    }
    while (body.length && body[body.length - 1] === '') body.pop();
    return folded ? body.join(' ').replace(/ {2,}/g, ' ').trim() : body.join('\n');
  }
  return plain(rest);
}
const scalar = (y: string, key: string) => scalarIn(y.split('\n'), key);

const inlineList = (s: string | undefined) =>
  s && s.startsWith('[')
    ? s
        .slice(1, s.lastIndexOf(']'))
        .split(',')
        .map((x) => plain(x))
        .filter(Boolean)
    : [];

interface RawNeed {
  id: string;
  kind: string;
  required: boolean;
  label: string;
  operations: string[];
}

function needsOf(y: string): RawNeed[] {
  const lines = block(y, 'needs');
  const first = lines.find((l) => /^\s*- /.test(l));
  if (!first) return [];
  const base = first.length - first.trimStart().length;
  const key = ' '.repeat(base + 2);
  const items: string[][] = [];
  for (const l of lines) {
    if (l.startsWith(' '.repeat(base) + '- ') && l.length - l.trimStart().length === base) items.push([key + l.slice(base + 2)]);
    else if (items.length) items[items.length - 1].push(l);
  }
  const indentOf = (l: string) => l.length - l.trimStart().length;
  return items.map((it) => {
    const ops: string[] = [];
    const k = it.findIndex((l) => l.startsWith(key + 'operations:'));
    if (k >= 0) {
      const inl = inlineList(it[k].split('operations:')[1].trim());
      if (inl.length) ops.push(...inl);
      else
        for (const l of it.slice(k + 1)) {
          if (!l.trim() || /^\s*#/.test(l)) continue;
          const m = l.match(/^\s*- (.+)$/);
          if (m && indentOf(l) >= key.length) ops.push(plain(m[1]));
          else break;
        }
    }
    return {
      id: scalarIn(it, 'id', key) ?? '',
      kind: scalarIn(it, 'kind', key) ?? '',
      required: scalarIn(it, 'required', key) === 'true',
      label: scalarIn(it, 'label', key) ?? '',
      operations: ops,
    };
  });
}

/** changes: `- {tool: x, waits_for_approval: false}` or the block form. */
function changesOf(y: string): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const lines = block(y, 'changes');
  const text = lines.join('\n');
  for (const m of text.matchAll(/\{\s*tool:\s*([\w-]+)\s*,\s*waits_for_approval:\s*(true|false)\s*\}/g)) out.set(m[1], m[2] === 'true');
  for (const m of text.matchAll(/-\s+tool:\s*([\w-]+)\s*\n\s+waits_for_approval:\s*(true|false)/g)) out.set(m[1], m[2] === 'true');
  return out;
}

function platformKind(y: string): string {
  return scalarIn(block(y, 'platform'), 'kind', '  ') ?? '';
}

function systemsOf(y: string): string[] {
  const m = y.match(/^(demo_[a-z_]+_systems):[ \t]*(.*)$/m);
  if (!m) return [];
  if (m[2].trim()) return inlineList(m[2].trim());
  return block(y, m[1])
    .map((l) => l.match(/^\s*- (.+)$/)?.[1])
    .filter((x): x is string => !!x)
    .map(plain);
}

/** The test names of a tests.yaml (the `  - name:` items of `tests:`). */
function testCount(yaml: string): number {
  let n = 0;
  let inTests = false;
  for (const line of yaml.split('\n')) {
    if (/^tests:\s*$/.test(line)) inTests = true;
    else if (/^[A-Za-z_]/.test(line)) inTests = false;
    if (inTests && /^( {2})?- name:/.test(line)) n++;
  }
  return n;
}

/* ---------- the rules ---------- */

/** The first sentence, with the next one added while the text is under 40 characters. */
export function whatItDoesOf(summary: string): string {
  const parts = summary.split(/(?<=[.?!])\s+(?=[A-Z"(])|(?<=[。！？])/).filter(Boolean);
  let out = '';
  for (const p of parts) {
    out = out ? (/[。！？]$/.test(out) ? out + p : `${out} ${p}`) : p;
    if (out.length >= 40) break;
  }
  return out.trim();
}

const KIND: Record<string, string> = { chat: 'Chat', workflow: 'Workflow', team: 'Team' };
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const needKind = (k: string) => (k === 'api' ? 'API' : upperFirst(k.replace(/_/g, ' ')));

/**
 * The system an operation belongs to: the one of the template's systems whose OpenAPI operations hold it, as
 * server/data/connect/<company>.json lists them (builder A2, read from the same catalogue); else the system the
 * need's id names ("claims-system" -> claims); else "" (the catalogue does not say).
 */
function systemFor(op: string, need: RawNeed, systems: string[], connect: Record<string, { tools?: string[] }> | undefined): string {
  const holding = Object.entries(connect ?? {})
    .filter(([, v]) => v.tools?.includes(op))
    .map(([k]) => k);
  const among = holding.filter((h) => systems.includes(h));
  if (among.length === 1) return among[0];
  if (holding.length === 1) return holding[0];
  const named = systems.filter((x) => need.id === x || need.id.startsWith(`${x}-`));
  return named.length === 1 ? named[0] : '';
}

/** The bullet lines of a README section "What it does not do" (or its Chinese heading). */
function doesNotDoOf(readme: string | null): string[] | null {
  if (!readme) return null;
  const lines = readme.split('\n');
  const i = lines.findIndex((l) => /^##\s+(What it does not do|它不做什[么麼])\s*$/.test(l));
  if (i < 0) return null;
  const out: string[] = [];
  for (const l of lines.slice(i + 1)) {
    if (/^#/.test(l)) break;
    const m = l.match(/^[-*]\s+(.*)$/);
    if (m) out.push(m[1].trim());
    else if (l.trim() && out.length && /^\s+\S/.test(l)) out[out.length - 1] += ` ${l.trim()}`;
  }
  return out.length ? out : null;
}

function linesOf(file: string, text: string | null, shown: number): TemplateLines | null {
  if (text === null) return null;
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return { file, lines, total: lines.length, shown: Math.min(shown, lines.length) };
}

/* ---------- screen 8: the packs ---------- */

interface ScreenPack {
  group: string;
  name: string;
  count: number;
}

export function packsFromScreen(): { packs: ScreenPack[]; total: number; packCount: number } {
  const $ = cheerio.load(fs.readFileSync(path.join(root, 'design', 'screens', 'Templates.dc.html'), 'utf8'));
  const text = (el: Parameters<typeof $>[0]) => $(el).text().replace(/\s+/g, ' ').trim();
  const packs: ScreenPack[] = [];
  let group = '';
  $('nav[aria-label="Packs"]')
    .children()
    .each((_, el) => {
      if (el.tagName === 'ul') {
        $(el)
          .find('a')
          .each((__, a) => {
            const [name, count] = $(a).children('span').toArray().map(text);
            packs.push({ group, name, count: Number(count) });
          });
      } else group = text(el);
    });
  const intro = $('main p').first().text();
  const m = intro.match(/^(\d+) agent templates in (\d+) packs\./);
  if (!m || packs.length !== 26) throw new Error('The Packs list or the summary line of screen 8 was not found.');
  return { packs, total: Number(m[1]), packCount: Number(m[2]) };
}

/** Pack name (screen 8) -> catalogue folder. Checked: each folder's agents name the same pack, and the counts agree. */
const FOLDER: Record<string, string> = {
  Banking: 'banking',
  Insurance: 'insurance',
  Telecom: 'telecom',
  Healthcare: 'healthcare',
  'Government and public sector': 'government',
  'Retail and restaurants': 'retail',
  Manufacturing: 'manufacturing',
  'Oil, gas and energy': 'energy',
  Utilities: 'utilities',
  'Logistics and ports': 'logistics',
  'Airlines and airports': 'aviation',
  Education: 'education',
  Finance: 'finance',
  HR: 'hr',
  Procurement: 'procurement',
  Sales: 'sales',
  'Customer service': 'customer-service',
  Legal: 'legal',
  Marketing: 'marketing',
  IT: 'it',
  Security: 'security',
  'Data and analytics': 'data-analytics',
  'Risk and compliance': 'risk-compliance',
  'China (Simplified Chinese)': 'china',
  'Taiwan (Traditional Chinese)': 'taiwan',
  'Japan (Japanese)': 'japan',
};

/* ---------- build ---------- */

interface Built {
  packs: { _source: string; groups: { name: string; packs: Pack[] }[]; total: number; packCount: number };
  templates: Template[];
  details: Map<string, TemplateDetail & { _source: string; id: string }>;
  report: string[];
}

export function build(): Built {
  const report: string[] = [];
  const at = commit();
  const companies = JSON.parse(fs.readFileSync(path.join(dataDir, 'companies.json'), 'utf8')) as { id: string; name: string; packs: { pack: string; count: number }[] }[];
  const screen = packsFromScreen();
  preload(Object.values(FOLDER));

  const packs: Pack[] = screen.packs.map((p) => {
    const company = companies.find((c) => c.packs.some((x) => x.pack === p.name));
    if (!company) throw new Error(`No company carries the pack ${p.name} in companies.json.`);
    const folder = FOLDER[p.name];
    if (!folder) throw new Error(`No catalogue folder for the pack ${p.name}.`);
    return { id: slugId(p.name), name: p.name, group: p.group, count: p.count, companyId: company.id, companyName: company.name, catalogFolder: folder };
  });

  const insuranceRows = templatesFromScreen();
  const taken = new Set(insuranceRows.map((t) => t.id));
  const templates: Template[] = [];
  const details: Built['details'] = new Map();

  for (const pack of packs) {
    const folder = pack.catalogFolder!;
    const folders = lsTree(`${folder}/agents`).filter((f) => !f.includes('.'));
    const readme = showIfExists(`${folder}/README.md`) ?? '';
    const listed = [...readme.matchAll(/^\|.*?\]\(agents\/([^/)]+)\//gm)].map((m) => m[1]).filter((f, i, a) => folders.includes(f) && a.indexOf(f) === i);
    let order = [...listed, ...folders.filter((f) => !listed.includes(f)).sort()];
    if (order.length !== pack.count) report.push(`${pack.name}: screen 8 says ${pack.count}, the catalogue holds ${order.length}; the screen's number is kept.`);
    const company = companies.find((c) => c.id === pack.companyId)!;
    // Insurance keeps the order of screen 8.
    if (pack.name === 'Insurance') {
      const at = (f: string) => insuranceRows.findIndex((r) => r.id === f || r.id.replace(/-/g, '') === f.replace(/-/g, ''));
      order = [...order].sort((a, b) => at(a) - at(b));
    }
    const connectFile = path.join(dataDir, 'connect', `${pack.companyId}.json`);
    const connect = fs.existsSync(connectFile) ? (JSON.parse(fs.readFileSync(connectFile, 'utf8')).systems as Record<string, { tools?: string[] }>) : undefined;

    for (const f of order) {
      const rel = `${folder}/agents/${f}`;
      const y = show(`${rel}/agent.yaml`);
      const tests = showIfExists(`${rel}/tests.yaml`);
      const name = scalar(y, 'name') ?? f;
      const summary = scalar(y, 'summary') ?? '';
      const pk = platformKind(y);
      const kind = KIND[pk] ?? upperFirst(pk);
      const row = {
        name,
        area: scalar(y, 'area') ?? '',
        whatItDoes: whatItDoesOf(summary),
        kind,
        cases: tests ? testCount(tests) : 0,
      };

      let t: Template;
      if (pack.name === 'Insurance') {
        const drawn = insuranceRows.find((r) => r.name === name);
        if (!drawn) throw new Error(`Insurance: ${name} is in the catalogue but not on screen 8.`);
        for (const k of ['area', 'whatItDoes', 'kind', 'cases'] as const) {
          if (drawn[k] !== row[k]) report.push(`Insurance ${name}: ${k} on screen 8 "${drawn[k]}", the catalogue rule gives "${row[k]}"; the screen is kept.`);
        }
        t = { ...drawn, catalogPath: rel, _source: `design/screens/Templates.dc.html (screen 8), checked against catalogue origin/main ${at}:${rel}` };
      } else {
        let id = slugId(name) || scalar(y, 'id') || f;
        if (taken.has(id)) id = `${pack.id}-${id}`;
        if (taken.has(id)) throw new Error(`Template id ${id} is taken twice.`);
        t = { id, ...row, pack: pack.name, packId: pack.id, companyId: pack.companyId, catalogPath: rel, _source: `catalogue origin/main ${at}:${rel} (agent.yaml, tests.yaml)` };
      }
      taken.add(t.id);
      templates.push(t);

      // Detail of screen 9.
      const needsRaw = needsOf(y);
      const systems = systemsOf(y);
      const changes = changesOf(y);
      const tools: TemplateTool[] = [];
      for (const n of needsRaw) {
        for (const op of n.operations) {
          const system = systemFor(op, n, systems, connect);
          if (tools.some((x) => x.tool === op)) continue;
          const waits = changes.get(op);
          tools.push({ tool: op, system, effect: waits === undefined ? 'Read' : waits ? 'Waits for approval' : 'Draft' });
        }
      }
      const needs: TemplateNeed[] = needsRaw.map((n) => ({ need: n.label, kind: needKind(n.kind), required: n.required ? 'Yes' : 'No' }));
      const reads = tools.every((x) => x.effect === 'Read' || x.effect === 'Draft');
      const drafts = tools.some((x) => x.effect === 'Draft');
      const meets = scalar(y, 'meets_people_through') ?? '';
      const dnd = doesNotDoOf(showIfExists(`${rel}/README.md`));
      const detail: TemplateDetail & { _source: string; id: string } = {
        _source: `catalogue origin/main ${at}:${rel} (agent.yaml, instructions.md, README.md); the system of each tool from server/data/connect/${pack.companyId}.json (the company's OpenAPI operations, same catalogue)`,
        id: t.id,
        kindLabel: pk === 'chat' ? 'Chat agent' : t.kind,
        description: summary,
        startedBy: scalar(y, 'started_by') ?? '',
        meetsPeopleThrough: upperFirst(meets.replace(/-/g, ' ')),
        builtAgainst: `${company.name}, simulated`,
        needs,
        tools,
        ...(reads && drafts ? { toolsNote: 'It reads and it drafts. It changes nothing on its own.' } : {}),
        instructions: linesOf('instructions.md', showIfExists(`${rel}/instructions.md`), 12),
        doesNotDo: dnd ? { file: 'README.md', lines: dnd, total: dnd.length, shown: Math.min(6, dnd.length) } : null,
      };
      details.set(t.id, detail);
    }
  }

  // Broker Query: screen 9 exactly (its checked spec), the catalogue only for the lines the screen does not show.
  const spec = JSON.parse(fs.readFileSync(path.join(root, 'design', 'spec', 'Template.json'), 'utf8'));
  const bq = details.get('broker-query')!;
  const fact = (label: string) => spec.data.facts.find((x: { label: string }) => x.label === label).value as string;
  const table = (id: string) => spec.data.tables.find((x: { id: string }) => x.id === id).rows as string[][];
  const drawnInstr = (spec.data.codes[0].value as string).split('\n');
  const drawnDnd = spec.data.lists.find((x: { id: string }) => x.id === 'does-not-do').items as string[];
  const screen9: TemplateDetail = {
    kindLabel: spec.data.marks[0].text,
    description: fact('description'),
    startedBy: fact('Started by'),
    meetsPeopleThrough: fact('Meets people through'),
    builtAgainst: fact('Built against'),
    needs: table('needs').map(([need, kind, required]) => ({ need, kind, required })),
    tools: table('tools').map(([tool, system, effect]) => ({ tool, system, effect })),
    toolsNote: fact('tools note'),
    instructions: { file: 'instructions.md', lines: bq.instructions!.lines, total: Number(fact('instructions source line').match(/of its (\d+) lines/)![1]), shown: drawnInstr.length },
    doesNotDo: { file: 'README.md', lines: bq.doesNotDo!.lines, total: Number(fact('does-not-do source line').match(/of (\d+) lines/)![1]), shown: drawnDnd.length },
    proofCase: 'bq-7606',
  };
  // The catalogue must agree with the screen wherever both speak.
  const same = (a: unknown, b: unknown, what: string) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) report.push(`Broker Query ${what}: screen 9 and the catalogue differ; the screen is kept.`);
  };
  same(screen9.instructions!.lines.slice(0, screen9.instructions!.shown), drawnInstr, 'first 12 instructions lines');
  same(screen9.instructions!.total, bq.instructions!.total, 'instructions line count');
  same(drawnDnd, bq.doesNotDo!.lines.slice(0, drawnDnd.length), 'does-not-do lines');
  same(screen9.doesNotDo!.total, bq.doesNotDo!.total, 'does-not-do line count');
  for (const k of ['kindLabel', 'description', 'startedBy', 'meetsPeopleThrough', 'builtAgainst', 'needs', 'tools', 'toolsNote'] as const) same(screen9[k], bq[k], k);
  details.set('broker-query', { _source: `design/spec/Template.json (screen 9); all instructions lines from catalogue origin/main ${at}:insurance/agents/broker-query/instructions.md`, id: 'broker-query', ...screen9 });

  const total = packs.reduce((n, p) => n + p.count, 0);
  if (total !== screen.total) report.push(`The pack counts of screen 8 add up to ${total}, its summary says ${screen.total}.`);
  if (templates.length !== screen.total) report.push(`The catalogue holds ${templates.length} templates, screen 8 says ${screen.total}.`);
  const groups = [...new Set(packs.map((p) => p.group))].map((name) => ({ name, packs: packs.filter((p) => p.group === name) }));
  return {
    packs: { _source: `design/screens/Templates.dc.html (screen 8: groups, names, counts, totals); folders checked against catalogue origin/main ${at}; companies from server/data/companies.json`, groups, total: screen.total, packCount: screen.packCount },
    templates,
    details,
    report,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const b = build();
  for (const line of b.report) console.log(`Note: ${line}`);
  const missingTools = [...b.details.values()].filter((d) => d.tools.some((t) => !t.system)).length;
  console.log(`${b.templates.length} templates in ${b.packs.groups.reduce((n, g) => n + g.packs.length, 0)} packs; ${missingTools} details with a tool whose system the catalogue does not name.`);
  if (process.argv.includes('--check')) process.exit(0);
  fs.writeFileSync(path.join(dataDir, 'packs.json'), JSON.stringify(b.packs, null, 2) + '\n');
  fs.writeFileSync(path.join(dataDir, 'templates.json'), JSON.stringify(b.templates, null, 2) + '\n');
  const dir = path.join(dataDir, 'templates');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json') && !b.details.has(f.slice(0, -5))) fs.rmSync(path.join(dir, f));
  for (const [id, d] of b.details) fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(d, null, 2) + '\n');
  console.log(`Wrote server/data/packs.json, server/data/templates.json and ${b.details.size} files in server/data/templates/.`);
}
