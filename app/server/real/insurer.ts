// The running company, seen by the app: its health, its admin answers and its OpenAPI documents. Every call has a
// time limit. The key travels in a header only and is never part of an error.
// The address /health is the service check; /health/... is the health system. A system is always <base>/<system>/...

const TIMEOUT_MS = 10_000;

export interface Health {
  status: string;
  insurer: string;
  /** The company's date, yyyy-mm-dd. */
  insurer_date: string;
  key_check: string;
}

/** One operation called, as the company noted it. */
export interface InsurerCall {
  n: number;
  at: string;
  system: string;
  operation: string;
  effect: string;
  door: string;
  outcome: string;
  method?: string;
  path?: string;
  status?: number | null;
  /** On a call MCP refused itself. */
  reason?: string;
  [extra: string]: unknown;
}

export interface CallsAnswer {
  since: string;
  count: number;
  older_calls_dropped: number;
  items: InsurerCall[];
}

/** What changed in one record set. With values, a changed record gives each field's was and now. */
export interface SetChanges {
  added: string[];
  removed: string[];
  changed: Record<string, Record<string, { was: unknown; now: unknown }>>;
  added_records?: Record<string, unknown>;
}

export interface ChangesAnswer {
  compared_with: string;
  changed: boolean;
  record_sets: Record<string, SetChanges>;
  arrivals: Record<string, number>;
  changed_by: Record<string, string[]>;
}

/** The company did not answer, or answered with an error. `status` is 0 when there was no answer. */
export class InsurerError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Insurer = ReturnType<typeof createInsurer>;

export function createInsurer(base: string, key: string) {
  async function ask<T>(method: 'GET' | 'POST', path: string, timeout = TIMEOUT_MS): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, { method, headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(timeout) });
      if (res.ok) return (await res.json()) as T;
    } catch {
      throw new InsurerError(0, `The company gave no answer to ${method} ${path}.`);
    }
    await res.body?.cancel();
    throw new InsurerError(res.status, `The company answered ${method} ${path} with ${res.status}.`);
  }
  return {
    health: (timeout?: number) => ask<Health>('GET', '/health', timeout),
    /** Needs the key, so a good answer shows that the company behind the address is the app's own. */
    state: () => ask<{ insurer_date: string }>('GET', '/admin/state'),
    /** Every record back to the starting data. Clears the calls and the mark too. */
    reset: () => ask<{ applied: boolean }>('POST', '/admin/reset'),
    mark: () => ask<{ applied: boolean }>('POST', '/admin/mark'),
    calls: (sinceMark = false) => ask<CallsAnswer>('GET', `/admin/calls${sinceMark ? '?since=mark' : ''}`),
    /** With every value: what each changed field was and is, and each added record whole. */
    changes: (sinceMark = false) => ask<ChangesAnswer>('GET', `/admin/changes?values=true${sinceMark ? '&since=mark' : ''}`),
    openapi: (system: string) => ask<Record<string, unknown>>('GET', `/${encodeURIComponent(system)}/openapi.json`),
  };
}
