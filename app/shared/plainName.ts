// The plain name of a record set or a field, for the Look inside tab: "sv_brokers" -> "Brokers",
// "broker_id" -> "Broker id". The page shows the raw name small beside it, for a developer. Pure: no page, no data.
// The names a company's records hold are not known in advance (a running company can bring new ones), so the rule
// below only spells a name out and never guesses at a meaning. A name that needs more (a unit in brackets, a word
// that is missing) stands in the table of whole names, each one read against the records that carry it.

export type NameKind = 'set' | 'field';

/** Record sets whose own words say too little. */
export const SET_NAMES: Record<string, string> = {
  pd_plan: 'Commission plan',
  pf_items: 'Catalogue items',
  pf_warehouse: 'Exposure warehouse',
  qt_tables: 'Rating tables',
  ri_personal_treaty: 'Personal lines treaty',
  rv_position: 'Reserve position',
  rv_triangles: 'Claims triangles',
};

/** Fields, columns and nested keys. "by" is not here: a note has a "by" too, and a note is written, not done. */
export const FIELD_NAMES: Record<string, string> = {
  // short words that need another word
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
  // the most a grade of underwriter may write
  most_total_sum_insured: 'Highest total sum insured',
  most_discount_percent: 'Highest discount (%)',
  most_vehicles_in_a_fleet: 'Highest number of vehicles in a fleet',
  // names that end in a unit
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
};

/** The two letters each system puts before its record sets. Any other start of a name is a word and stays. */
const SET_PREFIX = /^(?:sv|cd|uw|ri|pf|bl|xd|gl|pd|qt|dc|rv|cu|rt)_(?=[a-z])/;

/** Words that are joined, or kept in capitals, wherever they stand in a name. */
const WORDS: [RegExp, string][] = [
  [/\bcall back\b/g, 'call-back'],
  [/\bpre authorisation(s?)\b/g, 'pre-authorisation$1'],
  [/\bwrite off\b/g, 'write-off'],
  [/\bcooling off\b/g, 'cooling-off'],
  [/\bfollow up\b/g, 'follow-up'],
  [/\bre repairs\b/g, 're-repairs'],
  [/\bibnr\b/g, 'IBNR'],
];

export function plainName(raw: string, kind: NameKind = 'field'): string {
  const own = kind === 'set' ? SET_NAMES : FIELD_NAMES;
  if (Object.hasOwn(own, raw)) return own[raw];
  // An id ("DOC-4001-1"), a year ("2021") or a place in a list ("#0") is no name: it stays as it is.
  if (!/^[a-z][a-z0-9_]*$/.test(raw)) return raw;
  let t = (kind === 'set' ? raw.replace(SET_PREFIX, '') : raw).replace(/_/g, ' ').trim();
  for (const [from, to] of WORDS) t = t.replace(from, to);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** False when the raw name is only the plain one in small letters ("name" and "Name"), or the same name. */
export function rawAddsSomething(raw: string, plain: string): boolean {
  return raw !== plain && raw !== plain.toLowerCase();
}
