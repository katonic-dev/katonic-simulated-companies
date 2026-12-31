// Types shared by the front end (src/) and the dummy back end (server/). Import from here:
//   import type { Company, Run, Template } from '../../shared/types';
// This file is a barrel. Each area adds its types in its own file (README "Who serves what"):
//   shared/types/core.ts     lead (User, ApiErrorBody)
//   shared/types/records.ts  lead contract (the company records store, effects of runs)
//   shared/types/company.ts  A1 (Company, facts, systems, named doors)
//   shared/types/tabs.ts     A2 (CaseDef, connect, cases, look inside)
//   shared/types/runs.ts     B1 then B2 (Run, CaseOutcome, case results, proof, compare)
//   shared/types/named.ts    C1 (products, a company of your own)
//   shared/types/catalog.ts  C2 (Template, Pack)
// The id scheme is in shared/ids.ts. Additive edits only; never rename or remove a field another part relies on.

export * from './types/core';
export * from './types/records';
export * from './types/company';
export * from './types/tabs';
export * from './types/runs';
export * from './types/named';
export * from './types/catalog';
