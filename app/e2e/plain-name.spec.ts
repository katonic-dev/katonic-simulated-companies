// The plain names of the Look inside tab (shared/plainName.ts), checked without a page: the table of whole names, the
// general rule, and over every record in server/data/records that no two names in one place read the same.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FIELD_NAMES, plainName, rawAddsSomething, SET_NAMES } from '../shared/plainName';

test('the whole names, each one read against the records that carry it', () => {
  // Written out here a second time on purpose: a change of a name is seen in both places.
  expect(SET_NAMES).toEqual({
    pd_plan: 'Commission plan',
    pf_items: 'Catalogue items',
    pf_warehouse: 'Exposure warehouse',
    qt_tables: 'Rating tables',
    ri_personal_treaty: 'Personal lines treaty',
    rv_position: 'Reserve position',
    rv_triangles: 'Claims triangles',
  });
  expect(FIELD_NAMES).toEqual({
    of: 'Out of',
    on: 'Date',
    what: 'What it is',
    key: 'Record key',
    any_one: 'Applies to any one',
    figure_is_in: 'Unit of the figure',
    accident_year_is: 'What an accident year is',
    on_a_change: 'What happens on a change',
    outcome_on: 'Date of the outcome',
    status_on: 'Date of the status',
    hold_line_ids: 'Ids of the lines on hold',
    doc_type: 'Document type',
    policies_placed_count: 'Policies placed',
    most_total_sum_insured: 'Highest total sum insured',
    most_discount_percent: 'Highest discount (%)',
    most_vehicles_in_a_fleet: 'Highest number of vehicles in a fleet',
    medicines_discount_percent: 'Medicines discount (%)',
    cession_percent: 'Cession (%)',
    commission_rate_percent: 'Commission rate (%)',
    term_days: 'Term (days)',
    notice_days: 'Notice (days)',
    waiting_period_days: 'Waiting period (days)',
    premium_due_days: 'Premium due (days)',
    notice_window_days: 'Notice window (days)',
    average_turnaround_days: 'Average turnaround (days)',
    follow_up_free_within_days: 'Free follow-up (days)',
    maximum_machinery_age_years: 'Maximum machinery age (years)',
    highest_temperature_c: 'Highest temperature (°C)',
    lowest_temperature_c: 'Lowest temperature (°C)',
    rain_mm: 'Rain (mm)',
    strongest_gust_kmh: 'Strongest gust (km/h)',
  });
  for (const [raw, plain] of Object.entries(SET_NAMES)) expect(plainName(raw, 'set')).toBe(plain);
  for (const [raw, plain] of Object.entries(FIELD_NAMES)) expect(plainName(raw)).toBe(plain);
  // A set's whole name is for the set only, a field's for the field only.
  expect(plainName('pd_plan')).toBe('Pd plan');
  expect(plainName('key', 'set')).toBe('Key');
});

test('every other name is spelled out, never guessed at', () => {
  const fields: [string, string][] = [
    // "id" stays small, as the app writes it
    ['broker_id', 'Broker id'],
    ['name', 'Name'],
    ['period_start', 'Period start'],
    ['drafted_by', 'Drafted by'],
    // joined words and short forms
    ['call_back_id', 'Call-back id'],
    ['call_back_requests', 'Call-back requests'],
    ['pre_authorisation_needed', 'Pre-authorisation needed'],
    ['write_off_marker', 'Write-off marker'],
    ['cooling_off_ends', 'Cooling-off ends'],
    ['re_repairs', 'Re-repairs'],
    ['carried_ibnr', 'Carried IBNR'],
    // ids, years and places in a list are no names
    ['DOC-4001-1', 'DOC-4001-1'],
    ['2021', '2021'],
    ['#0', '#0'],
    ['TMI-QTE-PM', 'TMI-QTE-PM'],
    // no rule for an ending: a name nobody has read keeps all its words
    ['claims_count', 'Claims count'],
    ['vitamin_c', 'Vitamin c'],
    ['open_days', 'Open days'],
    // the two letters of a system go from a record set only
    ['sv_brokers', 'Sv brokers'],
    // a name every object has is no entry of the table
    ['constructor', 'Constructor'],
  ];
  for (const [raw, plain] of fields) expect(plainName(raw), raw).toBe(plain);

  const sets: [string, string][] = [
    ['sv_brokers', 'Brokers'],
    ['cd_call_back_rules', 'Call-back rules'],
    ['pre_authorisations', 'Pre-authorisations'],
    ['claims', 'Claims'],
    ['handling_guide', 'Handling guide'],
    // only the letters the systems use: another short word is a word
    ['my_orders', 'My orders'],
    ['sv_2021', 'Sv 2021'],
  ];
  for (const [raw, plain] of sets) expect(plainName(raw, 'set'), raw).toBe(plain);
});

