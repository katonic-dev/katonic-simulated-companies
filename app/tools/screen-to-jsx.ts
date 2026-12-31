// Print part of a design screen as JSX, to stay exact while building a page.
//
//   node tools/screen-to-jsx.ts <Screen> [selector | heading text] [--up N] [--all]
//   npm run screen-to-jsx -- Companies "All 19 companies"
//
// <Screen>    a file name in design/screens without .dc.html: Company, Connect, Cases, Main, ProofFailed,
//             Compare, Companies, Templates, Template, Run, LookInside, YourCompany, CompanyNamed,
//             ConnectNamed, CompaniesNamed, NamedSystems.
// selector    a CSS selector (anything with . # [ > : or a bare tag name), e.g. "main > section:nth-of-type(3)", "table".
// heading     otherwise the text of a heading (h1 to h4, case-insensitive, contains); prints the block
//             around it (its closest section, article, aside or nav; or its parent). --up N goes N parents higher.
//             Something that looks like a selector but matches nothing is tried as heading text
//             ("naive_agent.py"). --text or --selector forces one reading.
// --all       print every match, not only the first.
// No second argument: the whole <main>.
//
// The output: style="" becomes a style object, class becomes className, for becomes htmlFor, void tags
// self-close, value/checked become defaultValue/defaultChecked, links to other screens become <Link to=...>
// with the app's route patterns (":id" left for you to bind), the logo becomes /sicaya-white.svg.
// Paste it into a page, then cut it into the shared components and bind the data.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Where each screen lives in the app. */
export const SCREEN_ROUTES: Record<string, string> = {
  Company: '/companies/:id',
  CompanyNamed: '/companies/:id',
  Connect: '/companies/:id/connect',
  ConnectNamed: '/companies/:id/connect',
  Cases: '/companies/:id/cases',
  LookInside: '/companies/:id/inside',
  Companies: '/companies',
  CompaniesNamed: '/companies',
  YourCompany: '/companies/new',
  Templates: '/templates',
  Template: '/templates/:id',
  Run: '/runs/:id',
  Main: '/runs/:id/cases/:caseId',
  ProofFailed: '/runs/:id/cases/:caseId',
  Compare: '/compare?a=:id&b=:otherRunId&case=:caseId',
  NamedSystems: '/named-systems',
};

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ATTR: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  readonly: 'readOnly',
  tabindex: 'tabIndex',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  maxlength: 'maxLength',
  minlength: 'minLength',
  autocomplete: 'autoComplete',
  autofocus: 'autoFocus',
  spellcheck: 'spellCheck',
  srcset: 'srcSet',
  crossorigin: 'crossOrigin',
  datetime: 'dateTime',
  viewbox: 'viewBox',
  'accept-charset': 'acceptCharset',
  'http-equiv': 'httpEquiv',
};

/** Attributes React types as numbers: printed as {n} when the value is a number. */
const NUMERIC = new Set([
  'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-level', 'aria-posinset', 'aria-setsize',
  'aria-colcount', 'aria-rowcount', 'aria-colindex', 'aria-rowindex', 'aria-colspan', 'aria-rowspan',
  'tabIndex', 'colSpan', 'rowSpan', 'maxLength', 'minLength', 'rows', 'cols', 'size', 'span',
]);

const camel = (s: string) => s.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());

function attrName(name: string): string {
  if (ATTR[name]) return ATTR[name];
  if (name.startsWith('aria-') || name.startsWith('data-')) return name;
  if (name.includes(':')) return camel(name.replace(':', '-')); // xlink:href
  return camel(name);
}

function styleObject(css: string): string {
  // Keyed by property: a property given twice keeps its last value, as in CSS (and as TS needs: no duplicate keys).
  const parts = new Map<string, string>();
  for (const decl of css.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim();
    const value = decl.slice(i + 1).trim();
    if (!prop) continue;
    let key = prop.startsWith('--') ? `'${prop}'` : camel(prop.replace(/^-ms-/, 'ms-'));
    if (/^-webkit-|^-moz-/.test(prop)) key = camel(prop.slice(1)).replace(/^./, (c) => c.toUpperCase());
    const lit = value.includes("'") || value.includes('\\') ? JSON.stringify(value) : `'${value}'`;
    parts.delete(key);
    parts.set(key, `${key}: ${lit}`);
  }
  return `{{ ${[...parts.values()].join(', ')} }}`;
}

