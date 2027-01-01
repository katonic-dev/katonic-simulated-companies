// Real mode for a hand check: the app on 8870 with SICAYA_REAL=thornmere (the README of the app, under Real mode).
//
//   npm run dev:real
//   npm run dev:real -- --port 8872     another port (8871 belongs to the real-mode tests)
//   SICAYA_MODEL_ENV_FILE=<file>        optional, see below: the model key for a run of your own agent
//
// Vite runs inside this process, not as a child, so ending this process ends the app.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

const args = process.argv.slice(2);
const i = args.indexOf('--port');
const given = i >= 0 ? args[i + 1] : args.find((a) => a.startsWith('--port='))?.slice('--port='.length);
const port = Number(given ?? 8870);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Give the port as a whole number, for example --port 8872.');
  process.exit(1);
}

// Optional: the model key for a run of your own agent, read from a file into this process only.
//   SICAYA_MODEL_ENV_FILE=<file>   a file of NAME=value lines; only KATONIC_API_KEY is taken, as MODEL_API_KEY.
// The address and the model name default to what the proof used. Names are printed, never a value.
const keyFile = process.env.SICAYA_MODEL_ENV_FILE?.trim();
if (keyFile) {
  const fs = await import('node:fs');
  let key = '';
  try {
    for (const line of fs.readFileSync(keyFile, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?KATONIC_API_KEY\s*=\s*(.*?)\s*$/.exec(line);
      if (m) key = m[1].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {
    console.error('The model key file could not be read. Check SICAYA_MODEL_ENV_FILE.');
    process.exit(1);
  }
  if (!key) {
    console.error('The model key file holds no KATONIC_API_KEY.');
    process.exit(1);
  }
  if (!process.env.MODEL_API_KEY?.trim()) process.env.MODEL_API_KEY = key;
  if (!process.env.MODEL_BASE_URL?.trim()) process.env.MODEL_BASE_URL = 'https://try.katonic.ai/public/v1';
  if (!process.env.MODEL_NAME?.trim()) process.env.MODEL_NAME = 'gpt-4o';
  console.log('Model settings are set: MODEL_BASE_URL, MODEL_NAME, MODEL_API_KEY.');
}

// Before Vite reads vite.config.ts: it takes the port and the reload switch from here.
Object.assign(process.env, {
  PORT: String(port),
  SICAYA_PORT: String(port),
  SICAYA_REAL: 'thornmere',
  SICAYA_SERVER_RELOAD: '0',
});

const { createServer } = await import('vite');
const server = await createServer({ server: { port, strictPort: true } });
await server.listen();
server.printUrls();
// Loading the switch here prints its refusal at the start, before the first request. The app uses the same module.
const { MODE } = await server.ssrLoadModule('/server/real/mode.ts');
if (MODE.ids.length > 0) console.log(`Real mode is on for ${MODE.ids.join(', ')}.`);
