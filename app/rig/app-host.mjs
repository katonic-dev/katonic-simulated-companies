// Runs the built app (dist-server/index.js) for the test rig, unchanged, with two guards:
// 1. the app listens on 127.0.0.1 only (its own code listens on every address);
// 2. it stops when the rig stops, even when the rig is killed: the rig holds this process's stdin open,
//    and when the rig ends, stdin ends.
// Started by rig/server.mjs with cwd = the project and PORT = the inner port.
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (typeof args[0] === 'number' && (args.length === 1 || typeof args[1] === 'function')) args.splice(1, 0, '127.0.0.1');
  return listen.apply(this, args);
};

process.stdin.on('end', () => process.exit(0));
process.stdin.on('error', () => process.exit(0));
process.stdin.resume();

await import(pathToFileURL(path.resolve(process.cwd(), 'dist-server', 'index.js')).href);
