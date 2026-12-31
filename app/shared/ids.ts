// THE ID SCHEME of the whole app (ruling 1). Lead-owned contract: additive edits only.
// Every id below is what goes in an address, in an API path and in the data. Import from the front end and
// the back end alike: import { slugId, caseIdFor } from '../../shared/ids';
//
//   company   the base's ids: thornmere, meridian, ..., tarnwell, tarnwell-it, ... (server/data/companies.json).
//             A company of your own: slugId(name), with -2, -3 ... when taken.
//   case      the id shown on the screen in lower case (BQ-7606 -> bq-7606); a case with no id has the internal
//             id <template id>-<n>, n its place (1-based) in the template's tests (broker-query-1, broker-query-10).
//             Shown as on the screens: the ref (BQ-7606), or "No id".
//   run       seeded: run-2026-12-22-bq-template, run-2026-12-22-bq-naive, run-2026-12-22-bq-ported;
//             new: run-<yyyy-mm-dd of the start>-<n> (run-2026-12-23-1), unique in the store.
//   product   slugId(product name): zendesk, jira-confluence, monday-com, microsoft-teams.
//   template  slugId(template name): broker-query, member-policy-q-a.
//   pack      slugId(pack name): insurance, government-and-public-sector, china-simplified-chinese.
//   system    the system's own name in the catalogue, as the screens show it: policy, servicing, support.
//   record set and record: as in the data (sv_brokers, BRK-7503); they are not changed.

/** Lower case, every run of other characters becomes one dash, no dash at either end. */
export function slugId(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The id of a case: its shown ref in lower case, else <templateId>-<n>. */
export function caseIdFor(ref: string | null, templateId: string, n: number): string {
  return ref ? ref.toLowerCase() : `${templateId}-${n}`;
}

/** The seeded runs (ruling 1). Their order in time (ruling 3) is in their data (createdAt). */
export const SEEDED_RUNS = {
  template: 'run-2026-12-22-bq-template',
  naive: 'run-2026-12-22-bq-naive',
  ported: 'run-2026-12-22-bq-ported',
} as const;
