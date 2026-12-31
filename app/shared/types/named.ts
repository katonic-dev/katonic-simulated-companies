// Named systems and a company of your own. Owned by builder C1 (screens 7, 12, 15, 16). Additive edits only.

export type ProductStatus = 'fits' | 'more-data' | 'new-system';

/** One of the 66 products of design/named-systems.json (server/data/products.json, written by tools/seed-products.ts). */
export interface Product {
  /** slugId(name): zendesk, jira-confluence, monday-com. */
  id: string;
  name: string;
  /** Its group (screen 16), e.g. "Sales and customer service". */
  group: string;
  status: ProductStatus;
  /** As shown: "Fits today's data", "Needs more data", "Needs a new system". */
  statusLabel: string;
  step: number;
  /** The "Sits on" cell as drawn: "Tarnwell Group · support" or "A system for calls and their transcripts". */
  sitsOn: string;
  /** Which systems of which company it sits on (empty for a product that needs a new system). */
  placements: { companyId: string; systems: string[] }[];
  /** True when a placed system answers as it today (status fits): the system has a named door for it. */
  answers: boolean;
  /** The door screen 16 opens from this product's cell (only Zendesk: /companies/tarnwell/connect?system=support&door=zendesk). */
  door?: { companyId: string; system: string };
}

/** GET /api/products */
export interface ProductsAnswer {
  /** Where the data came from. */
  _source?: string;
  total: number;
  counts: { fits: number; moreData: number; newSystem: number };
  steps: { step: number; count: number; text: string }[];
  groups: { name: string; count: number; products: Product[] }[];
}

/** POST /api/companies body (screen 12). Answers 201 { id, company }. */
export interface NewCompanyRequest {
  name: string;
  /** The id of the company it starts from (thornmere). */
  startsFrom: string;
  /** Ids of the systems it keeps, from the company it starts from; default all. */
  systems?: string[];
  /** Step 3 settings, key to value. */
  settings?: Record<string, string>;
  /** Step 5 pairs: a kept system and the product id its second door answers as. */
  namedDoors?: { system: string; product: string }[];
}

/** GET /api/companies-page: the Industry options of screen 7, in order (server/data/industries.json). */
export interface CompaniesPageAnswer {
  industries: string[];
}

/** A setting of step 3 of screen 12, as drawn. `key` is the mono tag beside its label. */
export interface SettingField {
  /** The field id of the screen: f-name, f-short, ... */
  id: string;
  key: string;
  label: string;
  /** The starting value (the company's own value). */
  value: string;
  kind: 'text' | 'number' | 'select';
  mono?: boolean;
  options?: string[];
  min?: number;
  /** The 13 px line under the field. */
  help?: string;
}

/** A fieldset of step 3: "Who the insurer is" (INSURER_COMPANY_FILE), "How it runs". */
export interface SettingGroup {
  legend: string;
  key?: string;
  fields: SettingField[];
  /** The line under the fields ("7 more in the same file: ..."). */
  more?: string;
  /** The grey panel under the fields ("Key", INSURER_API_KEY, its line). */
  panel?: { label: string; key: string; text: string };
}

/** A company to start from, as stored in server/data/new-company.json (written by tools/seed-named-pages.ts). */
export interface StartFromSeed {
  id: string;
  /** As in the select: "Thornmere Mutual Insurance (simulated)". */
  label: string;
  settings: SettingGroup[];
  /** Per system, the product ids a second door can answer as (ruling 11: customers as Salesforce or HubSpot). */
  secondDoors: { system: string; products: string[] }[];
  /** The pairs drawn as chosen when the page opens. */
  pairs: { system: string; product: string }[];
  /** The Doors line of the side panel. */
  doorsLine: string;
}

export interface NewCompanySeed {
  _source?: string;
  companies: StartFromSeed[];
}

/** GET /api/new-company: the companies to start from, with their systems (from the company's systemList). */
export interface NewCompanyOptions {
  companies: (Omit<StartFromSeed, 'secondDoors'> & {
    systems: { id: string; operations: number }[];
    secondDoors: { system: string; products: { id: string; name: string }[] }[];
  })[];
  /**
   * A hosted copy only (server/limits.ts): how many more companies of their own the person can make, and the most
   * one person keeps. Not there on a laptop, where there is no limit.
   */
  room?: number;
  most?: number;
}
