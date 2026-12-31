// The verdict panel: the navy panel that leads a proof (screens 4 and 5) and a finished run (screen 10).
// The verdict is the largest thing on the page, with the actions beside the heading. Under it, on a proof, a map
// of the company runs the full width of the panel, with the path the case took through it. Styles:
// src/styles/look.css, classes .vp-*.
// CasePath draws the map from proof.path (server/runs/views.ts pathOf): every system of the company as a plate
// with its name, a gold line from the agent through the door to each system the case called, and a dotted red line
// to a system where a call was expected and the record does not hold it. Each call is a mark on its system's plate:
// a dot for a read, a diamond for a call that drafts or changes, a red ring for a call that never came. The list
// under the map says the same in words, so the drawing itself is hidden from screen readers.
import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { ProofPath, ProofPathStop, RunFact } from '../../../shared/types';
import { Facts, H1, PageLabel } from '../ui';

/**
 * The panel. `children` go under the h1 (the verdict row), `actions` beside the heading, `picture` under them all.
 * The order in the page stays label, heading, verdict, actions, picture, run details: the same order a reader of
 * the plain screens meets them in.
 */
export function VerdictPanel({
  label,
  title,
  children,
  actions,
  picture,
  facts,
  run = false,
}: {
  label?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  picture?: ReactNode;
  facts: RunFact[];
  /** The panel of a run: its heading is set smaller, as the count of passed cases under it is the verdict. */
  run?: boolean;
}) {
  // A long heading (a case with no drawn title shows what it checks) is set smaller, so the verdict stays the largest.
  const length = typeof title === 'string' ? title.length : 0;
  return (
    <section className={run ? 'vp vp-of-run' : 'vp'} data-heading={length > 90 ? 'longest' : length > 48 ? 'long' : undefined}>
      <div className="vp-main">
        {label && <PageLabel>{label}</PageLabel>}
        <H1>{title}</H1>
        {children}
      </div>
      {actions && <div className="vp-actions">{actions}</div>}
      {picture && <div className="vp-picture">{picture}</div>}
      <Facts
        label="Run details"
        items={facts.map((f) => ({ label: f.label, value: f.mono ? <span className="runs-mono-value">{f.value}</span> : f.value, kind: 'text' }))}
      />
    </section>
  );
}

/* ---------- The map of a case's path ---------- */

/** A line runs this far off the middle of its channel: a call that was made on one side, a missing call on the other. */
const LANE = 3;
/** Under this width the map is a small picture with no words in it: the list under it names the systems. */
const SMALL = 480;

type Point = [number, number];

/** A line through the points with rounded corners. */
function roundedLine(points: Point[], radius = 8): string {
  const pts = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const before = Math.hypot(x - px, y - py);
    const after = Math.hypot(nx - x, ny - y);
    const r = Math.min(radius, before / 2, after / 2);
    const ax = x - ((x - px) / before) * r;
    const ay = y - ((y - py) / before) * r;
    const bx = x + ((nx - x) / after) * r;
    const by = y + ((ny - y) / after) * r;
    d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return `${d} L${lx} ${ly}`;
}

/** The mark of the agent: a four-pointed star, r from its middle to a point. */
const star = (x: number, y: number, r: number) => {
  const k = r * 0.16;
  return `M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`;
};

/** An operation's name, free to break after an underscore where the list is narrow. */
const breakable = (name: string) => name.split('_').flatMap((part, i, all) => (i < all.length - 1 ? [`${part}_`, <wbr key={i} />] : [part]));

/** A call that only reads is drawn as a dot; one that drafts or changes, as a diamond. */
const reads = (effect: string) => effect === 'Read';

/** About how wide a name is in the face of the plates, in em: narrow letters, wide letters, capitals, the rest. */
const emOf = (name: string) =>
  [...name].reduce((sum, ch) => sum + ('ijl'.includes(ch) ? 0.25 : 'frt'.includes(ch) ? 0.36 : 'mw'.includes(ch) ? 0.84 : ch !== ch.toLowerCase() ? 0.68 : 0.57), 0);

