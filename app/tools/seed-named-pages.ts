// Writes the data of the Companies page and of "A company of your own" from the screens (never typed by hand).
// Owned by builder C1.
//   server/data/industries.json    { _source, industries }  the Industry options of screen 7 (Companies.dc.html),
//                                  in order, without "All industries" (the page's own word for no filter).
//   server/data/new-company.json   { _source, companies }   screen 12 (YourCompany.dc.html): the companies to start
//                                  from (only Thornmere Mutual Insurance, as drawn), the step 3 settings with their
//                                  keys, labels, values, options and help lines, the "7 more" line and the Key panel,
//                                  the products a second door can answer as (step 5) and the pair drawn as chosen,
//                                  and the Doors line of the side panel. The systems and their operations are not
//                                  here: GET /api/new-company reads them from the company's systemList (A1's data).
//
//   node tools/seed-named-pages.ts [--force]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { slugId } from '../shared/ids.ts';
import type { NewCompanySeed, ProductsAnswer, SettingField, SettingGroup } from '../shared/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

function screen(name: string) {
  const raw = fs.readFileSync(path.join(root, 'design', 'screens', `${name}.dc.html`), 'utf8');
  const inner = raw.split('<x-dc>')[1]?.split('</x-dc>')[0] ?? raw;
  return cheerio.load(inner.replace(/<helmet>[\s\S]*?<\/helmet>/, ''));
}
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function industriesFromScreen(): string[] {
  const $ = screen('Companies');
  const options = $('select#industry option').toArray().map((o) => clean($(o).text()));
  if (options[0] !== 'All industries' || options.length < 2) throw new Error('The Industry select was not found on screen 7.');
  return options.slice(1);
}

/**
 * Tarnwell Group as a second company to start from (not on the drawn screen): no settings of its own yet,
 * its second doors from its named systems, starting as Salesforce on sales and Zendesk on support.
 */
function tarnwellStart(doorsLine: string) {
  const named = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'companies', 'tarnwell', 'named.json'), 'utf8')) as { namedDoors: { system: string; products: string[] }[] };
  const order = ['sales', 'support', 'people', 'ledger', 'payables', 'receivables', 'procurement'];
  return {
    id: 'tarnwell',
    label: 'Tarnwell Group (simulated)',
    settings: [],
    secondDoors: [...named.namedDoors].sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system)).map((d) => ({ system: d.system, products: d.products })),
    pairs: [
      { system: 'sales', product: 'salesforce' },
      { system: 'support', product: 'zendesk' },
    ],
    doorsLine,
  };
}

export function newCompanyFromScreen(): NewCompanySeed {
  const $ = screen('YourCompany');
  const startFrom = $('select#start-from option').toArray().map((o) => clean($(o).text()));
  if (startFrom.length !== 1 || !startFrom[0].startsWith('Thornmere Mutual Insurance')) throw new Error('Step 1 is not as expected.');

  const field = (wrap: cheerio.Cheerio<any>): SettingField => {
    const label = wrap.children('label').first();
    const spans = label.find('span').toArray().map((s) => clean($(s).text()));
    const control = wrap.find('input,select').first();
    const id = control.attr('id') ?? '';
    const style = control.attr('style') ?? '';
    const isSelect = control.is('select');
    const help = wrap.children('span').toArray().map((s) => clean($(s).text())).join(' ') || undefined;
    const f: SettingField = {
      id,
      key: spans[1] ?? '',
      label: spans[0] ?? clean(label.text()),
      value: isSelect ? clean(control.find('option[selected]').text() || control.find('option').first().text()) : (control.attr('value') ?? ''),
      kind: isSelect ? 'select' : control.attr('type') === 'number' ? 'number' : 'text',
    };
    if (/Space Mono/.test(style)) f.mono = true;
    if (isSelect) f.options = control.find('option').toArray().map((o) => clean($(o).text()));
    if (control.attr('min')) f.min = Number(control.attr('min'));
    if (help) f.help = help;
    if (!f.key || !f.label) throw new Error(`Field ${id} has no key or label.`);
    return f;
  };

  const step3 = $('h2').filter((_i, h) => clean($(h).text()) === 'Reshape it').closest('section');
  const groups: SettingGroup[] = step3
    .find('fieldset')
    .toArray()
    .map((fs_) => {
      const legend = $(fs_).children('legend');
      const legendSpans = legend.find('span').toArray().map((s) => clean($(s).text()));
      const g: SettingGroup = { legend: legendSpans[0] ?? clean(legend.text()), fields: [] };
      if (legendSpans[1]) g.key = legendSpans[1];
      g.fields = $(fs_)
        .find('> div')
        .first()
        .children('div')
        .toArray()
        .map((d) => field($(d)));
      const more = $(fs_).children('p').toArray().map((p) => clean($(p).text()));
      if (more[0]) g.more = more[0];
      const panel = $(fs_).children('div').last();
      if (panel.children('span').length === 3) {
        const [label, key, text] = panel.children('span').toArray().map((s) => clean($(s).text()));
        g.panel = { label, key, text };
      }
      return g;
    });
  if (groups.length !== 2 || groups[0].fields.length !== 8 || groups[1].fields.length !== 5) throw new Error('Step 3 is not as expected.');

  const products = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'products.json'), 'utf8')) as ProductsAnswer;
  const ids = new Set(products.groups.flatMap((g) => g.products.map((p) => p.id)));
  const system = clean($('select#named-system option[selected]').text());
  const shapes = $('select#named-shape option').toArray().map((o) => slugId(clean($(o).text())));
  const chosen = slugId(clean($('select#named-shape option[selected]').text()));
  for (const id of shapes) if (!ids.has(id)) throw new Error(`No product ${id} in products.json.`);
  if (!system || !chosen) throw new Error('Step 5 is not as expected.');

  const side = $('h2').filter((_i, h) => clean($(h).text()) === 'Your company so far').closest('section');
  const doors = side
    .find('li')
    .toArray()
    .map((li) => $(li).children('span').toArray().map((s) => clean($(s).text())))
    .find(([label]) => label === 'Doors');
  if (!doors) throw new Error('The Doors line was not found.');

  return {
    _source: 'design/screens/YourCompany.dc.html (step 1, step 3, step 5, the side panel), written by tools/seed-named-pages.ts; the Tarnwell Group entry from server/data/companies/tarnwell/named.json',
    companies: [
      {
        id: 'thornmere',
        label: startFrom[0],
        settings: groups,
        secondDoors: [{ system, products: shapes }],
        pairs: [{ system, product: chosen }],
        doorsLine: doors[1],
      },
      tarnwellStart(doors[1]),
    ],
  };
}

function write(rel: string, value: unknown) {
  const file = path.join(root, rel);
  if (fs.existsSync(file) && !force) {
    console.error(`${rel} exists; pass --force to overwrite it.`);
    return;
  }
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  console.log(`Wrote ${rel}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  write('server/data/industries.json', { _source: 'design/screens/Companies.dc.html (the Industry select), written by tools/seed-named-pages.ts', industries: industriesFromScreen() });
  write('server/data/new-company.json', newCompanyFromScreen());
}
