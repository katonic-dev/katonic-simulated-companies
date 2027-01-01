// Cases (screen 3). Owned by builder A2.
//   GET /companies/:id/case-sets                       { sets: CaseSet[], latest, recordedAt } in the order of the company's cases;
//                                                      latest = the set of the company's latest run (screen 3 opens on it)
//   GET /companies/:id/case-proofs?runs=<id>,<id>      CaseProofs: the finished cases of each run with a true proof
//   GET /recorded                                      { sets: RecordedAt[] }: where the demo build holds recorded results
// The results per case are B1's GET /companies/:id/case-results?set=; a run starts with B1's POST /runs.
import { defineRoutes, HttpError } from '../context';
import { realSet } from '../real/cases';
import { isReal } from '../real/mode';
import { listRuns, settleRuns } from '../runs/engine';
import type { CaseProofs, CaseSet, RecordedAt } from '../../shared/types';

export default defineRoutes((router, { store }) => {
  router.get('/companies/:id/case-sets', (req, res) => {
    const company = store.companies.get(req.params.id);
    if (!company) throw new HttpError(404, 'There is no such company.');
    const counts = new Map<string, number>();
    for (const c of company.cases ?? []) if (c.set) counts.set(c.set, (counts.get(c.set) ?? 0) + 1);
    const home = company.startsFrom ?? company.id;
    const real = isReal(store, company.id);
    settleRuns(store);
    // The demo build repeats the results of the template runs that came with it (runs/script.ts). A case none of
    // them holds ends with "No result", so the page says beforehand which sets hold results.
    const shipped = listRuns(store).filter((r) => r.seeded && r.agent.kind === 'template');
    const held = (templateId: string) => {
      const run = shipped.find((r) => r.agent.templateId === templateId && (r.companyId === company.id || r.companyId === company.startsFrom));
      return new Set(run?.cases.map((c) => c.caseId));
    };
    const sets: CaseSet[] = [...counts].map(([id, count]) => {
      const t = store.templates.get(id);
      const runnable = !!t && (t.companyId === home || t.companyId === company.id);
      if (real) return { id, name: t?.name ?? id, count, runnable, realRunnable: !!realSet(company.id, id) };
      const has = held(id);
      return { id, name: t?.name ?? id, count, runnable, recorded: (company.cases ?? []).filter((c) => c.set === id && has.has(c.id)).length };
    });
    let recordedAt: RecordedAt | null = null;
    if (!real) {
      const own = sets.find((s) => s.recorded);
      const other = shipped.find((r) => r.agent.templateId && store.templates.has(r.agent.templateId));
      if (own) recordedAt = { companyId: company.id, companyName: company.name, setId: own.id, setName: own.name };
      else if (other?.agent.templateId)
        recordedAt = { companyId: other.companyId, companyName: other.companyName, setId: other.agent.templateId, setName: store.templates.get(other.agent.templateId)?.name ?? other.agent.templateId };
    }
    // The set of the latest run on this company: what screen 3 shows when the address names no set.
    const setOf = new Map((company.cases ?? []).map((c) => [c.id, c.set]));
    const latestRun = listRuns(store)
      .filter((r) => r.companyId === company.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const latest = latestRun ? (latestRun.cases.map((c) => setOf.get(c.caseId)).find((x) => x && counts.has(x)) ?? null) : null;
    res.json({ sets, latest, recordedAt });
  });

  // Where the demo build holds recorded results: the case sets of the template runs that came with it, but not
  // those of a company that runs for real.
  router.get('/recorded', (_req, res) => {
    const sets: RecordedAt[] = [];
    for (const r of listRuns(store)) {
      const id = r.agent.kind === 'template' ? r.agent.templateId : undefined;
      if (!r.seeded || !id || isReal(store, r.companyId) || sets.some((s) => s.companyId === r.companyId && s.setId === id)) continue;
      sets.push({ companyId: r.companyId, companyName: r.companyName, setId: id, setName: store.templates.get(id)?.name ?? id });
    }
    res.json({ sets });
  });

  router.get('/companies/:id/case-proofs', (req, res) => {
    if (!store.companies.has(req.params.id)) throw new HttpError(404, 'There is no such company.');
    settleRuns(store);
    const ids = typeof req.query.runs === 'string' ? req.query.runs.split(',').filter(Boolean) : [];
    const runs = listRuns(store);
    const proofs: CaseProofs['proofs'] = {};
    for (const id of ids) {
      const run = runs.find((r) => r.id === id && r.companyId === req.params.id);
      if (!run) continue;
      proofs[id] = run.cases
        .filter((c) => (c.status === 'pass' || c.status === 'fail') && c.outcome?.proof && !(c.outcome.proof as { none?: boolean }).none)
        .map((c) => c.caseId);
    }
    res.json({ proofs } satisfies CaseProofs);
  });
});
