// Builder A2. Writes the data of the Connect and Look inside tabs from the catalogue (READ ONLY):
//   server/data/connect/<companyId>.json   the tools (operation names) of every system of every company, in the
//                                          order of the system's OpenAPI document; the named doors drawn on screen 14;
//                                          the seed of the connection (chosen systems, doors, calls) of screens 2 and 14
//   server/data/records/thornmere/<system>.json   the starting records of Thornmere Mutual Insurance
//   server/data/inside/thornmere.json      what Look inside shows beside a record (screen 11): related tables
//
//   node tools/seed-connect.ts
//   SICAYA_CATALOG=<path>   the catalogue clone (default katonic-agent-catalog)
//
// How: `git archive origin/main demo-*` (a read; nothing is written in the catalogue) into a folder inside the
// project, .a2-extract, removed at the end. Python (installed, with fastapi) builds each company's app in memory,
// no server is started and nothing listens, and reads each system's OpenAPI document: its operation ids are the
// tools of the system's MCP door (the catalogue builds the MCP tool list from that document). For Thornmere the
// seed functions of demo-insurer are called with its company date 26 Nov 2026 and the record sets written per
// system, as seed.py composes them. Every file written says where it came from in `_source`.
// Checks before writing: servicing's 30 tools and the record BRK-7503 equal screens 2 and 11; tool counts equal the
// operations of companies/<id>/systems.json where A1 has written it.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = process.env.SICAYA_CATALOG ?? 'katonic-agent-catalog';
const extract = path.join(root, '.a2-extract');
const dataDir = path.join(root, 'server', 'data');

