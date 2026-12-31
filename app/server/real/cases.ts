// The cases a real company can run for real, and their tests. A case set is a folder of the cases files
// (<set>/tests.yaml). The files are read by the Python worker (case_worker.py --list): the app has no YAML reader.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { caseIdFor } from '../../shared/ids';
import { realCompany, windowsBasics, workerSettings } from './config';
import type { CheckSpec } from './words';

interface RealSet {
  /** The one system of the company its agent is given. */
  system: string;
  /** Over the words of the case on its proof. */
  askedLabel: string;
  /** Offered only when the agent is the stub, for the tests. */
  stubOnly?: true;
}

const SETS: Record<string, Record<string, RealSet>> = {
  thornmere: {
    'broker-query': { system: 'servicing', askedLabel: 'What the broker asked' },
    'compliance-audit': { system: 'conduct', askedLabel: 'What was asked', stubOnly: true },
  },
};

/** The stub agent (real/worker/stub_agent.py) calls no model. */
export interface OwnAgent {
  /** `<file.py>:<function>`, the file with its whole path: the worker runs in another folder. */
  spec: string;
  stub: boolean;
}

export function ownAgent(): OwnAgent {
  const { agent, dir } = workerSettings();
  // The last colon: a Windows path holds one of its own.
  const at = agent.lastIndexOf(':');
  const file = path.resolve(agent.slice(0, at));
  return { spec: `${file}:${agent.slice(at + 1)}`, stub: file.toLowerCase() === path.join(dir, 'stub_agent.py').toLowerCase() };
}

/** The set when this company runs it for real with the agent as set now. */
export function realSet(companyId: string, set: string | undefined): RealSet | undefined {
  const found = set === undefined ? undefined : SETS[companyId]?.[set];
  return found && (!found.stubOnly || ownAgent().stub) ? found : undefined;
}

export interface CaseTest {
  /** Its place in the file, from 1. */
  n: number;
  name: string;
  turns: string[];
  expected: string[];
  checks: CheckSpec[];
}

export const testsFile = (companyId: string, set: string) => path.join(realCompany(companyId).casesDir, set, 'tests.yaml');

/** The environment every worker gets. The one that runs a case gets a few names more (executor.ts). */
export const workerBasics = () => ({ ...windowsBasics(), PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' });

/** The tests of a set by the app's case id: the ref in round brackets at the end of the name, else the place in the file. */
export function readTests(companyId: string, set: string): Promise<Map<string, CaseTest>> {
  const { python, dir } = workerSettings();
  return new Promise((done, failed) => {
    execFile(
      python,
      [path.join(dir, 'case_worker.py'), '--tests', testsFile(companyId, set), '--list'],
      { env: workerBasics(), windowsHide: true, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return failed(err);
        try {
          const tests = JSON.parse(stdout) as CaseTest[];
          done(new Map(tests.map((t) => [caseIdFor(/\(([A-Z]+-\d+)\)\s*$/.exec(t.name)?.[1] ?? null, set, t.n), t])));
        } catch (e) {
          failed(e);
        }
      },
    );
  });
}
