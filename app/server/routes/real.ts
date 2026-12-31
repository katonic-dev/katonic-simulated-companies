// Real mode (server/real).
//   GET  /session/mode          { companies }   the ids of the companies that run for real; empty when real mode is off.
//                               On a hosted copy also `hosted: true`.
//                                               Under /session, so the sign-in page can ask before anyone signs in.
//   POST /companies/:id/stop    { company }     ends the program of a real company. A scripted company has no stop.
import { defineRoutes } from '../context';
import { isReal, MODE } from '../real/mode';
import { liveCompany, supervisorOf } from '../real/supervisor';

export default defineRoutes((router, { store, hosted }) => {
  // `hosted: true` only on a hosted copy (server/hosted.ts), which the screens then call a preview.
  router.get('/session/mode', (_req, res) => {
    res.json(hosted ? { companies: MODE.ids, hosted: true } : { companies: MODE.ids });
  });

  router.post('/companies/:id/stop', async (req, res, next) => {
    const company = store.companies.get(req.params.id);
    if (!company || !isReal(store, company.id)) return next();
    await supervisorOf(company.id).stop();
    res.json({ company: liveCompany(store, company) });
  });
});
