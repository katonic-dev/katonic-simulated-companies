// Builder B2: helpers of the proof and compare tests (e2e/runs-proof.spec.ts, e2e/runs-compare.spec.ts,
// e2e/runs-journey.spec.ts): the visible strings of a page in order, and a pixel comparison of the page with the
// plain copy of its screen at 1440 px, in bands of rows.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, Page } from '@playwright/test';

export const shotsDir = path.join(process.cwd(), 'test-results', process.env.E2E_PORT ?? '8861', 'runs-b2-shots');

export function specOf(name: string) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design', 'spec', `${name}.json`), 'utf8'));
}

/** The visible text of the page, one string per text node, in order. */
export async function visibleTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walk.nextNode())) {
      const el = n.parentElement!;
      const t = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!t || el.closest('.sr') || el.closest('caption') || el.closest('.account')) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      out.push(t);
    }
    return out;
  });
}

/** The spec strings that are not found in order in the page's strings (a string may span neighbouring nodes). */
export function missingInOrder(spec: string[], texts: string[]) {
  const joined = texts.join('\u0001');
  let at = 0;
  const missing: string[] = [];
  for (const s of spec) {
    const re = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\u0001]+'));
    const m = re.exec(joined.slice(at));
    if (!m) missing.push(s);
    else at += m.index + m[0].length;
  }
  return missing;
}

/** Full-page screenshot of the plain copy of a screen at 1440 px. */
export async function plainShot(browser: Browser, screen: string): Promise<Buffer> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(pathToFileURL(path.resolve('design/plain', `${screen}.html`)).href);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  const buf = await p.screenshot({ fullPage: true });
  await ctx.close();
  return buf;
}

export interface Band {
  from: number;
  to: number;
  pixels: number;
}

/**
 * Compares two PNGs pixel by pixel in the browser (a canvas; no server) and returns the bands of rows that
 * differ, the heights, and writes <name>-app.png, <name>-plain.png and <name>-diff.png (differences in red).
 * `shift`: from row `split` of the plain copy on, compare with the app's row + shift (a part above that is
 * taller in the app by a rule of the README, e.g. the quote panel of screens 4 and 5: 16px 18px, not 14px 16px),
 * in columns left of `shiftX` only (the main column; the side column is not moved).
 */
export async function diffShots(page: Page, name: string, app: Buffer, plain: Buffer, opts: { split?: number; shift?: number; shiftX?: number } = {}) {
  fs.mkdirSync(shotsDir, { recursive: true });
  fs.writeFileSync(path.join(shotsDir, `${name}-app.png`), app);
  fs.writeFileSync(path.join(shotsDir, `${name}-plain.png`), plain);
  const res = await page.evaluate(
    async ([a, b, split, shift, shiftX]) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((ok) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.src = `data:image/png;base64,${src}`;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const px = (img: HTMLImageElement) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d')!;
        x.fillStyle = '#ffffff';
        x.fillRect(0, 0, w, h);
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const da = px(ia);
      const db = px(ib);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ox = out.getContext('2d')!;
      ox.drawImage(ia, 0, 0);
      ox.fillStyle = 'rgba(255,255,255,0.7)';
      ox.fillRect(0, 0, w, h);
      const od = ox.getImageData(0, 0, w, h);
      const rows: number[] = new Array(h).fill(0);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const ya = y >= split && x < shiftX ? y + shift : y;
          if (ya >= h) continue;
          const i = (ya * w + x) * 4;
          const j = (y * w + x) * 4;
          if (Math.abs(da[i] - db[j]) + Math.abs(da[i + 1] - db[j + 1]) + Math.abs(da[i + 2] - db[j + 2]) > 24) {
            rows[y]++;
            od.data[i] = 255;
            od.data[i + 1] = 0;
            od.data[i + 2] = 0;
            od.data[i + 3] = 255;
          }
        }
      }
      ox.putImageData(od, 0, 0);
      const bands: { from: number; to: number; pixels: number }[] = [];
      for (let y = 0; y < h; y++) {
        if (!rows[y]) continue;
        const last = bands[bands.length - 1];
        if (last && y - last.to <= 4) {
          last.to = y;
          last.pixels += rows[y];
        } else bands.push({ from: y, to: y, pixels: rows[y] });
      }
      return { bands, heights: [ia.height, ib.height], diff: out.toDataURL('image/png').slice(22) };
    },
    [app.toString('base64'), plain.toString('base64'), opts.split ?? 1e9, opts.shift ?? 0, opts.shiftX ?? 1e9] as const,
  );
  fs.writeFileSync(path.join(shotsDir, `${name}-diff.png`), Buffer.from(res.diff, 'base64'));
  const bands = res.bands as Band[];
  /** Differing pixels in rows from y0 to y1 (plain copy rows). */
  const pixelsIn = (y0: number, y1: number) => bands.filter((b) => b.to >= y0 && b.from < y1).reduce((n, b) => n + b.pixels, 0);
  return { bands, heights: res.heights as number[], pixelsIn };
}