function git(args: string[]): string {
  const r = spawnSync('git', ['-C', catalog, ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}

const head = git(['rev-parse', 'origin/main']).trim();

const PY_TOOLS = String.raw`
import sys, json, importlib, io, contextlib, os
folder, pkg = sys.argv[1], sys.argv[2]
sys.path.insert(0, folder)
from starlette.routing import Mount
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    mod = importlib.import_module(pkg + '.app')
    app = mod.create_app()
out = {}
for r in app.routes:
    if isinstance(r, Mount):
        try:
            doc = r.app.openapi()
        except Exception:
            continue
        ops = []
        for p in doc.get('paths', {}).values():
            for op in p.values():
                if isinstance(op, dict) and op.get('operationId'):
                    ops.append(op['operationId'])
        out[r.path.strip('/')] = ops
sys.stdout.write(json.dumps(out))
`;

const PY_INSURER = String.raw`
import sys, json, copy
sys.path.insert(0, sys.argv[1])
from datetime import date
from insurer import seed as S
from insurer.seed_claims import CHECKLISTS, HANDLING_GUIDE, LETTER_TEMPLATES
from insurer.seed_policy import WORDINGS
today = date(2026, 11, 26)
policies = S.build_policies(today)
claims = S.build_claims(today)
customers = S.build_customers(today, policies)
billing = S.build_billing(today, policies)
money = S.build_claim_money(today, claims)
tx = S.build_policy_transactions(today, policies)
groups = {
  'policy': {'wordings': copy.deepcopy(WORDINGS), 'policies': policies, 'policy_transactions': tx},
  'claims': {'claims': claims, 'claim_money': money, 'loss_reports': S.build_loss_reports(today),
             'claim_checklists': copy.deepcopy(CHECKLISTS), 'handling_guide': copy.deepcopy(HANDLING_GUIDE),
             'letter_templates': copy.deepcopy(LETTER_TEMPLATES)},
  'health': S.build_health(today),
  'underwriting': S.build_underwriting(today),
  'investigations': S.build_investigations(today),
  'servicing': S.build_servicing(today),
  'conduct': S.build_conduct(today),
  'reinsurance': S.build_reinsurance(today),
  'portfolio': S.build_portfolio(today),
  'billing': billing,
  'data': S.build_data_services(today, policies, claims),
  'customers': {'cu_customers': customers},
  'documents': S.build_documents(today, customers),
  'ledger': S.build_ledger(today, billing['bl_payments'], money),
  'producers': S.build_producers(today, policies, tx),
  'reserving': S.build_reserving(today),
  'returns': S.build_returns(today, {'policies': policies, 'policy_transactions': tx, 'claims': claims, 'claim_money': money}),
  'quotes': S.build_quotes(today),
}
whole = S.build_all(today)
seen = set(k for g in groups.values() for k in g)
missing = [k for k in whole if k not in seen]
sys.stdout.write(json.dumps({'groups': groups, 'missing': missing, 'keys': list(whole.keys())}, default=str))
`;

function python(script: string, args: string[], cwd: string): string {
  const file = path.join(extract, `_a2_${Math.abs(hash(script))}.py`);
  fs.writeFileSync(file, script);
  const r = spawnSync('python', ['-I', file, ...args], { cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' } });
  if (r.status !== 0) throw new Error(`python failed in ${cwd}: ${r.stderr.slice(-2000)}`);
  return r.stdout;
}

function hash(s: string): number {
  let h = 0;
  for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return h;
}

function writeJson(rel: string, value: unknown) {
  const file = path.join(dataDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function readJson<T>(rel: string): T | undefined {
  const file = path.join(dataDir, rel);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as T) : undefined;
}

// ---------------------------------------------------------------- the drawn facts (checks and screen-only data)

const spec = (name: string) => JSON.parse(fs.readFileSync(path.join(root, 'design', 'spec', `${name}.json`), 'utf8'));
const connectSpec = spec('Connect');
const namedSpec = spec('ConnectNamed');
const insideSpec = spec('LookInside');
const listOf = (s: { data: { lists: { id: string; items: string[] }[] } }, id: string) => s.data.lists.find((l) => l.id === id)!.items;
const factOf = (s: { data: { facts: { label: string; value: string }[] } }, label: string) => s.data.facts.find((f) => f.label === label)!.value;

// ---------------------------------------------------------------- extract

fs.rmSync(extract, { recursive: true, force: true });
fs.mkdirSync(extract, { recursive: true });
try {
  const companies = JSON.parse(fs.readFileSync(path.join(dataDir, 'companies.json'), 'utf8')) as { id: string; name: string; catalogFolder: string | null }[];
  const folders = [...new Set(companies.map((c) => c.catalogFolder).filter((f): f is string => !!f))];
  const tar = spawnSync('git', ['-C', catalog, 'archive', '--format=tar', 'origin/main', ...folders], { maxBuffer: 1024 * 1024 * 1024 });
  if (tar.status !== 0) throw new Error(`git archive failed: ${tar.stderr}`);
  const tarFile = path.join(extract, 'catalog.tar');
  fs.writeFileSync(tarFile, tar.stdout);
  const x = spawnSync('tar', ['-xf', 'catalog.tar'], { cwd: extract, encoding: 'utf8' });
  if (x.status !== 0) throw new Error(`tar failed: ${x.stderr}`);
  fs.rmSync(tarFile);

  // ---------------------------------------------------------------- tools per system
  const toolsByFolder = new Map<string, Record<string, string[]>>();
  for (const folder of folders) {
    const dir = path.join(extract, folder);
    const pkg = fs.readdirSync(dir, { withFileTypes: true }).find((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'app.py')))?.name;
    if (!pkg) {
      console.warn(`${folder}: no package with app.py; no tools.`);
      continue;
    }
    toolsByFolder.set(folder, JSON.parse(python(PY_TOOLS, [dir, pkg], dir)));
    console.log(`${folder}: ${Object.keys(toolsByFolder.get(folder)!).length} systems`);
  }

  // Check: the 30 tools of servicing on screen 2.
  const servicing = toolsByFolder.get('demo-insurer')?.servicing ?? [];
  if (JSON.stringify(servicing) !== JSON.stringify(listOf(connectSpec, 'tools'))) throw new Error('The tools of servicing differ from screen 2.');

  for (const c of companies) {
    const tools = c.catalogFolder ? toolsByFolder.get(c.catalogFolder) : undefined;
    const systemsFile = readJson<{ systemList?: { id: string; operations: number }[] }>(`companies/${c.id}/systems.json`);
    for (const s of systemsFile?.systemList ?? []) {
      const n = tools?.[s.id]?.length;
      if (n !== undefined && n !== s.operations) console.warn(`${c.id}/${s.id}: ${n} tools in the catalogue, ${s.operations} operations in systems.json.`);
      if (n === undefined) console.warn(`${c.id}/${s.id}: no tools found in the catalogue.`);
    }
    const out: Record<string, unknown> = {
      _source: `Tools: the operation ids of each system's OpenAPI document in the catalogue ${catalog} at origin/main ${head}, folder ${c.catalogFolder ?? '(none)'}, built in memory by tools/seed-connect.ts (the catalogue makes its MCP tools from that document). Doors, seed and calls: the screens named in each part.`,
      systems: Object.fromEntries(Object.entries(tools ?? {}).map(([k, v]) => [k, { tools: v }])),
      seed: { chosen: [] as string[], doors: {} as Record<string, string>, calls: { firstAt: null, rows: [] } },
    };
    if (c.id === 'thornmere') {
      const call = connectSpec.data.tables.find((t: { id: string }) => t.id === 'calls').rows[0];
      out.seed = {
        _source: 'Screen 2 (design/spec/Connect.json): servicing chosen, one call received at 21:00.',
        chosen: ['servicing'],
        doors: {},
        calls: { firstAt: factOf(connectSpec, 'First call').match(/at (\d\d:\d\d)/)![1], rows: [{ operation: call[0], system: call[1], door: call[2], outcome: call[3] }] },
      };
    }
    if (c.id === 'tarnwell') {
      const toolsLine = factOf(namedSpec, 'Zendesk door').split('; ');
      out.seed = { _source: 'Screen 14 (design/spec/ConnectNamed.json): support chosen through its Zendesk door; screen 14 draws no call.', chosen: ['support'], doors: { support: 'zendesk' }, calls: { firstAt: null, rows: [] } };
      out.doors = {
        _source: 'Screen 14 (design/spec/ConnectNamed.json): the Zendesk door of support, its line, its 34 tools and the note under them.',
        support: {
          zendesk: { description: toolsLine[0], toolsLine: toolsLine[1], note: factOf(namedSpec, 'Side note'), tools: listOf(namedSpec, 'tools') },
        },
      };
    }
    writeJson(`connect/${c.id}.json`, out);
  }

  // ---------------------------------------------------------------- Thornmere's records
  const ins = JSON.parse(python(PY_INSURER, [path.join(extract, 'demo-insurer')], path.join(extract, 'demo-insurer'))) as {
    groups: Record<string, Record<string, unknown>>;
    missing: string[];
    keys: string[];
  };
  if (ins.missing.length) throw new Error(`Record sets of seed.py with no system: ${ins.missing.join(', ')}`);
  const drawnSystems = listOf(insideSpec, 'systems');
  const drawnServicingSets = listOf(insideSpec, 'record-sets-of-servicing');
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const src = `The seed of ${catalog} at origin/main ${head}, demo-insurer/insurer/seed*.py, called with the company date 2026-11-26 by tools/seed-connect.ts, grouped by system as seed.py composes them.`;

  /** A record set of the seed as { id, idField, records }. */
  function toSet(id: string, value: unknown) {
    if (isObj(value) && Object.values(value).length && Object.values(value).every(isObj)) {
      const entries = Object.entries(value as Record<string, Record<string, unknown>>);
      const [k0, v0] = entries[0];
      const idField = Object.keys(v0).find((f) => v0[f] === k0);
      if (idField && entries.every(([k, v]) => v[idField] === k)) return { id, idField, records: entries.map(([, v]) => v) };
      return { id, idField: 'key', records: entries.map(([k, v]) => ({ key: k, ...v })) };
    }
    if (Array.isArray(value) && value.every(isObj)) {
      const first = value[0] as Record<string, unknown> | undefined;
      const idField = first ? Object.keys(first).find((f) => /(^id$|_id$)/.test(f) && new Set(value.map((r) => (r as Record<string, unknown>)[f])).size === value.length) : undefined;
      if (idField) return { id, idField, records: value };
      return { id, idField: 'row', records: value.map((r, i) => ({ row: String(i + 1), ...(r as object) })) };
    }
    if (isObj(value) && Object.keys(value).length === 0) return { id, idField: 'id', records: [] };
    // One object (a guide, a method): one record named after its set.
    return { id, idField: 'record', records: [{ record: id, ...(isObj(value) ? value : { value }) }] };
  }

  const recDir = path.join(dataDir, 'records', 'thornmere');
  fs.mkdirSync(recDir, { recursive: true });
  for (const f of fs.readdirSync(recDir)) if (f.endsWith('.json')) fs.rmSync(path.join(recDir, f));
  const producers = ins.groups.producers.pd_producers as Record<string, { name: string; address: string; contact: string; policies: string[] }>;
  const policies = ins.groups.policy.policies as Record<string, Record<string, unknown>>;
  const claims = ins.groups.claims.claims as Record<string, Record<string, unknown>>;
  const related: Record<string, unknown> = {};
  for (const system of drawnSystems) {
    const group = ins.groups[system];
    if (!group) throw new Error(`No seed group for system ${system}.`);
    let sets = Object.entries(group).map(([k, v]) => toSet(k, v));
    if (system === 'servicing') {
      // Screen 11 draws the record sets of servicing in this order. sv_policy_terms and sv_claims are not record
      // sets of the seed (servicing reads policies and claims from the policy and claims systems): they stay empty.
      const brokers = group.sv_brokers as Record<string, { broker_id: string; call_back_requests: unknown[] }>;
      const brokerSet = {
        id: 'sv_brokers',
        idField: 'broker_id',
        records: Object.values(brokers).map((b) => {
          const p = producers[b.broker_id];
          return { broker_id: b.broker_id, name: p.name, address: p.address, contact: p.contact, policies_placed_count: p.policies.length, call_back_requests: b.call_back_requests };
        }),
      };
      sets = drawnServicingSets.map((id) => (id === 'sv_brokers' ? brokerSet : (sets.find((s) => s.id === id) ?? { id, idField: 'id', records: [] })));
      for (const b of brokerSet.records) {
        const rows = producers[b.broker_id].policies.map((pid) => {
          const p = policies[pid];
          const on = Object.values(claims).filter((c) => c.policy_id === pid).map((c) => String(c.claim_id));
          return [pid, p.holder, p.product, p.status, p.period_start, p.period_end, on.length ? on.join(', ') : 'No claim'];
        });
        related[`servicing/sv_brokers/${b.broker_id}`] = [
          {
            title: "Policies in this broker's book",
            columns: ['policy_id', 'holder', 'product', 'status', 'period_start', 'period_end', 'claims'],
            rows,
            // Screen 11's sentence, true only of a book of two policies.
            note: rows.length === 2 ? factOf(insideSpec, 'Policies note') : undefined,
          },
        ];
      }
    }
    writeJson(`records/thornmere/${system}.json`, { _source: src, sets });
  }
  // Check: BRK-7503 and its book equal screen 11.
  const brk = (readJson<{ sets: { id: string; records: Record<string, unknown>[] }[] }>('records/thornmere/servicing.json')!.sets.find((s) => s.id === 'sv_brokers')!.records).find((r) => r.broker_id === 'BRK-7503')!;
  const drawnFields = insideSpec.data.tables.find((t: { id: string }) => t.id === 'record-fields').rows as string[][];
  if (JSON.stringify(drawnFields) !== JSON.stringify(Object.entries(brk).filter(([k]) => k !== 'call_back_requests').map(([k, v]) => [k, String(v)]))) throw new Error('BRK-7503 differs from screen 11.');
  const book = (related['servicing/sv_brokers/BRK-7503'] as { rows: string[][] }[])[0].rows;
  if (JSON.stringify(book) !== JSON.stringify(insideSpec.data.tables.find((t: { id: string }) => t.id === 'broker-policies').rows)) throw new Error("BRK-7503's book differs from screen 11.");
  const cb = insideSpec.data.tables.find((t: { id: string }) => t.id === 'call-backs');
  writeJson('inside/thornmere.json', {
    _source: `Related tables: policies of the policy system and claims of the claims system in ${src} Columns of call_back_requests and the sentences: screen 11 (design/spec/LookInside.json).`,
    related,
    // Which fields of an array show in its table (screen 11 draws five of the six fields of a call-back request).
    arrayColumns: { 'servicing/sv_brokers/call_back_requests': cb.columns },
    arrayTitles: { 'servicing/sv_brokers/call_back_requests': 'Call-back requests' },
    // The line under an array table when the starting data holds none (screen 11).
    beforeRun: { 'servicing/sv_brokers/call_back_requests': factOf(insideSpec, 'Before the run') },
  });
  const size = fs.readdirSync(recDir).reduce((n, f) => n + fs.statSync(path.join(recDir, f)).size, 0);
  console.log(`Wrote connect/<id>.json for ${companies.length} companies, ${drawnSystems.length} record files of thornmere (${Math.round(size / 1024)} KB), inside/thornmere.json.`);
} finally {
  fs.rmSync(extract, { recursive: true, force: true });
}
