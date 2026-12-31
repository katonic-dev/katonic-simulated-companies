// Template types. Owned by builder C2 (templates and packs, screens 8 and 9). Additive edits only.

/**
 * A template, in server/data/templates.json (C2; the 31 Insurance rows of screen 8 were seeded by the lead).
 * Its cases are the cases of company `companyId` whose `set` equals the template id.
 */
export interface Template {
  /** slugId(name) (shared/ids.ts). Used in /templates/:id, ?template=<id> and POST /api/runs agent.templateId. */
  id: string;
  name: string;
  /** The pack, as named in the Packs list, e.g. "Insurance". */
  pack: string;
  /** slugId(pack): insurance. /templates?pack=<packId>. */
  packId: string;
  /** "Area" column. */
  area: string;
  /** "What it does" column. */
  whatItDoes: string;
  /** "Kind" column: "Workflow" or "Chat". */
  kind: string;
  /** "Cases" column. */
  cases: number;
  /** The company it is built against. */
  companyId: string;
  /** Its folder in the catalogue (insurance/agents/member-policy-qa), where the folder name differs from the id. */
  catalogPath?: string;
  [extra: string]: unknown;
}

/** A pack of the Packs list of screen 8 (C2 serves GET /api/packs). */
export interface Pack {
  /** slugId(name). */
  id: string;
  name: string;
  /** "Industries", "Departments" or "Languages". */
  group: string;
  count: number;
  /** The company its templates are built against. */
  companyId: string;
  /** That company's name, for the line under the pack heading. */
  companyName?: string;
  /** Its folder in the catalogue (insurance, banking, ...). */
  catalogFolder?: string;
}

/** The Packs list of screen 8: GET /api/packs (server/data/packs.json, written by tools/catalog-templates.ts). */
export interface PacksAnswer {
  groups: { name: string; packs: Pack[] }[];
  /** Templates in the library (639). */
  total: number;
  /** Packs in the library (25). */
  packCount: number;
}

/** A row of the needs table of screen 9. */
export interface TemplateNeed {
  need: string;
  /** "API", "Server", ... */
  kind: string;
  /** "Yes" or "No". */
  required: string;
}

/** A row of the tools table of screen 9. */
export interface TemplateTool {
  tool: string;
  /** The company system it calls, as the catalogue names it ("servicing"); "" where the catalogue does not say. */
  system: string;
  /** "Read", "Draft" (a save that waits for nobody) or "Waits for approval" (a change a person approves first). */
  effect: string;
}

/** Lines of a file of the template, word for word, of which the page shows the first `shown`. */
export interface TemplateLines {
  file: string;
  lines: string[];
  total: number;
  shown: number;
}

/** The detail of a template for screen 9 (server/data/templates/<id>.json). */
export interface TemplateDetail {
  /** The chip beside the area: "Chat agent", or "Workflow". */
  kindLabel: string;
  /** The paragraph under the h1 (the catalogue's summary). */
  description: string;
  startedBy: string;
  meetsPeopleThrough: string;
  /** "Thornmere Mutual Insurance, simulated". */
  builtAgainst: string;
  needs: TemplateNeed[];
  tools: TemplateTool[];
  /** The sentence under the tools, only where it is true of them. */
  toolsNote?: string;
  /** instructions.md; null where the catalogue holds none. */
  instructions: TemplateLines | null;
  /** The "What it does not do" lines of README.md; null where the README has no such section. */
  doesNotDo: TemplateLines | null;
  /** The case of the template's seeded run whose proof "See a proof" opens (bq-7606 for Broker Query). */
  proofCase?: string;
}

/** GET /api/templates/:id. `detail` is null where this demo build holds no detail. */
export interface TemplateAnswer {
  template: Template;
  detail: TemplateDetail | null;
  /** How many of its cases its company holds in this demo build (0: "Run its cases" cannot start a run). */
  casesHeld?: number;
}