test('the raw name shows only where it adds something', () => {
  expect(rawAddsSomething('name', 'Name')).toBe(false);
  expect(rawAddsSomething('claims', 'Claims')).toBe(false);
  expect(rawAddsSomething('2021', '2021')).toBe(false);
  expect(rawAddsSomething('broker_id', 'Broker id')).toBe(true);
  expect(rawAddsSomething('sv_claims', 'Claims')).toBe(true);
  expect(rawAddsSomething('on', 'Date')).toBe(true);
});

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };
type Inside = { related: Record<string, { title: string; columns: string[] }[]>; arrayColumns: Record<string, string[]> };
const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));
const isObject = (v: Json): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The names of one place that read the same as another one there: "policies_placed and policies_placed_count". */
function sameName(where: string, raws: Iterable<string>, kind: 'set' | 'field' = 'field'): string[] {
  const seen = new Map<string, string>();
  const found: string[] = [];
  for (const raw of new Set(raws)) {
    // Letter case makes no difference to a reader: the head of a table is in capitals.
    const plain = plainName(raw, kind).toLowerCase();
    const other = seen.get(plain);
    if (other !== undefined) found.push(`${where}: ${other} and ${raw} both read "${plain}"`);
    seen.set(plain, raw);
  }
  return found;
}

/** Every object at any depth, and every list of objects as the table it can be drawn as. */
function walk(where: string, v: Json, visit: (where: string, names: string[]) => void): void {
  if (Array.isArray(v)) {
    const rows = v.filter(isObject);
    if (rows.length) visit(`${where} (as a table)`, rows.flatMap((r) => Object.keys(r)));
    v.forEach((x, i) => walk(`${where}[${i}]`, x, visit));
  } else if (isObject(v)) {
    visit(where, Object.keys(v));
    for (const [k, x] of Object.entries(v)) walk(`${where}.${k}`, x, visit);
  }
}

test('no two names in one record, one table or one system read the same', () => {
  // The check itself finds a pair when there is one.
  expect(sameName('here', ['policies_placed', 'policies_placed_count'])).toHaveLength(1);
  expect(sameName('here', ['sv_claims', 'cd_claims'], 'set')).toHaveLength(1);

  const root = path.join(process.cwd(), 'server/data/records');
  const found: string[] = [];
  let sets = 0;
  let records = 0;
  let names = 0;
  for (const company of fs.readdirSync(root)) {
    for (const file of fs.readdirSync(path.join(root, company)).filter((f) => f.endsWith('.json'))) {
      const system = `${company}/${file.slice(0, -5)}`;
      const data = readJson(path.join(root, company, file)) as { sets: { id: string; records: Json[] }[] };
      found.push(...sameName(system, data.sets.map((s) => s.id), 'set'));
      for (const set of data.sets) {
        sets += 1;
        for (const record of set.records) {
          records += 1;
          walk(`${system}/${set.id}#${set.records.indexOf(record)}`, record, (where, raws) => {
            names += raws.length;
            found.push(...sameName(where, raws));
          });
        }
      }
    }
    // The tables that stand beside a record: their columns are in the data of the tab.
    const extra = path.join(process.cwd(), 'server/data/inside', `${company}.json`);
    if (!fs.existsSync(extra)) continue;
    const inside = readJson(extra) as Inside;
    for (const [where, tables] of Object.entries(inside.related)) for (const t of tables) found.push(...sameName(`${where}: ${t.title}`, t.columns));
    for (const [where, columns] of Object.entries(inside.arrayColumns)) found.push(...sameName(where, columns));
  }
  expect(found).toEqual([]);
  // The data was really read: Thornmere alone has 97 record sets.
  expect(sets).toBeGreaterThanOrEqual(97);
  expect(records).toBeGreaterThan(sets);
  expect(names).toBeGreaterThan(1000);
});
