// The switch of real mode. Real mode is on only when this process has SICAYA_REAL=thornmere (a list of ids with
// commas); it is off by default. isReal() is the one gate: a route asks it and takes its real branch, or stays scripted.
// SICAYA_TEST_HOLDS=1 (the scripted tests and the rig) and SICAYA_REAL are never combined: real mode is refused.
import { REAL_IDS } from './config';
import type { Store } from '../store';

export interface Mode {
  /** The companies that run for real. Empty: real mode is off. */
  ids: readonly string[];
  /** Why real mode was asked for and is not on. */
  refused?: string;
}

/** The mode an environment asks for. */
export function modeOf(env: Record<string, string | undefined>): Mode {
  const asked = (env.SICAYA_REAL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (asked.length === 0) return { ids: [] };
  if (env.SICAYA_TEST_HOLDS === '1') {
    return { ids: [], refused: 'Real mode is refused: SICAYA_REAL and SICAYA_TEST_HOLDS=1 cannot be used together. Everything stays scripted.' };
  }
  const unknown = asked.filter((id) => !REAL_IDS.includes(id));
  if (unknown.length > 0) {
    return { ids: [], refused: `Real mode is refused: SICAYA_REAL can only be ${REAL_IDS.join(', ')}. Everything stays scripted.` };
  }
  return { ids: [...new Set(asked)] };
}

/** The mode of this process, read once when it starts. */
export const MODE: Mode = modeOf(process.env);

// One line, once per process, also when the back end is rebuilt in dev.
const g = globalThis as typeof globalThis & { __sicayaRealRefused?: boolean };
if (MODE.refused && !g.__sicayaRealRefused) {
  g.__sicayaRealRefused = true;
  console.error(MODE.refused);
}

/** True when this company runs for real. A company of your own started from a real one stays scripted. */
export function isReal(store: Pick<Store, 'companies'>, companyId: string, mode: Mode = MODE): boolean {
  if (!mode.ids.includes(companyId)) return false;
  const company = store.companies.get(companyId);
  return !!company && !company.startsFrom;
}