function routeFor(href: string): string | null {
  const m = /^(\w+)\.dc\.html(#.*)?$/.exec(href);
  if (!m) return null;
  return SCREEN_ROUTES[m[1]] ?? '/';
}

function quote(v: string): string {
  return v.includes('"') ? `{${JSON.stringify(v)}}` : `"${v}"`;
}

function textJsx(t: string): string {
  if (/[{}<>]/.test(t)) return `{${JSON.stringify(t)}}`;
  return t;
}

function convert($: cheerio.CheerioAPI, node: AnyNode, depth: number, out: string[]) {
  const pad = '  '.repeat(depth);
  if (node.type === 'text') {
    const raw = (node as unknown as { data: string }).data;
    if (!raw.trim()) return;
    const lead = /^\s/.test(raw) && !/^\s*\n/.test(raw) ? "{' '}" : '';
    const trail = /\s$/.test(raw) && !/\n\s*$/.test(raw) ? "{' '}" : '';
    out.push(pad + lead + textJsx(raw.replace(/\s+/g, ' ').trim()) + trail);
    return;
  }
  if (node.type === 'comment') return;
  if (node.type !== 'tag' && node.type !== 'script' && node.type !== 'style') return;
  const el = node as Element;
  if (el.name === 'script' || el.name === 'style' || el.name === 'helmet') return;

  let tag = el.name;
  const attrs: string[] = [];
  let selectedValue: string | null = null;
  if (tag === 'select') {
    const sel = $(el).find('option[selected]').first();
    if (sel.length) selectedValue = sel.attr('value') ?? sel.text();
  }
  for (const [name, value] of Object.entries(el.attribs)) {
    if (name === 'style') {
      attrs.push(`style=${styleObject(value)}`);
      continue;
    }
    if (tag === 'a' && name === 'href') {
      const r = routeFor(value);
      if (r !== null || value === '#' || value === '') {
        tag = 'Link';
        attrs.push(`to=${quote(r ?? '#')}`);
        continue;
      }
    }
    if (tag === 'img' && name === 'src' && value.startsWith('/_blob/')) {
      attrs.push('src="/sicaya-white.svg"');
      continue;
    }
    if (tag === 'option' && name === 'selected') continue;
    if ((tag === 'input' || tag === 'textarea') && name === 'value') {
      attrs.push(`defaultValue=${quote(value)}`);
      continue;
    }
    if (name === 'checked') {
      attrs.push('defaultChecked');
      continue;
    }
    const n = attrName(name);
    if (value === '' || value === name) {
      if (['readOnly', 'disabled', 'hidden', 'required', 'multiple', 'open', 'autoFocus'].includes(n)) {
        attrs.push(n);
        continue;
      }
    }
    if (NUMERIC.has(n) && /^-?\d+(\.\d+)?$/.test(value.trim())) {
      attrs.push(`${n}={${Number(value)}}`);
      continue;
    }
    attrs.push(`${n}=${quote(value)}`);
  }
  if (selectedValue !== null) attrs.push(`defaultValue=${quote(selectedValue)}`);

  const open = `${pad}<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
  const kids = el.children.filter((c) => !(c.type === 'text' && !(c as unknown as { data: string }).data.trim()) && c.type !== 'comment');
  if (VOID.has(el.name) || kids.length === 0) {
    out.push(`${open} />`);
    return;
  }
  // Inline: one text child, short.
  if (kids.length === 1 && kids[0].type === 'text') {
    const t = textJsx((kids[0] as unknown as { data: string }).data.replace(/\s+/g, ' ').trim());
    out.push(`${open}>${t}</${tag}>`);
    return;
  }
  out.push(`${open}>`);
  for (const c of el.children) convert($, c, depth + 1, out);
  out.push(`${pad}</${tag}>`);
}

export function screenToJsx(screen: string, query?: string, opts: { up?: number; all?: boolean; mode?: 'text' | 'selector' } = {}): string {
  const file = path.join(root, 'design', 'screens', `${screen}.dc.html`);
  if (!fs.existsSync(file)) throw new Error(`No screen ${screen}. Screens: ${Object.keys(SCREEN_ROUTES).join(', ')}`);
  const raw = fs.readFileSync(file, 'utf8');
  const inner = raw.split('<x-dc>')[1]?.split('</x-dc>')[0] ?? raw;
  const $ = cheerio.load(inner.replace(/<helmet>[\s\S]*?<\/helmet>/, ''));

  const byHeading = (text: string): Element[] => {
    const q = text.toLowerCase();
    return ($('h1,h2,h3,h4').toArray() as Element[])
      .filter((h) => $(h).text().replace(/\s+/g, ' ').toLowerCase().includes(q))
      .map((h) => {
        const block = $(h).closest('section,article,aside,nav,fieldset');
        let n = (block.length ? block.get(0) : h.parent) as Element;
        for (let i = 0; i < (opts.up ?? 0) && n.parent && (n.parent as Element).name; i++) n = n.parent as Element;
        return n;
      });
  };
  const bySelector = (sel: string) => {
    try {
      return $(sel).toArray() as Element[];
    } catch {
      return [];
    }
  };
  let nodes: Element[];
  if (!query) nodes = $('main').toArray() as Element[];
  else if (opts.mode === 'text') nodes = byHeading(query);
  else if (opts.mode === 'selector') nodes = bySelector(query);
  // Looks like a selector: try it as one, then as heading text ("naive_agent.py" is both).
  else if (/[.#\[>:]/.test(query) || /^[a-z][a-z0-9]*$/.test(query)) {
    nodes = bySelector(query);
    if (nodes.length === 0) nodes = byHeading(query);
  } else nodes = byHeading(query);
  if (nodes.length === 0) throw new Error(`Nothing in ${screen} matches ${JSON.stringify(query)}.`);
  const picked = opts.all ? nodes : nodes.slice(0, 1);
  const out: string[] = [];
  for (const n of picked) convert($, n, 0, out);
  return out.join('\n');
}

// CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flags: { up: number; all: boolean; mode?: 'text' | 'selector' } = { up: 0, all: false };
  const pos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--up') flags.up = Number(args[++i]);
    else if (args[i] === '--all') flags.all = true;
    else if (args[i] === '--text') flags.mode = 'text';
    else if (args[i] === '--selector') flags.mode = 'selector';
    else pos.push(args[i]);
  }
  if (!pos[0]) {
    console.error('Usage: node tools/screen-to-jsx.ts <Screen> [selector | heading text] [--up N] [--all] [--text | --selector]');
    process.exit(2);
  }
  try {
    console.log(screenToJsx(pos[0], pos[1], flags));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
