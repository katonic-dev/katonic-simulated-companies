// Builder A2: compares test-results/a2-<port>/plain-<Screen>.png with app-<Screen>.png pixel by pixel (in Edge, on a
// canvas; no server) and prints the bands of rows that differ, then writes diff-<Screen>.png (differences in red).
//   node tools/a2-diff.ts [Screen ...]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const screens = process.argv.slice(2).length ? process.argv.slice(2) : ['Connect', 'ConnectNamed', 'Cases', 'LookInside'];
const dir = path.resolve('test-results', `a2-${process.env.E2E_PORT ?? '8863'}`);
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
for (const s of screens) {
  const a = fs.readFileSync(path.join(dir, `plain-${s}.png`)).toString('base64');
  const b = fs.readFileSync(path.join(dir, `app-${s}.png`)).toString('base64');
  const res = await page.evaluate(
    async ([a, b]) => {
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
        x.fillStyle = '#ff00ff';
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
      const rows: number[] = [];
      let total = 0;
      for (let y = 0; y < h; y++) {
        let n = 0;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
          if (d > 60) {
            n++;
            od.data[i] = 255;
            od.data[i + 1] = 0;
            od.data[i + 2] = 0;
            od.data[i + 3] = 255;
          }
        }
        rows.push(n);
        total += n;
      }
      ox.putImageData(od, 0, 0);
      const bands: string[] = [];
      let start = -1;
      for (let y = 0; y <= h; y++) {
        const on = y < h && rows[y] > 0;
        if (on && start < 0) start = y;
        if (!on && start >= 0) {
          bands.push(`${start}-${y - 1}`);
          start = -1;
        }
      }
      return { size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`, total, bands, png: out.toDataURL('image/png').split(',')[1] };
    },
    [a, b] as const,
  );
  fs.writeFileSync(path.join(dir, `diff-${s}.png`), Buffer.from(res.png, 'base64'));
  console.log(`${s}: ${res.size}, ${res.total} pixels differ; rows ${res.bands.slice(0, 40).join(' ')}${res.bands.length > 40 ? ' ...' : ''}`);
}
await browser.close();
