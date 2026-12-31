import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, onDataChanged } from './client';

export interface Load<T> {
  data: T | undefined;
  /** The error of the last load. It can be set while `data` still holds the last good data. */
  error: ApiError | undefined;
  /** True until the first load has answered. */
  loading: boolean;
  /** True while a reload or a poll is in flight with data already on screen. */
  refreshing: boolean;
  /** Load again; the current data stays on screen until the new data arrives. */
  reload: () => Promise<void>;
  /** Replace the data in place, e.g. with what a POST returned. */
  setData: (data: T) => void;
}

export interface LoadOptions<T> {
  /** Poll: return a delay in ms to load again after each load, or false to stop. */
  poll?: (data: T) => number | false;
  /**
   * A list that stays current: it loads again when data changes in another window of the app (or this one), and when
   * the window comes back into view. The data on screen stays until the new data arrives.
   */
  live?: boolean;
}

/** Longest wait between two polls after failed polls (the delay doubles after each failure). */
export const POLL_BACKOFF_MAX_MS = 10_000;

const asApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Try again.'));

/**
 * Load data for a page:
 *   const companies = useLoad(() => api.get<{companies: CompanyRow[]}>('/companies'), []);
 *   return <Loaded state={companies}>{(d) => ...}</Loaded>;
 * Every request has its own number and only the answer of the newest one is applied, so an older answer
 * that arrives late never replaces a newer one. A failed poll keeps the last good data, sets `error`
 * and tries again later (2x the delay, up to 10 s); the next good answer clears the error.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], options: LoadOptions<T> = {}): Load<T> {
  const [data, setDataState] = useState<T>();
  const [error, setError] = useState<ApiError>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0); // changes on deps change and unmount
  const seq = useRef(0); // the newest request
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const pollRef = useRef(options.poll);
  pollRef.current = options.poll;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const lastData = useRef<T>();
  const failures = useRef(0);

  const run = useCallback(async (gen: number) => {
    clearTimeout(timer.current);
    const mine = ++seq.current;
    const current = () => gen === generation.current && mine === seq.current;
    if (lastData.current !== undefined) setRefreshing(true);
    let delay: number | false | undefined;
    try {
      const d = await fnRef.current();
      if (!current()) return;
      lastData.current = d;
      failures.current = 0;
      setDataState(d);
      setError(undefined);
      delay = pollRef.current?.(d);
    } catch (e) {
      if (!current()) return;
      setError(asApiError(e));
      failures.current++;
      // Keep polling after a failure, from the last good data, waiting longer each time.
      const base = lastData.current !== undefined ? pollRef.current?.(lastData.current) : undefined;
      if (base !== undefined && base !== false) delay = Math.min(POLL_BACKOFF_MAX_MS, Math.max(base, 1) * 2 ** failures.current);
    } finally {
      if (current()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    if (delay !== undefined && delay !== false && current()) timer.current = setTimeout(() => void run(gen), delay);
  }, []);

  useEffect(() => {
    const gen = ++generation.current;
    lastData.current = undefined;
    failures.current = 0;
    setLoading(true);
    setRefreshing(false);
    setDataState(undefined);
    setError(undefined);
    void run(gen);
    return () => {
      generation.current++;
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => run(generation.current), [run]);

  const live = !!options.live;
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Several changes close together load once.
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (lastData.current !== undefined) void run(generation.current);
      }, 150);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') again();
    };
    const stop = onDataChanged(again);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', again);
    return () => {
      stop();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', again);
    };
  }, [live, run]);
  const setData = useCallback((d: T) => {
    seq.current++; // an answer still in flight must not replace this
    lastData.current = d;
    setDataState(d);
    setError(undefined);
    setLoading(false);
    setRefreshing(false);
    // A page that polls keeps polling from the new data.
    const delay = pollRef.current?.(d);
    clearTimeout(timer.current);
    const gen = generation.current;
    if (delay !== undefined && delay !== false) timer.current = setTimeout(() => void run(gen), delay);
  }, [run]);
  return { data, error, loading, refreshing, reload, setData };
}
