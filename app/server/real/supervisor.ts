// Real mode: owns the program of a real company. Starts it, watches it, stops it, and holds its key.
//
//   liveCompany(store, company)   the company as it stands now, for an answer (a scripted company comes back as it is)
//   supervisorOf(id)              start, stop, reset, the client (insurer) and the key. Ask isReal (mode.ts) first
//
// State lives on globalThis, as sessions do, so a rebuild of the back end in dev never orphans the company.
// The key is made here and lives in this process and in the environment of the company (and, later, of the case
// worker). It is never written to a file or a log.
// The program ends with the app, also when the app is killed: real/worker/company_host.py watches its stdin.
// Windows only: it uses taskkill and netstat.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';
import type { Company, RealState } from '../../shared/types';
import { formatCompanyDate, parseCompanyDate } from '../../shared/types/company';
import { HttpError } from '../context';
import type { Store } from '../store';
import { isCommandName, realCompany, redact, windowsBasics, workerSettings, type RealCompany } from './config';
import { createInsurer, type Insurer } from './insurer';
import { isReal } from './mode';

/** A start took about 20 seconds when measured. */
const START_LIMIT_MS = 120_000;
const CHECK_EVERY_MS = 2_000;
/** A running company that misses this many checks in a row is ended. */
const MISSES = 3;
const LINES_KEPT = 200;

const system32 = (exe: string) => path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', exe);

/** What a Windows tool printed; '' when it could not run or found nothing. */
function output(file: string, args: string[]): Promise<string> {
  return new Promise((done) => execFile(file, args, { windowsHide: true, timeout: 20_000 }, (_err, stdout) => done(String(stdout ?? ''))));
}

/** End a process and every process under it. */
export const endTree = (pid: number) => output(system32('taskkill.exe'), ['/PID', String(pid), '/T', '/F']);

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** The process that listens on 127.0.0.1:<port>, also through every address of this computer; undefined when none does. */
async function listenerOn(port: number): Promise<number | undefined> {
  const here = new Set([`127.0.0.1:${port}`, `0.0.0.0:${port}`, `[::]:${port}`]);
  for (const line of (await output(system32('netstat.exe'), ['-ano'])).split('\n')) {
    // Proto, local address, foreign address, state, process. The state is in the language of Windows; a listener is
    // known by its foreign port 0.
    const [proto, local, foreign, , pid] = line.trim().split(/\s+/);
    if (proto === 'TCP' && here.has(local) && foreign.endsWith(':0')) return Number(pid);
  }
  return undefined;
}

export class Supervisor {
  readonly cfg: RealCompany;
  /** Serve it only to the signed-in user who connects an agent. Never store or log it. */
  readonly key = `sk_${randomBytes(11).toString('hex').slice(0, 21)}`;
  readonly insurer: Insurer;
  private state: RealState['state'] = 'not-started';
  private reason?: string;
  /** True from a missed check or call until the next check that it answers. */
  private quiet = false;
  private today: string;
  private child?: ChildProcess;
  /** The process of the program itself: the child is only the launcher of its virtual environment. */
  private hostPid?: number;
  private lines: string[] = [];
  /** Goes up with every start, stop and failure, so work begun before it is dropped. */
  private turn = 0;
  private ending: Promise<unknown> = Promise.resolve();

  constructor(cfg: RealCompany) {
    this.cfg = cfg;
    this.today = cfg.today;
    this.insurer = createInsurer(cfg.base, this.key);
  }

  view(): RealState & { today: string } {
    return { state: this.state, ...(this.reason ? { reason: this.reason } : {}), ...(this.state === 'running' && this.quiet ? { answering: false as const } : {}), today: this.today };
  }

  /** A call to the running company got no answer. The watch clears it at its next good check. */
  missedAnswer(): void {
    this.quiet = true;
  }

  get running(): boolean {
    return this.state === 'running';
  }

  /** Answers at once; the state goes from starting to running or failed. Nothing happens when it is on its way or up. */
  start(): void {
    if (this.state === 'starting' || this.state === 'running') return;
    const turn = ++this.turn;
    this.state = 'starting';
    this.reason = undefined;
    this.quiet = false;
    this.bringUp(turn).catch((err) => this.fail(turn, `The company could not start. ${err instanceof Error ? err.message : ''}`.trim()));
  }

