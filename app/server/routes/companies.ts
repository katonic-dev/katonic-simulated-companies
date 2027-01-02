// Companies: list, one company, start. Owned by the lead; add routes in a new module of your own.
// GET /companies?product=<id> (screen 15) keeps the companies whose `products` (an array of named-system
// product ids, put in the company's detail part file by builder C1, e.g. companies/tarnwell/named.json) holds <id>.
import { defineRoutes, HttpError } from '../context';
import { resetRealCompany } from '../real/executor';
import { isReal } from '../real/mode';
import { dropLiveRecords } from '../real/records';
import { liveCompany, supervisorOf } from '../real/supervisor';
import { companyFields } from '../record';
import { resetCompanyRecords } from '../records';
import { markCompanyReset, settleRuns } from '../runs/engine';
import { loadCompanies } from '../store';
import type { Company, CompanyRow } from '../../shared/types';

/**
 * Extra keys of a company's detail that the list passes on when the company has them, so an area can
 * add a column through its data without editing this file: `products` (named-system product ids) and
 * `namedSystems` (the "Named systems" column of screen 15), both written by builder C1 in <id>/named.json.
 * `real` is the state of the program behind a real company (server/real), in real mode only.
 * Add a key here only by a small additive edit.
 */
export const ROW_EXTRA = ['products', 'namedSystems', 'real'] as const;

/** The row fields of a company, for the list, plus `area` and any ROW_EXTRA key it has. */
export function toRow(c: Company): CompanyRow & { area?: string } & Partial<Record<(typeof ROW_EXTRA)[number], unknown>> {
  const { id, name, whatItIs, systems, operations, packs, status, industry, simulated, catalogFolder, area } = c;
  const row: Omit<CompanyRow, 'real'> & { area?: string } & Record<string, unknown> = { id, name, whatItIs, systems, operations, packs, status, industry, simulated, catalogFolder, area };
  for (const k of ROW_EXTRA) if (c[k] !== undefined) row[k] = c[k];
  return row;
}

export default defineRoutes((router, { store, hosted }) => {
  // A hosted copy with owners keeps a line for a company that is started or reset (server/record.ts).
  const record = hosted?.record;
  const named = (company: Company) => companyFields(company, (id) => store.companies.get(id));

  router.get('/companies', (req, res) => {
    const product = typeof req.query.product === 'string' && req.query.product ? req.query.product : undefined;
    const all = [...store.companies.values()];
    const list = product ? all.filter((c) => Array.isArray(c.products) && (c.products as unknown[]).includes(product)) : all;
    res.json({ companies: list.map((c) => toRow(liveCompany(store, c))) });
  });

  router.get('/companies/:id', (req, res) => {
    const company = store.companies.get(req.params.id);
    if (!company) throw new HttpError(404, 'There is no such company.');
    res.json({ company: liveCompany(store, company) });
  });

  router.post('/companies/:id/start', (req, res) => {
    const company = store.companies.get(req.params.id);
    if (!company) throw new HttpError(404, 'There is no such company.');
    // A real company answers at once with the state "starting"; its program is up about 20 seconds later.
    if (isReal(store, company.id)) {
      const supervisor = supervisorOf(company.id);
      if (!supervisor.running) {
        dropLiveRecords(company.id);
        record?.note(res, 'company-started', named(company));
      }
      supervisor.start();
      return void res.json({ company: liveCompany(store, company) });
    }
    // Asked for a company that is running already: nothing starts, and nothing is noted.
    if (company.status !== 'running') record?.note(res, 'company-started', named(company));
    company.status = 'running';
    res.json({ company });
  });

  // "Reset to starting data" (screens 1 and 11): the company's records go back to their starting data (no record
  // changed), its own fields (companyDate ...) back to the seed; its status, runs and proofs stay. Your own agent's
  // next run on it is a first run again (rule 5).
  router.post('/companies/:id/reset', async (req, res) => {
    const company = store.companies.get(req.params.id);
    if (!company) throw new HttpError(404, 'There is no such company.');
    if (isReal(store, company.id)) await resetRealCompany(company.id);
    settleRuns(store);
    const seed = company.own ? undefined : loadCompanies().get(company.id);
    if (seed) {
      for (const k of Object.keys(company)) if (!(k in seed) && k !== 'status') delete company[k];
      for (const [k, v] of Object.entries(seed)) if (k !== 'status') company[k] = v;
    }
    // A company of your own: its date before the first Change date (A1, server/routes/company.ts).
    if (company.own && 'startCompanyDate' in company) {
      if (typeof company.startCompanyDate === 'string') company.companyDate = company.startCompanyDate;
      else delete company.companyDate;
    }
    resetCompanyRecords(store, company.id);
    markCompanyReset(store, company.id);
    record?.note(res, 'company-reset', named(company));
    res.json({ company: liveCompany(store, company) });
  });
});
