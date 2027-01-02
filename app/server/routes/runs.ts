// Runs: start, list, read, stop, and the latest results per case. Owned by builder B1 (then B2) from now on,
// with server/runs/engine.ts and server/runs/script.ts. Every route settles the runs first (effects of finished
// cases go into the company's records). B1 adds proofs and compare in a module of its own (server/routes/proofs.ts).
import { defineRoutes, HttpError } from '../context';
import { afterRunStart, checkRunRoom } from '../limits';
import { realRunEnded } from '../real/executor';
import { companyFields } from '../record';
import { caseResults, listRuns, settleRuns, startRun, stopRun, viewRun, type StartRunBody } from '../runs/engine';
import { runPage, zoneOf } from '../runs/views';

export default defineRoutes((router, { store, hosted }) => {
  // A hosted copy: how many cases a run holds, how many one person starts within a minute, and how many runs they
  // keep (server/limits.ts).
  const limits = hosted?.config.limits;

  router.post('/runs', (req, res) => {
    settleRuns(store);
    const asked = (req.body as { caseIds?: unknown } | undefined)?.caseIds;
    // Checked before the run is scripted: scripting is the costly part.
    checkRunRoom(store, limits, Array.isArray(asked) ? asked.length : 0);
    const run = startRun(store, (req.body ?? {}) as StartRunBody);
    // Scripting a run takes a moment, and a run that was playing may have finished in it: what it did to the records
    // is applied before any run is dropped, so a dropped run never takes its changes with it.
    if (limits) settleRuns(store);
    afterRunStart(store, limits, run.id, (id) => {
      const other = store.runs.get(id);
      return !!other && viewRun(other).status === 'running';
    });
    if (hosted?.record) {
      const company = store.companies.get(run.companyId);
      const ends = (verdict: string) => run.cases.filter((c) => c.outcome?.verdict === verdict).length;
      hosted.record.note(res, 'run-started', {
        run: run.id,
        ...(company ? companyFields(company, (id) => store.companies.get(id)) : {}),
        agent: run.agent.kind === 'template' ? run.agent.templateId : 'own',
        cases: run.cases.length,
        // A scripted run: how each of its cases is going to end is known when it starts.
        ...(run.plan ? { passed: ends('pass'), failed: ends('fail'), none: ends('none') } : {}),
      });
    }
    res.status(201).json({ id: run.id });
  });

  router.get('/runs', (req, res) => {
    settleRuns(store);
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined;
    const runs = listRuns(store)
      .filter((r) => !companyId || r.companyId === companyId)
      .map(({ cases: _cases, ...summary }) => summary);
    res.json({ runs });
  });

  router.get('/runs/:id', (req, res) => {
    settleRuns(store);
    const run = store.runs.get(req.params.id);
    if (!run) throw new HttpError(404, 'There is no such run.');
    const view = viewRun(run);
    res.json({ run: view, page: runPage(store, view, zoneOf(req.headers['x-time-zone'])) });
  });

  router.post('/runs/:id/stop', async (req, res) => {
    const before = store.runs.get(req.params.id);
    const wasRunning = !!before && viewRun(before).status === 'running';
    const run = stopRun(store, req.params.id);
    // A real run: answer when its worker is gone, so the next run can start at once.
    if (run.real) await realRunEnded(run.companyId);
    const view = viewRun(run);
    // Noted only for a run this request stopped: how many of its cases had ended by then.
    if (wasRunning) hosted?.record?.note(res, 'run-stopped', { run: run.id, passed: view.counts.passed, failed: view.counts.failed, none: view.counts.noResult ?? 0 });
    res.json({ run: view });
  });

  // Screens 3 and 9: the template's latest finished run on the company, and your own agent's latest result per case.
  router.get('/companies/:id/case-results', (req, res) => {
    if (!store.companies.has(req.params.id)) throw new HttpError(404, 'There is no such company.');
    const set = typeof req.query.set === 'string' ? req.query.set : '';
    if (!set) throw new HttpError(400, 'Choose a case set.');
    settleRuns(store);
    res.json(caseResults(store, req.params.id, set));
  });
});