  /** Resolves when the program has ended. */
  async stop(): Promise<void> {
    this.turn++;
    this.state = 'not-started';
    this.reason = undefined;
    this.end();
    await this.ending;
  }

  private async bringUp(turn: number): Promise<void> {
    await this.ending;
    const { cfg } = this;
    const host = path.join(workerSettings().dir, 'company_host.py');
    if (!isCommandName(cfg.python) && !fs.existsSync(cfg.python)) {
      return this.fail(turn, 'The company could not start. The Python that runs it is not on this computer. Set it up as the README of the app says, under Real mode.');
    }
    if (!fs.existsSync(path.join(cfg.dir, 'main.py')) || !fs.existsSync(host)) {
      return this.fail(turn, 'The company could not start. Its program is not on this computer.');
    }
    if (!(await this.portIsFree())) return this.fail(turn, this.busy());
    if (turn !== this.turn) return;

    const child = spawn(cfg.python, [host, '--dir', cfg.dir, '--port', String(cfg.port)], {
      cwd: cfg.dir,
      // A list by name, never a copy of the app's environment: the company must not see a model key.
      env: {
        ...windowsBasics(),
        INSURER_API_KEY: this.key,
        INSURER_TODAY: cfg.today,
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHONIOENCODING: 'utf-8',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child = child;
    this.lines = [];
    child.stdin.on('error', () => {});
    for (const stream of [child.stdout, child.stderr]) createInterface({ input: stream }).on('line', (line) => this.heard(child, line));
    child.on('error', () => this.fail(turn, 'The company could not start. The Python that runs it did not open.'));
    child.on('close', () => void this.closed(child, turn));

    const limit = Date.now() + START_LIMIT_MS;
    while (turn === this.turn) {
      const health = await this.insurer.health(3_000).catch(() => undefined);
      if (turn !== this.turn) return;
      // The key check shows that this is the app's own company, not another one on the same address.
      if (health?.status === 'ok' && (await this.insurer.state().catch(() => undefined))) {
        if (turn !== this.turn) return;
        this.today = health.insurer_date;
        this.state = 'running';
        return void this.watch(turn);
      }
      if (Date.now() > limit) return this.fail(turn, 'The company did not answer within two minutes of starting.');
      await wait(500, undefined, { ref: false });
    }
  }

  private async watch(turn: number): Promise<void> {
    let missed = 0;
    while (true) {
      await wait(CHECK_EVERY_MS, undefined, { ref: false });
      if (turn !== this.turn) return;
      const ok = await this.insurer.health().then((h) => h.status === 'ok', () => false);
      missed = ok ? 0 : missed + 1;
      this.quiet = !ok;
      if (missed >= MISSES) return this.fail(turn, 'The company stopped answering. Start it again.');
    }
  }

  /** The program ended by itself: a stop or a failure has moved the turn on before it ends the program. */
  private async closed(child: ChildProcess, turn: number): Promise<void> {
    if (this.child === child) this.forgetPid();
    if (turn !== this.turn) return;
    if (this.state === 'running') return this.fail(turn, 'The company stopped on its own. Start it again.');
    if ((await listenerOn(this.cfg.port)) !== undefined) return this.fail(turn, this.busy());
    const last = this.lines.at(-1)?.trim().slice(0, 300);
    this.fail(turn, `The company stopped while it was starting.${last ? ` Its last message was: ${last}` : ''}`);
  }

  private fail(turn: number, reason: string): void {
    if (turn !== this.turn) return;
    this.turn++;
    this.state = 'failed';
    this.reason = redact(reason, [this.key]);
    this.end();
  }

  private busy(): string {
    return `Another program on this computer is using port ${this.cfg.port}. Close it, then start the company again.`;
  }

  private heard(child: ChildProcess, line: string): void {
    if (child !== this.child) return;
    const pid = /^company-host pid (\d+)$/.exec(line.trim());
    if (pid) {
      this.hostPid = Number(pid[1]);
      return this.keepPid(this.hostPid);
    }
    if (line.trim()) this.lines.push(line);
    if (this.lines.length > LINES_KEPT) this.lines.shift();
  }

  /** Ends the program, if there is one. `ending` resolves when it is gone. */
  private end(): void {
    const child = this.child;
    const hostPid = this.hostPid;
    this.child = undefined;
    this.hostPid = undefined;
    if (!child?.pid) return;
    const pid = child.pid;
    const before = this.ending;
    this.ending = (async () => {
      await before;
      child.stdin?.end();
      if (child.exitCode === null && child.signalCode === null) await endTree(pid);
      const limit = Date.now() + 10_000;
      while (Date.now() < limit) {
        const launcherGone = child.exitCode !== null || child.signalCode !== null;
        if (launcherGone && (hostPid === undefined || !alive(hostPid))) break;
        await wait(50);
      }
      this.forgetPid();
    })();
  }

  /* ----- The pid file: only for a company left on the port by an app that is gone. It holds two process numbers. ----- */

  private get pidFile(): string {
    return path.resolve(process.cwd(), '.sicaya-state', `company-${this.cfg.id}-${this.cfg.port}.pid`);
  }

  private keepPid(pid: number): void {
    try {
      fs.mkdirSync(path.dirname(this.pidFile), { recursive: true });
      fs.writeFileSync(this.pidFile, JSON.stringify({ company: pid, app: process.pid }));
    } catch {
      /* The company ends with the app without this file too. */
    }
  }

  private forgetPid(): void {
    if (this.keptPid()?.app === process.pid) fs.rmSync(this.pidFile, { force: true });
  }

  private keptPid(): { company: number; app: number } | undefined {
    try {
      const kept = JSON.parse(fs.readFileSync(this.pidFile, 'utf8')) as { company?: unknown; app?: unknown };
      if (Number.isInteger(kept.company) && Number.isInteger(kept.app)) return kept as { company: number; app: number };
    } catch {
      /* no file */
    }
    return undefined;
  }

  /**
   * True when nothing listens on the port. A company that an app of this folder started, that still owns the port and
   * whose app is gone is ended first. Anything else is left alone.
   */
  private async portIsFree(): Promise<boolean> {
    const owner = await listenerOn(this.cfg.port);
    if (owner === undefined) return true;
    const kept = this.keptPid();
    if (!kept || kept.company !== owner || alive(kept.app)) return false;
    // Windows gives the number of an ended process to a new one, so look at what the process is too.
    const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const line = await output(powershell, ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${owner}').CommandLine`]);
    if (!line.includes('company_host.py')) return false;
    await endTree(owner);
    for (let i = 0; i < 20; i++) {
      if ((await listenerOn(this.cfg.port)) === undefined) return true;
      await wait(250);
    }
    return false;
  }
}

const g = globalThis as typeof globalThis & { __sicayaSupervisors?: Map<string, Supervisor> };
const all = (g.__sicayaSupervisors ??= new Map<string, Supervisor>());

/** The supervisor of a company of the real registry, made at the first ask. */
export function supervisorOf(companyId: string): Supervisor {
  let s = all.get(companyId);
  if (!s) all.set(companyId, (s = new Supervisor(realCompany(companyId))));
  return s;
}

/** The program of a real company back to its starting data. One that is not running starts from that data anyway. */
export async function resetProgram(companyId: string): Promise<void> {
  const s = supervisorOf(companyId);
  if (!s.running) return;
  await s.insurer.reset().catch(() => {
    s.missedAnswer();
    throw new HttpError(409, 'The company did not answer, so nothing was reset. Try again.');
  });
}

/** True when a text holds the key of a company. Nothing that does is ever saved (server/persist.ts). */
export function holdsCompanyKey(text: string): boolean {
  return [...all.values()].some((s) => text.includes(s.key));
}

/**
 * The company as it stands now. For a real company the status and the date come from its program, whatever the store
 * (or a file saved earlier) says; the store is not changed. A scripted company is returned as it is.
 */
export function liveCompany(store: Pick<Store, 'companies'>, company: Company): Company {
  if (!isReal(store, company.id)) return company;
  const { today, ...real } = supervisorOf(company.id).view();
  const day = parseCompanyDate(today);
  return {
    ...company,
    status: real.state === 'running' ? 'running' : 'not-started',
    ...(day ? { companyDate: formatCompanyDate(day) } : {}),
    real,
  };
}
