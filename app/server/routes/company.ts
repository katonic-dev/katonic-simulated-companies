// Builder A1. The company of the Overview tab (screens 1 and 13).
//   PATCH /companies/:id { companyDate }   -> { company }   "Change date" (screen 1)
// companyDate is a day as yyyy-mm-dd (the date field) or as shown ("26 Nov 2026"); it is kept as shown.
// POST /companies/:id/reset (lead, companies.ts) puts a seeded company's date back from its seed; for a company of
// your own the date it had before the first change is kept in `startCompanyDate` and put back there too.
import { defineRoutes, HttpError } from '../context';
import { isReal } from '../real/mode';
import { formatCompanyDate, parseCompanyDate } from '../../shared/types/company';

export default defineRoutes((router, { store }) => {
  router.patch('/companies/:id', (req, res) => {
    const company = store.companies.get(req.params.id);
    if (!company) throw new HttpError(404, 'There is no such company.');
    // The date of a real company is fixed when its program starts: the right answers are written for it.
    if (isReal(store, company.id)) throw new HttpError(409, 'Not available yet for a company running on this computer.');
    const body = (req.body ?? {}) as { companyDate?: unknown };
    const day = typeof body.companyDate === 'string' ? parseCompanyDate(body.companyDate) : undefined;
    if (!day) throw new HttpError(400, 'Give the company date as a day, for example 26 Nov 2026.');
    if (company.status !== 'running') throw new HttpError(409, 'Start the company first.');
    if (company.own && !('startCompanyDate' in company)) company.startCompanyDate = company.companyDate ?? null;
    company.companyDate = formatCompanyDate(day);
    res.json({ company });
  });
});