interface MapLayout {
  /** Plates that carry the system's name; false where the systems are small squares. */
  named: boolean;
  /** The words of the map are drawn: the company's name, the door's, the agent's. */
  worded: boolean;
  /** The side of the agent's square. */
  agent: number;
  /** Where the company's frame starts: left of it the agent, the line and the name of the door; above it, its name. */
  frameX: number;
  frameY: number;
  /** Room inside the frame, left of and above the systems, for the lines to run in. */
  channel: number;
  edge: number;
  cols: number;
  w: number;
  h: number;
  gapX: number;
  gapY: number;
  /** The size of the names in the plates. */
  size: number;
}

/**
 * How the systems are laid out in the width there is. The map is drawn at its true size, never scaled: as many
 * plates to a row as fit at a width a name can be read in, in rows of even length. Up to 30 systems are plates that
 * carry their name; a larger company, and any company on a phone, is drawn as small plates with no names, and the
 * list under the map names the ones the case reached.
 */
function layoutOf(n: number, longest: number, avail: number): MapLayout {
  const even = (room: number, least: number, gap: number, most = n) => {
    const fit = Math.max(1, Math.min(most, n, Math.floor((room + gap) / (least + gap))));
    return Math.ceil(n / Math.ceil(n / fit));
  };
  if (avail < SMALL) {
    const base = { named: false, worded: false, agent: 34, frameX: 54, frameY: 1, channel: 18, edge: 10, gapX: 6, gapY: 10, size: 0 };
    const room = avail - base.frameX - base.channel - base.edge - 1;
    if (n > 30) {
      const cols = even(room, 14, base.gapX);
      const w = Math.max(8, Math.min(20, Math.floor((room - (cols - 1) * base.gapX) / cols)));
      return { ...base, cols, w, h: w };
    }
    const cols = even(room, 26, base.gapX, 6);
    return { ...base, cols, w: Math.max(12, Math.min(48, Math.floor((room - (cols - 1) * base.gapX) / cols))), h: 22 };
  }
  const base = { worded: true, agent: 48, frameX: 136, frameY: 24, channel: 26, edge: 14 };
  const room = avail - base.frameX - base.channel - base.edge - 1;
  const gapX = 10;
  const cols = even(room, avail < 720 ? 76 : 88, gapX);
  const w = Math.min(128, Math.floor((room - (cols - 1) * gapX) / cols));
  const size = Math.min(12, Math.floor(((w - 12) / Math.max(longest, 1)) * 2) / 2);
  if (n <= 30 && size >= 9.5) return { ...base, named: true, cols, w, h: 40, gapX, gapY: 14, size };
  return { ...base, named: false, cols: even(room, 28, 8), w: 28, h: 28, gapX: 8, gapY: 12, size: 0 };
}

