// What each person of a hosted copy did, for its owners (the Activity screen, server/routes/activity.ts).
//
// Nothing is recorded for this beside the sign-ins (server/people.ts): the figures are worked out from what each
// person keeps here, their companies and their runs. So a run made before this screen existed counts too, and a run
// a person deleted with "Start again" (POST /api/reset) no longer does.
//
// Where the figures of one person come from:
//   - their data in memory, when they are at work (server/stores.ts, peek);
//   - else their saved file. A file is 1 to 5 MB, so its figures are kept here and worked out again only when the
//     file changed (its time and size), or while a run in it is still going: its counts change with the clock.
// Days are days of UTC: the owner and the people may be anywhere.
//
// The past comes from the record of the copy (server/record.ts), which keeps one line for each sign-in, company
// started and run started: sign-ups and active people week by week, how far people got, and the runs of a day whether
// they were kept or not. What a person keeps today still gives the figures of each person against their limits.
//
// What the owners are NOT shown: anything a person typed or made. The sign-in page promises it ("They do not see
// what your companies or runs hold"). So a run on a company of the person's own is counted under the company it was
// started from, never under the name the person gave it, and a run of their own agent is "Their own agent".
import type { Limits } from './limits';
import type { People } from './people';
import { savedOf, savedStamp } from './persist';
import type { ActivityRecord, Step } from './record';
import { movesUntil, viewRun, type StoredRun } from './runs/engine';
import { userIdOf } from './session';
import type { Store } from './store';
import type { ActivityAnswer, Company, PersonActivity } from '../shared/types';

const DAY = 24 * 60 * 60 * 1000;
/** The days the chart of runs shows. */
export const ACTIVITY_DAYS = 14;
/** "Active": signed in, changed something or started a run within this many days. */
export const ACTIVE_DAYS = 7;
const TOP = 5;
/** How a run of a person's own agent is named: never by a name the person gave it. */
const OWN_AGENT = 'Their own agent';

/** What one person keeps, counted. Runs that came with the app are never counted: only the ones the person started. */
export interface Figures {
  ownCompanies: number;
  /** Companies the person started that are running now: not the ones that run from the start. */
  started: number;
  runs: number;
  passed: number;
  failed: number;
  noResult: number;
  lastRunAt?: string;
  /** A run of theirs is still going: until this time the counts change with the clock. Absent when none is. */
  movesUntil?: number;
  /** Runs started on each day of UTC (yyyy-mm-dd). */
  byDay: Map<string, number>;
  byCompany: Map<string, number>;
  byAgent: Map<string, number>;
}

/** The name a run's company is counted under: never a name the person typed (see the top of this file). */
function companyLabel(byId: Map<string, Company>, companyId: string): string {
  const company = byId.get(companyId);
  if (!company) return 'A company that is no longer there';
  if (!company.own) return company.name;
  const from = company.startsFrom ? byId.get(company.startsFrom) : undefined;
  return from && !from.own ? `A company of their own, from ${from.name}` : 'A company of their own';
}

/** `runningAtStart`: the ids of the companies that run in the starting data, which nobody had to start. */
export function figuresOf(companies: Iterable<Company>, runs: Iterable<StoredRun>, now: number, runningAtStart: ReadonlySet<string> = new Set()): Figures {
  const f: Figures = { ownCompanies: 0, started: 0, runs: 0, passed: 0, failed: 0, noResult: 0, byDay: new Map(), byCompany: new Map(), byAgent: new Map() };
  const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  const byId = new Map<string, Company>();
  for (const c of companies) {
    byId.set(c.id, c);
    if (c.own) f.ownCompanies++;
    if (c.status === 'running' && (c.own || !runningAtStart.has(c.id))) f.started++;
  }
  for (const stored of runs) {
    if (stored.seeded) continue;
    const run = viewRun(stored, now);
    const until = movesUntil(stored);
    if (until > now && until > (f.movesUntil ?? 0)) f.movesUntil = until;
    f.runs++;
    f.passed += run.counts.passed;
    f.failed += run.counts.failed;
    f.noResult += run.counts.noResult ?? 0;
    const at = Date.parse(run.createdAt);
    if (Number.isFinite(at)) {
      const iso = new Date(at).toISOString();
      if (!f.lastRunAt || iso > f.lastRunAt) f.lastRunAt = iso;
      add(f.byDay, iso.slice(0, 10));
    }
    add(f.byCompany, companyLabel(byId, run.companyId));
    add(f.byAgent, run.agent.kind === 'template' ? run.agentLabel || 'An agent template' : OWN_AGENT);
  }
  return f;
}

