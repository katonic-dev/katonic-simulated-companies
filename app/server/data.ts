import fs from 'node:fs';
import path from 'node:path';

/** The folder of seed data. Override with SICAYA_DATA_DIR. */
export const dataDir = path.resolve(process.env.SICAYA_DATA_DIR ?? path.join(process.cwd(), 'server', 'data'));

/** Read a JSON seed file, path relative to server/data. Returns a fresh copy on every call. */
export function readSeed<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(dataDir, rel), 'utf8')) as T;
}

/** Read a JSON seed file if it exists, else undefined. */
export function readSeedIfExists<T>(rel: string): T | undefined {
  const file = path.join(dataDir, rel);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as T) : undefined;
}

/** Every *.json file of a folder under server/data, keyed by file name without .json, sorted by name. */
export function readSeedFolder<T>(relDir: string): Record<string, T> {
  const dir = path.join(dataDir, relDir);
  const out: Record<string, T> = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    out[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as T;
  }
  return out;
}
