// Company records (screen 11, Look inside). Owned by builder A2 from now on; the store is the lead's server/records.ts.
// Every read settles the runs first, so the effects of a case that has just finished are there.
//   GET /companies/:id/records                                   RecordsOverview
//   GET /companies/:id/records/:system/:set?view=now|start       RecordSetAnswer (view default now)
//   GET /companies/:id/records/:system/:set/:recordId            RecordAnswer
// Real mode (server/real): the records are those of the running company.
// Reset to starting data is POST /companies/:id/reset (server/routes/companies.ts, lead).
import { defineRoutes, HttpError } from '../context';
import { readSeedIfExists } from '../data';
import { isReal } from '../real/mode';
import { liveRecords } from '../real/records';
import { changesOf, companyRecords, findRecord, findSet, type CompanyRecordsState } from '../records';
import { settleRuns } from '../runs/engine';
import type { Store } from '../store';
import type { RecordAnswer, RecordExtras, RecordSetAnswer, RecordsOverview, RelatedTable } from '../../shared/types';

interface InsideFile {
  related?: Record<string, (RelatedTable & { note?: string })[]>;
  arrayColumns?: Record<string, string[]>;
  arrayTitles?: Record<string, string>;
  beforeRun?: Record<string, string>;
}

/** What Look inside shows beside a record (server/data/inside/<id>.json, tools/seed-connect.ts). */
function extrasOf(store: Store, companyId: string, system: string, set: string, recordId: string): RecordExtras {
  const company = store.companies.get(companyId);
  const source = company?.startsFrom ?? companyId;
  const file = store.slot('inside-files', () => new Map<string, InsideFile>()).get();
  if (!file.has(source)) file.set(source, readSeedIfExists<InsideFile>(`inside/${source}.json`) ?? {});
  const f = file.get(source)!;
  const prefix = `${system}/${set}/`;
  const pick = (m: Record<string, string> | Record<string, string[]> | undefined) =>
    Object.fromEntries(Object.entries(m ?? {}).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
  return {
    related: f.related?.[`${prefix}${recordId}`] ?? [],
    arrayColumns: pick(f.arrayColumns) as Record<string, string[]>,
    arrayTitles: pick(f.arrayTitles) as Record<string, string>,
    beforeRun: pick(f.beforeRun) as Record<string, string>,
  };
}

async function stateOf(store: Store, id: string): Promise<CompanyRecordsState> {
  if (!store.companies.has(id)) throw new HttpError(404, 'There is no such company.');
  settleRuns(store);
  if (isReal(store, id)) return liveRecords(store, id);
  return companyRecords(store, id);
}

export default defineRoutes((router, { store }) => {
  router.get('/companies/:id/records', async (req, res) => {
    const st = await stateOf(store, req.params.id);
    const systems: RecordsOverview['systems'] = [...st.now.entries()].map(([system, sets]) => {
      const sc = changesOf(st, system);
      return { system, sets: sets.map((s) => ({ id: s.id, count: s.records.length, changed: sc.filter((c) => c.set === s.id).length })), changed: sc.length };
    });
    const body: RecordsOverview = { systems, changed: st.changes.size };
    res.json(body);
  });

  router.get('/companies/:id/records/:system/:set', async (req, res) => {
    const st = await stateOf(store, req.params.id);
    const view = req.query.view === 'start' ? 'start' : 'now';
    const set = findSet(view === 'start' ? st.start : st.now, req.params.system, req.params.set);
    if (!set) throw new HttpError(404, 'There is no such record set.');
    const body: RecordSetAnswer = { set, view, changes: changesOf(st, req.params.system, req.params.set) };
    res.json(body);
  });

  router.get('/companies/:id/records/:system/:set/:recordId', async (req, res) => {
    const st = await stateOf(store, req.params.id);
    const { system, set, recordId } = req.params;
    const now = findRecord(findSet(st.now, system, set), recordId) ?? null;
    const start = findRecord(findSet(st.start, system, set), recordId) ?? null;
    if (!now && !start) throw new HttpError(404, 'There is no such record.');
    const body: RecordAnswer & RecordExtras = { now, start, change: st.changes.get(`${system}/${set}/${recordId}`) ?? null, ...extrasOf(store, req.params.id, system, set, recordId) };
    res.json(body);
  });
});
