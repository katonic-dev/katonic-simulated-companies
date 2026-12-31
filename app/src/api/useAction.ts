import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './client';

export interface Action<A extends unknown[], R> {
  /** Run the change. Resolves to its result, or to undefined when it failed (the error is then in `error`). Never throws. */
  run: (...args: A) => Promise<R | undefined>;
  /** True while the change is in flight: disable its button. */
  busy: boolean;
  /** The error of the last run, to show with <ActionError error={...} />. */
  error: ApiError | undefined;
  /** Clear the error. */
  reset: () => void;
}

/**
 * Every change through the API (POST, PUT, PATCH, DELETE) goes through this hook, so pages agree on the busy
 * state and on how a failure is shown:
 *   const start = useAction(() => api.post<{ company: Company }>(`/companies/${id}/start`));
 *   <Button disabled={start.busy} onClick={async () => { const r = await start.run(); if (r) setCompany(r.company); }}>Start</Button>
 *   <ActionError error={start.error} />
 * After a change the page calls reload() of its useLoad, or setCompany() / setData() with what came back.
 * A result that arrives after the page is gone is dropped. A second run while one is in flight is ignored.
 */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>): Action<A, R> {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (...args: A) => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const r = await fnRef.current(...args);
      return mounted.current ? r : undefined;
    } catch (e) {
      if (mounted.current) setError(e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Try again.'));
      return undefined;
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);
  const reset = useCallback(() => setError(undefined), []);
  return { run, busy, error, reset };
}