export interface ActivityOptions {
  people: People;
  limits: Limits;
  /** The data of a person who is at work now, or undefined. */
  peek: (userId: string) => Store | undefined;
  /** The ids of the companies that run in the starting data. Asked once, at the first look. */
  runningAtStart?: () => ReadonlySet<string>;
  /** How many people who are not invited hold data here (GitHub open to anyone). They are not in the figures. */
  uninvited?: () => number;
  /** The record of the copy (server/record.ts): what happened here over time. */
  record?: ActivityRecord | null;
  now?: () => number;
}

export interface Activity {
  answer(me: string): ActivityAnswer;
}

/** Monday-to-Sunday weeks of UTC: two times in the same one give the same number. */
const weekOf = (iso: string): number => Math.floor((Math.floor(Date.parse(iso) / DAY) + 3) / 7);

export function createActivity(options: ActivityOptions): Activity {
  const now = options.now ?? Date.now;
  const record = options.record ?? null;
  const kept = new Map<string, { stamp: string; figures: Figures; savedAt?: string }>();
  let atStart: ReadonlySet<string> | undefined;
  const runningAtStart = (): ReadonlySet<string> => (atStart ??= options.runningAtStart?.() ?? new Set());

  /** The figures of one person, and what is known of their file. Undefined: they keep nothing here. */
  const of = (userId: string, at: number): { figures: Figures; savedAt?: string; bytes?: number } | undefined => {
    const onDisk = savedStamp(userId);
    const store = options.peek(userId);
    if (store) return { figures: figuresOf(store.companies.values(), store.runs.values() as Iterable<StoredRun>, at, runningAtStart()), ...(onDisk ? { bytes: onDisk.bytes, savedAt: onDisk.savedAt } : {}) };
    if (!onDisk) {
      kept.delete(userId);
      return undefined;
    }
    let held = kept.get(userId);
    // A run that was still going when the file was written is counted as it stands now: viewRun works it out. So
    // figures worked out while one was going are good for that moment only, and the file is read again.
    if (!held || held.stamp !== onDisk.stamp || held.figures.movesUntil !== undefined) {
      const saved = savedOf(userId);
      if (!saved) return undefined;
      held = { stamp: onDisk.stamp, figures: figuresOf(saved.companies, saved.runs, at, runningAtStart()), savedAt: onDisk.savedAt };
      kept.set(userId, held);
    }
    return { figures: held.figures, savedAt: held.savedAt, bytes: onDisk.bytes };
  };

  return {
    answer(me) {
      const at = now();
      const rows = options.people.list(me);
      const days = new Map<string, number>();
      for (let i = ACTIVITY_DAYS - 1; i >= 0; i--) days.set(new Date(at - i * DAY).toISOString().slice(0, 10), 0);
      const companies = new Map<string, number>();
      const agents = new Map<string, number>();
      const totals = { mayIn: 0, active: 0, runs: 0, runsLately: 0, passed: 0, failed: 0, noResult: 0 };
      const latelyFrom = new Date(at - ACTIVE_DAYS * DAY).toISOString();
      const people: PersonActivity[] = [];
      for (const row of rows) {
        const userId = userIdOf(row.address);
        const found = of(userId, at);
        const f = found?.figures;
        // How far they got: the furthest of what the record holds of them and of what they keep today (a person who
        // was here before the record began has runs it never saw).
        const did = record?.of(userId);
        const here = Boolean(row.lastSeen) || row.status === 'signed-in' || Boolean(found) || Boolean(did);
        const keeps: Step = f ? (f.byAgent.has(OWN_AGENT) ? 3 : f.runs > 0 ? 2 : f.started > 0 || f.ownCompanies > 0 ? 1 : 0) : 0;
        const step = here ? (Math.max(keeps, did?.step ?? 0) as Step) : undefined;
        const cameBack = (did?.weeks ?? 0) > 1 || (row.firstSeen !== undefined && row.lastSeen !== undefined && weekOf(row.firstSeen) !== weekOf(row.lastSeen));
        const lastActive = [row.lastSeen, found?.savedAt, f?.lastRunAt].filter((x): x is string => Boolean(x)).sort().pop();
        if (row.status === 'signed-in' || row.status === 'invited') totals.mayIn++;
        if (lastActive && lastActive >= latelyFrom) totals.active++;
        if (f) {
          totals.runs += f.runs;
          totals.passed += f.passed;
          totals.failed += f.failed;
          totals.noResult += f.noResult;
          for (const [day, n] of f.byDay) {
            if (days.has(day)) days.set(day, (days.get(day) ?? 0) + n);
            if (day >= latelyFrom.slice(0, 10)) totals.runsLately += n;
          }
          for (const [name, n] of f.byCompany) companies.set(name, (companies.get(name) ?? 0) + n);
          for (const [name, n] of f.byAgent) agents.set(name, (agents.get(name) ?? 0) + n);
        }
        people.push({
          address: row.address,
          role: row.role,
          status: row.status,
          signIns: row.signIns ?? 0,
          ownCompanies: f?.ownCompanies ?? 0,
          started: f?.started ?? 0,
          runs: f?.runs ?? 0,
          passed: f?.passed ?? 0,
          failed: f?.failed ?? 0,
          noResult: f?.noResult ?? 0,
          ...(row.name ? { name: row.name } : {}),
          ...(row.you ? { you: true } : {}),
          ...(row.lastSeen ? { lastSeen: row.lastSeen } : {}),
          ...(lastActive ? { lastActive } : {}),
          ...(step !== undefined ? { step } : {}),
          ...(cameBack ? { cameBack: true } : {}),
          ...(found?.bytes !== undefined ? { dataMb: Math.round((found.bytes / 1_048_576) * 10) / 10 } : {}),
        });
      }
      const top = (map: Map<string, number>) =>
        [...map.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, TOP)
          .map(([name, runs]) => ({ name, runs }));
      const uninvited = options.uninvited?.() ?? 0;
      // From the day the record began, a run counts on the day it was started whoever started it, invited or not,
      // and whether it was kept or not. Before that only the runs invited people still keep are known. The larger
      // of the two is shown: right on every day but the first of the record, when each of the two misses a part
      // (the record what came before it began, the kept runs what was deleted and what people who are not invited
      // started), and the larger is the nearer.
      // The runs of the last seven days are then today's and those of the six days before it: the last seven bars.
      let runsLately = totals.runsLately;
      if (record) {
        runsLately = 0;
        const firstDay = new Date(at - (ACTIVE_DAYS - 1) * DAY).toISOString().slice(0, 10);
        for (const [day, keptRuns] of days) {
          const runs = Math.max(keptRuns, record.runsOn(day));
          days.set(day, runs);
          if (day >= firstDay) runsLately += runs;
        }
      }
      // The busiest first; among those who did nothing, by address.
      people.sort((a, b) => b.runs - a.runs || (b.lastActive ?? '').localeCompare(a.lastActive ?? '') || a.address.localeCompare(b.address));
      return {
        people,
        totals: { ...totals, runsLately },
        days: [...days.entries()].map(([day, runs]) => ({ day, runs })),
        topCompanies: top(companies),
        topAgents: top(agents),
        limits: { companies: options.limits.companies, runs: options.limits.runs, dataMb: options.limits.dataMb },
        activeDays: ACTIVE_DAYS,
        ...(uninvited > 0 ? { uninvited } : {}),
        ...(record ? { record: record.sums() } : {}),
      };
    },
  };
}
