// The one API client every page uses. Paths are written without /api: api.get('/companies').
// A 401 from any call but the session calls signs the visitor out, and the guard sends them to /sign-in.

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: () => void = () => {};

/**
 * Windows of the app tell each other when one has changed data (a run started, a company made or started), so a list
 * open in another window loads again at once (useLoad's `live`). Changes made in this window are told here too.
 */
export const DATA_CHANNEL = 'sicaya-data';
type Listener = () => void;
const listeners = new Set<Listener>();
let channel: BroadcastChannel | null | undefined;
function dataChannel(): BroadcastChannel | null {
  if (channel === undefined) {
    channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DATA_CHANNEL);
    if (channel) channel.onmessage = () => listeners.forEach((l) => l());
  }
  return channel;
}
/** Call `fn` when data changes in this window or another; returns the unsubscribe. */
export function onDataChanged(fn: Listener): () => void {
  dataChannel();
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function dataChanged() {
  dataChannel()?.postMessage('changed');
  // Lists in this window load again on their own next visit; a list on screen here is told after the page moved on.
  setTimeout(() => listeners.forEach((l) => l()), 0);
}
/** Set by AuthProvider. */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/** The visitor's time zone ("Asia/Dubai"), so the days the server words are the visitor's and not the server's. */
const ZONE = ((): Record<string, string> => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone ? { 'X-Time-Zone': zone } : {};
  } catch {
    return {};
  }
})();

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      // Every call asks to be quiet (server/app.ts): an expected miss of a read (400, 404, 409), and the expected
      // refusal of the few changes the server lists (a wrong password, a company name already taken), come back
      // as 200 with the real status in X-Sicaya-Status, so the browser logs no failed request for a page that
      // shows the answer in its own words. The server decides which statuses are quiet; the rest stay as they are.
      headers:
        body === undefined
          ? { Accept: 'application/json', 'X-Sicaya-Quiet': '1', ...ZONE }
          : { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Sicaya-Quiet': '1', ...ZONE },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'The server cannot be reached. Try again.');
  }
  const quiet = Number(res.headers.get('X-Sicaya-Status'));
  const status = res.ok && quiet >= 400 ? quiet : res.status;
  const ok = status >= 200 && status < 300;
  if (status === 401 && !path.startsWith('/session')) onUnauthorized();
  if (ok && method !== 'GET' && !path.startsWith('/session')) dataChanged();
  if (status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!ok) {
    const said = data as { error?: unknown; told?: unknown } | undefined;
    const sentence = typeof said?.error === 'string' && said.error ? said.error : undefined;
    // A 5xx is the service failing, not an answer to show as it is: one plain sentence for all of them. The one
    // exception is a sentence the app itself wrote for the person to read, marked `told` (server/limits.ts): a change
    // that was not kept (507), a preview that is busy or full (503).
    const message =
      status >= 500
        ? said?.told === true && sentence
          ? sentence
          : 'Sicaya cannot reach its service right now. Try again in a moment.'
        : (sentence ?? 'Something went wrong. Try again.');
    throw new ApiError(status, message);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T = void>(path: string) => request<T>('DELETE', path),
};
