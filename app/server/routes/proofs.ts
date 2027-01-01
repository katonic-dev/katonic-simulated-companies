// Proofs and Compare (screens 4, 5, 6). Owned by builder B1, then B2. Built in server/runs/views.ts.
//   GET /runs/:id/cases/:caseId          { proof: Proof, compareWith: string | null }
//   GET /runs/:id/cases/:caseId/record   { record: CaseRecord | null }
//   GET /compare?a=&b=&case=             { comparison: Comparison }   (b may be left out: the empty state)
import { defineRoutes, HttpError } from '../context';
import { settleRuns } from '../runs/engine';
import { compareOf, proofOf, recordOf, zoneOf } from '../runs/views';

const q = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

export default defineRoutes((router, { store }) => {
  router.get('/runs/:id/cases/:caseId', (req, res) => {
    settleRuns(store);
    res.json(proofOf(store, req.params.id, req.params.caseId, zoneOf(req.headers['x-time-zone'])));
  });

  router.get('/runs/:id/cases/:caseId/record', (req, res) => {
    settleRuns(store);
    res.json({ record: recordOf(store, req.params.id, req.params.caseId) });
  });

  router.get('/compare', (req, res) => {
    settleRuns(store);
    const a = q(req.query.a);
    if (!a) throw new HttpError(400, 'Choose a run to compare.');
    res.json({ comparison: compareOf(store, a, q(req.query.b), q(req.query.case) ?? '', zoneOf(req.headers['x-time-zone'])) });
  });
});
