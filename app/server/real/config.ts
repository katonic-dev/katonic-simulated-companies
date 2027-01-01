// Real mode: which companies can run for real, and their settings. One entry: thornmere.
// A second real company later is one more entry here.
// Every path and port has an environment override. Nothing in this file is read unless real mode is on
// (server/real/mode.ts), except the ids of the registry.
import path from 'node:path';

type Env = Record<string, string | undefined>;

export interface RealCompany {
  id: string;
  /** The working folder of the company's program (the read-only export). Nothing is written there. */
  dir: string;
  /** The Python that runs the company and its seed dump: a whole path, or a command name found on the PATH. */
  python: string;
  port: number;
  /** http://127.0.0.1:<port>. The address of a system is `<base>/<system>/...`. */
  base: string;
  /** The company's date (yyyy-mm-dd), fixed when it starts: the right answers are written for it. */
  today: string;
  /** Holds <set>/tests.yaml. */
  casesDir: string;
}

const text = (env: Env, name: string, otherwise: string) => env[name]?.trim() || otherwise;

/** The app's own Python, where the README's setup puts it: real/.venv. Windows keeps it in Scripts, the others in bin. */
export function ownPython(platform: string = process.platform): string {
  const venv = path.resolve(process.cwd(), 'real', '.venv');
  return platform === 'win32' ? path.join(venv, 'Scripts', 'python.exe') : path.join(venv, 'bin', 'python');
}

/** True for a bare command such as `python` or `py`: the system finds it on the PATH, so it is not a file to look for. */
export const isCommandName = (python: string) => !/[\\/]/.test(python);

function whole(env: Env, name: string, otherwise: number, min: number, max: number): number {
  const given = env[name]?.trim();
  if (!given) return otherwise;
  const n = Number(given);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}

function thornmere(env: Env): RealCompany {
  const port = whole(env, 'SICAYA_THORNMERE_PORT', 8216, 1, 65535);
  return {
    id: 'thornmere',
    // A path that is not whole is read from the app's folder.
    dir: path.resolve(process.cwd(), text(env, 'SICAYA_THORNMERE_DIR', '../companies/demo-insurer')),
    python: text(env, 'SICAYA_THORNMERE_PYTHON', ownPython()),
    port,
    base: `http://127.0.0.1:${port}`,
    today: '2026-11-26',
    casesDir: path.resolve(process.cwd(), text(env, 'SICAYA_CASES_DIR', 'real/cases')),
  };
}

const REGISTRY = new Map<string, (env: Env) => RealCompany>([['thornmere', thornmere]]);

/** The ids that can run for real. */
export const REAL_IDS: readonly string[] = [...REGISTRY.keys()];

/** The settings of a company of the registry. Ask isReal (mode.ts) first. */
export function realCompany(id: string, env: Env = process.env): RealCompany {
  const make = REGISTRY.get(id);
  if (!make) throw new Error(`${id} is not in the real registry.`);
  return make(env);
}

/** What a Windows program needs to start, by name. Every child gets this and its own few names, never the whole environment. */
export function windowsBasics(env: Env = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of [
    'SystemRoot', 'SystemDrive', 'windir', 'ComSpec', 'PATH', 'PATHEXT',
    'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA',
  ]) {
    const value = env[name];
    if (value !== undefined) out[name] = value;
  }
  return out;
}

export interface WorkerSettings {
  /** The folder of the Python workers. Outside server/, so saving one never rebuilds the back end. */
  dir: string;
  /** The app's own Python (real/.venv). */
  python: string;
  /** Your own agent, `<file.py>:<function>`. */
  agent: string;
  /** How long to wait after a rate limit, and how many times to try again. */
  rateWaitSeconds: number;
  rateRetries: number;
}

export function workerSettings(env: Env = process.env): WorkerSettings {
  const real = path.resolve(process.cwd(), 'real');
  return {
    dir: path.join(real, 'worker'),
    python: text(env, 'SICAYA_AGENT_PYTHON', ownPython()),
    agent: text(env, 'SICAYA_OWN_AGENT', `${path.join(real, 'agents', 'ported_agent.py')}:agent`),
    rateWaitSeconds: whole(env, 'SICAYA_RATE_WAIT_SECONDS', 90, 0, 3600),
    rateRetries: whole(env, 'SICAYA_RATE_RETRIES', 3, 0, 20),
  };
}

export const MODEL_NAMES = ['MODEL_BASE_URL', 'MODEL_NAME', 'MODEL_API_KEY'] as const;

export interface ModelSettings {
  /** The three names and their values, for the environment of the case worker only. Never answer, store or log them. */
  env: Partial<Record<(typeof MODEL_NAMES)[number], string>>;
  /** The names that are not set. */
  missing: string[];
}

export function modelSettings(env: Env = process.env): ModelSettings {
  const out: ModelSettings = { env: {}, missing: [] };
  for (const name of MODEL_NAMES) {
    const value = env[name]?.trim();
    if (value) out.env[name] = value;
    else out.missing.push(name);
  }
  return out;
}

const HIDDEN = '[key removed]';

/**
 * Takes the keys out of a text before it is stored or shown: the model key of this process, and the ones given
 * (the company key, which only its supervisor holds). Everything a worker returns and a company's failure reason
 * goes through here.
 */
export function redact(value: string, secrets: readonly (string | undefined)[] = [], env: Env = process.env): string {
  const all = [env.MODEL_API_KEY, env.MODEL_API_KEY?.trim(), ...secrets].filter((s): s is string => !!s && s.trim() !== '');
  // The longest first, so a key that holds another one leaves nothing behind.
  let out = value;
  for (const s of [...new Set(all)].sort((a, b) => b.length - a.length)) out = out.replaceAll(s, HIDDEN);
  return out;
}