/** The width of the box, read before the first paint and again whenever it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(Math.floor(el.clientWidth));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

export function CasePath({ path }: { path: ProofPath }) {
  const [box, avail] = useWidth();
  const n = path.systems.length;
  const lay = layoutOf(n, Math.max(0, ...path.systems.map((s) => emOf(s.id))), avail || 1056);
  const { named, worded, agent, frameX, frameY, channel, edge, cols, w, h, gapX, gapY, size } = lay;
  const rows = Math.ceil(n / cols);
  const gx = frameX + channel;
  const gy = frameY + channel;
  const frameW = channel + cols * w + (cols - 1) * gapX + edge;
  const frameH = channel + rows * h + (rows - 1) * gapY + edge;
  const cy = frameY + frameH / 2;
  // The company's name above its frame, cut where the map ends (7.6 a letter).
  const most = Math.max(8, Math.floor(((avail || 1056) - frameX - 8) / 7.6));
  const name = path.company.length > most ? `${path.company.slice(0, most - 1).trimEnd()}…` : path.company;
  const width = Math.max(frameX + frameW + 1, worded ? frameX + 4 + Math.ceil(name.length * 7.6) : 0);
  const height = Math.max(frameY + frameH + 1, cy + agent / 2 + (worded ? 22 : 1));
  const trunk = frameX + channel / 2;
  const at = (i: number) => {
    const row = Math.floor(i / cols);
    return { x: gx + (i % cols) * (w + gapX), y: gy + row * (h + gapY), row };
  };
  const rx = named ? 9 : Math.min(6, w / 3);

  // A stop is numbered only when there is more than one and the plates are large enough to hold a number: the
  // number ties a plate to its line in the list.
  const numbered = path.stops.length > 1 && named;

  const indexOf = (id: string) => path.systems.findIndex((x) => x.id === id);

  /**
   * The marks on a system's plate, along its top edge in the order of the list: one for each call, then a ring for
   * each call that was expected and not found. They close up where there are many.
   */
  const marksOf = (stop: ProofPathStop) => {
    const p = at(indexOf(stop.system));
    const count = stop.calls.length + stop.missing.length;
    const step = Math.min(worded ? 13 : 9, (w - 12) / Math.max(1, count - 1));
    const r = Math.max(2, Math.min(worded ? 4.5 : 3.5, step / 2 - 0.5));
    const x0 = p.x + w / 2 - ((count - 1) * step) / 2;
    const middle = (from: number, n: number) => x0 + (from + (n - 1) / 2) * step;
    return {
      p,
      r,
      calls: stop.calls.map((c, i) => ({ x: x0 + i * step, read: reads(c.effect) })),
      missing: stop.missing.map((_, i) => x0 + (stop.calls.length + i) * step),
      callsAt: middle(0, stop.calls.length),
      missingAt: middle(stop.calls.length, stop.missing.length),
    };
  };

  /**
   * The line to a system: out of the agent, through the door, up or down the trunk, along the channel above the
   * system's row and down to its marks. A made call keeps to one side of each channel and a missing call to the
   * other, so that the two never cross where a system has both.
   */
  const lineTo = (p: { y: number; row: number }, end: number, missing: boolean) => {
    const off = missing ? -LANE : LANE;
    const lane = (p.row === 0 ? frameY + channel / 2 : p.y - gapY / 2) + off;
    const y0 = cy + off;
    const x1 = trunk + (lane > y0 ? -off : off);
    return roundedLine([
      [agent, y0],
      [x1, y0],
      [x1, lane],
      [end, lane],
      [end, p.y],
    ]);
  };
  const placed = path.stops.filter((s) => indexOf(s.system) >= 0).map(marksOf);
  const made = placed.filter((m) => m.calls.length > 0).map((m) => lineTo(m.p, m.callsAt, false));
  const missed = placed.filter((m) => m.missing.length > 0).map((m) => lineTo(m.p, m.missingAt, true));
  const reached = made.length + missed.length > 0;

  return (
    <div className="vp-path" ref={box} style={{ '--vp-inset': `${worded ? frameX : 0}px` } as CSSProperties}>
      {avail > 0 && (
        <svg className={named ? 'vp-map' : 'vp-map vp-map-dense'} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" focusable="false">
          {worded && (
            <text className="vp-frame-name" x={frameX + 2} y={frameY - 10}>
              {name}
            </text>
          )}
          <rect className="vp-frame" x={frameX} y={frameY} width={frameW} height={frameH} rx={worded ? 16 : 12} />
          {path.systems.map((s, i) => {
            const p = at(i);
            return (
              <g key={s.id}>
                <rect className="vp-tile" x={p.x} y={p.y} width={w} height={h} rx={rx}>
                  {!named && <title>{s.id}</title>}
                </rect>
                {named && (
                  <text className="vp-tile-name" x={p.x + w / 2} y={p.y + h / 2} dy="0.36em" textAnchor="middle" fontSize={size}>
                    {s.id}
                  </text>
                )}
              </g>
            );
          })}
          {!reached && <path className="vp-route vp-route-none" d={`M${agent} ${cy} L${frameX - 8} ${cy}`} />}
          {missed.map((d, i) => (
            <path key={i} className="vp-route vp-route-missing" d={d} />
          ))}
          {made.map((d, i) => (
            <path key={i} className="vp-route" d={d} pathLength={1} />
          ))}
          {path.systems.map((s, i) => {
            if (!s.called && !s.expected) return null;
            const p = at(i);
            const no = path.stops.findIndex((x) => x.system === s.id) + 1;
            return (
              <g key={s.id} className={s.called ? 'vp-stop-called' : 'vp-stop-expected'}>
                <rect className={s.called ? 'vp-tile-called' : 'vp-tile-expected'} x={p.x} y={p.y} width={w} height={h} rx={rx} />
                {named && (
                  <text className="vp-tile-name vp-tile-name-lit" x={p.x + w / 2} y={p.y + h / 2} dy="0.36em" textAnchor="middle" fontSize={size}>
                    {s.id}
                  </text>
                )}
                {numbered && no > 0 && (
                  <>
                    <circle className="vp-tile-badge" cx={p.x + 4} cy={p.y + h - 4} r="8.5" />
                    <text className="vp-tile-no" x={p.x + 4} y={p.y + h - 4} dy="0.36em" textAnchor="middle">
                      {no}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          {placed.map((m, i) => (
            <g key={i} className="vp-marks">
              {m.calls.map((c, k) =>
                c.read ? (
                  <circle key={k} className="vp-mark" cx={c.x} cy={m.p.y} r={m.r} />
                ) : (
                  <rect key={k} className="vp-mark vp-mark-write" x={c.x - m.r} y={m.p.y - m.r} width={m.r * 2} height={m.r * 2} rx="1" transform={`rotate(45 ${c.x} ${m.p.y})`} />
                ),
              )}
              {m.missing.map((x, k) => (
                <circle key={`m${k}`} className="vp-miss-ring" cx={x} cy={m.p.y} r={m.r} />
              ))}
            </g>
          ))}
          {made.map((d, i) => (
            <circle key={i} className="vp-call-dot" r={worded ? 4.5 : 3.5} style={{ offsetPath: `path('${d}')` }} />
          ))}
          {reached && <rect className={made.length ? 'vp-door' : 'vp-door vp-door-missing'} x={frameX - 3} y={cy - 11} width="6" height="22" rx="3" />}
          {worded && path.door && made.length > 0 && (
            <text className="vp-door-name" x={(agent + frameX) / 2} y={cy - LANE - 9} textAnchor="middle">
              {path.door}
            </text>
          )}
          <rect className="vp-agent" x="0" y={cy - agent / 2} width={agent} height={agent} rx={agent / 4} />
          <path className="vp-agent-mark" d={star(agent / 2, cy, agent / 4)} />
          {worded && (
            <text className="vp-agent-name" x={agent / 2} y={cy + agent / 2 + 16} textAnchor="middle">
              Agent
            </text>
          )}
        </svg>
      )}
      {(path.stops.length > 0 || path.unplaced.length > 0) && (
        <ol className="vp-stops">
          {path.stops.map((s, i) => (
            <li key={s.system} className="vp-stop">
              <span className="vp-stop-name">
                <span className={s.calls.length ? 'vp-key vp-key-called' : 'vp-key vp-key-expected'} aria-hidden="true">
                  {numbered ? i + 1 : ''}
                </span>
                {s.system}
              </span>
              <ul className="vp-calls">
                {s.calls.map((c, k) => (
                  <li key={k} className={reads(c.effect) ? 'vp-call' : 'vp-call vp-call-write'}>
                    <span className="vp-call-name">{breakable(c.operation)}</span>
                    <span className="vp-call-note">{c.note}</span>
                  </li>
                ))}
                {s.missing.map((operation) => (
                  <li key={operation} className="vp-call vp-call-missing">
                    <span className="vp-call-name">{breakable(operation)}</span>
                    <span className="vp-call-note">{path.missingLabel}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {path.unplaced.length > 0 && (
            <li className="vp-stop">
              <ul className="vp-calls">
                {path.unplaced.map((operation) => (
                  <li key={operation} className="vp-call vp-call-missing">
                    <span className="vp-call-name">{breakable(operation)}</span>
                    <span className="vp-call-note">{path.missingLabel}</span>
                  </li>
                ))}
              </ul>
            </li>
          )}
        </ol>
      )}
      <p className="vp-caption">{path.caption}</p>
    </div>
  );
}
