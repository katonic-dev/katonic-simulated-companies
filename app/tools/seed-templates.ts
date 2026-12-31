// Writes server/data/templates.json from the rows of screen 8 (design/screens/Templates.dc.html), so the
// template ids every builder uses exist before the Templates pages are built. Builder C2 owns the result
// and adds to it (other packs from the catalogue, the detail of screen 9).
//
//   node tools/seed-templates.ts            write server/data/templates.json (refuses to overwrite)
//   node tools/seed-templates.ts --force    overwrite
//
// Id: the name in lower case with dashes ("Broker Query" -> "broker-query"). Pack: the current item of the
// Packs list. Company: the company the pack line names ("built against Thornmere Mutual Insurance").

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const templateId = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function templatesFromScreen() {
  const raw = fs.readFileSync(path.join(root, 'design', 'screens', 'Templates.dc.html'), 'utf8');
  const $ = cheerio.load(raw);
  const text = (el: Parameters<typeof $>[0]) => $(el).text().replace(/\s+/g, ' ').trim();
  const pack = text($('nav[aria-label="Packs"] a[aria-current]').first().children().first());
  const companies = JSON.parse(fs.readFileSync(path.join(root, 'server', 'data', 'companies.json'), 'utf8')) as { id: string; name: string }[];
  const company = companies.find((c) => $('main').text().includes(`built against ${c.name}`));
  if (!pack || !company) throw new Error('The pack or its company was not found on the screen.');
  const table = $('table')
    .toArray()
    .find((t) => $(t).find('thead th').toArray().map(text).join('|') === 'Template|Area|What it does|Kind|Cases');
  if (!table) throw new Error('The templates table was not found on the screen.');
  return $(table)
    .find('tbody tr')
    .toArray()
    .map((tr) => {
      const cells = $(tr).children('th,td').toArray();
      const [name, area, whatItDoes, kind, cases] = cells.map(text);
      return { id: templateId(name), name, pack, packId: templateId(pack), area, whatItDoes, kind, cases: Number(cases), companyId: company.id };
    });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'server', 'data', 'templates.json');
  if (fs.existsSync(out) && !process.argv.includes('--force')) {
    console.error(`${path.relative(root, out)} exists; pass --force to overwrite it.`);
    process.exit(1);
  }
  const list = templatesFromScreen();
  fs.writeFileSync(out, JSON.stringify(list, null, 2) + '\n');
  console.log(`Wrote ${list.length} templates to ${path.relative(root, out)}.`);
}
