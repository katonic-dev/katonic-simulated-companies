// The operations of a running company, read from the OpenAPI document of each system. The company makes its MCP tools
// from the same document, in the same order. Also the words the app shows for a row of the company's record of calls.
import type { CallRow } from '../../shared/types';
import type { InsurerCall } from './insurer';
import { supervisorOf } from './supervisor';

export interface Operation {
  /** The operation id: the name of the tool. */
  id: string;
  /** "Read", "Draft" or "Change". */
  effect: string;
}

/** System id to its operations, in the order of its document. */
export type Catalogue = ReadonlyMap<string, readonly Operation[]>;

const EFFECTS: Record<string, string> = { read: 'Read', draft: 'Draft', change: 'Change' };
const DOORS: Record<string, string> = { mcp: 'MCP', api: 'OpenAPI' };
const OUTCOMES: Record<string, string> = { answered: 'Answered', applied: 'Applied', refused: 'Refused', 'not applied': 'Refused' };

export const effectWord = (effect: string): string => EFFECTS[effect] ?? effect;
export const doorWord = (door: string): string => DOORS[door] ?? door;
export const outcomeWord = (outcome: string): string => OUTCOMES[outcome] ?? outcome;

/** A row of the record of calls as the app shows it. */
export function callRow(call: InsurerCall): CallRow {
  return { operation: call.operation, system: call.system, door: doorWord(call.door), outcome: outcomeWord(call.outcome) };
}

function operationsOf(document: Record<string, unknown>): Operation[] {
  const out: Operation[] = [];
  for (const methods of Object.values((document.paths ?? {}) as Record<string, Record<string, unknown>>)) {
    for (const entry of Object.values(methods)) {
      const op = entry as { operationId?: unknown; 'x-effect'?: unknown } | null;
      if (typeof op?.operationId === 'string') out.push({ id: op.operationId, effect: effectWord(String(op['x-effect'] ?? '')) });
    }
  }
  return out;
}

// The program does not change while the app runs, so its documents are read once. A failed read is not kept.
const read = new Map<string, Catalogue>();
const reading = new Map<string, Promise<Catalogue>>();

/** What was read since the app started, also when the company has stopped since; undefined before the first read. */
export function knownCatalogue(companyId: string): Catalogue | undefined {
  return read.get(companyId);
}

/** Needs a running company; throws InsurerError when it does not answer. */
export function catalogueOf(companyId: string, systems: readonly string[]): Promise<Catalogue> {
  const known = read.get(companyId);
  if (known) return Promise.resolve(known);
  let now = reading.get(companyId);
  if (!now) {
    now = (async () => {
      const { insurer } = supervisorOf(companyId);
      const out = new Map<string, Operation[]>();
      // One after another: the company builds each document at its first ask, one at a time.
      for (const system of systems) out.set(system, operationsOf(await insurer.openapi(system)));
      read.set(companyId, out);
      return out;
    })().finally(() => reading.delete(companyId));
    reading.set(companyId, now);
  }
  return now;
}
