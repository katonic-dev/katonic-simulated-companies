// Runs Playwright for the test rig and makes sure the whole tree (Playwright, npm, the dev server it starts)
// stops when the rig stops, even when the rig is killed: the rig holds this process's stdin open.
// Usage (from rig/server.mjs): node rig/test-host.mjs <playwright args...>
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';

const cli = path.resolve(process.cwd(), 'node_modules', '@playwright', 'test', 'cli.js');
const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], { stdio: ['ignore', 'inherit', 'inherit'], env: process.env });

function killTree() {
  if (child.exitCode !== null) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch {
    /* already gone */
  }
}

child.on('exit', (code) => process.exit(code ?? 1));
process.stdin.on('end', () => { killTree(); process.exit(130); });
process.stdin.on('error', () => { killTree(); process.exit(130); });
process.stdin.resume();
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { killTree(); process.exit(130); });
