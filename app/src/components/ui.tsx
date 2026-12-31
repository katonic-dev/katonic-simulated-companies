// The shared parts every page is assembled from. Each matches the 16 screens and the rules in
// design/design-review.md, section 3. Prefer these to inline styles; pass className to add a class.

import { forwardRef, useEffect, useRef, useState, type ReactNode, type ComponentProps, type CSSProperties, type HTMLAttributes } from 'react';
import { Link, NavLink, useLocation, useParams, useResolvedPath, type To } from 'react-router-dom';

/* ---------- Page title ---------- */

export const APP_TITLE = 'Sicaya';

/**
 * Sets the browser tab title to "<title> · Sicaya" while the page is shown, and puts back the one before.
 * Every page calls it with its h1 text: usePageTitle('Templates'). Pages inside the company frame do not:
 * the frame sets "<tab> · <company> · Sicaya".
 */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = `${title} · ${APP_TITLE}`;
    return () => {
      document.title = before;
    };
  }, [title]);
}

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------- Page head ---------- */

/** The mono line above an h1, e.g. "Company · Insurance". */
export function PageLabel({ children }: { children: ReactNode }) {
  return <div className="page-label">{children}</div>;
}

export function H1({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h1 className="h1" id={id}>
      {children}
    </h1>
  );
}

/** The first paragraph under the h1. */
export function Intro({ children }: { children: ReactNode }) {
  return <p className="intro">{children}</p>;
}

/**
 * Page label, h1 and intro. With `actions` it becomes the split header of screens 1, 4, 5, 10
 * (the head on the left, the buttons on the right). `children` go under the intro (chips, verdict row).
 * `gap` is 12 px as on most screens; pass 10 for the head under the company tabs (screens 2, 3).
 */
export function PageHead({
  label,
  title,
  intro,
  actions,
  children,
  gap,
}: {
  label?: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  gap?: number;
}) {
  const head = (
    <>
      {label && <PageLabel>{label}</PageLabel>}
      <H1>{title}</H1>
      {intro && <Intro>{intro}</Intro>}
      {children}
    </>
  );
  if (!actions)
    return (
      <section className="page-head" style={gap ? { gap } : undefined}>
        {head}
      </section>
    );
  return (
    <section className="page-head-split">
      <div className="page-head-main">{head}</div>
      <div className="page-head-actions">{actions}</div>
    </section>
  );
}

/* ---------- Breadcrumb ---------- */

/** Breadcrumb: links for every item but the last. `[{label, to?}]`. */
export function Breadcrumb({ items }: { items: { label: ReactNode; to?: To }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="crumbs">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <span key={i} style={{ display: 'contents' }}>
            {it.to && !last ? <Link to={it.to}>{it.label}</Link> : <span>{it.label}</span>}
            {!last && <span aria-hidden="true">/</span>}
          </span>
        );
      })}
    </nav>
  );
}

/* ---------- Card ---------- */

/**
 * A card. `title` gives the h2: 19 px in the main column, 17 px with `side` (side or nav column).
 * `step` is the mono step label above the h2. `count` sits beside the h2 ("8 products").
 * `intro` is the card intro (14 px grey). `nav` gives the nav card (padding 20, gap 10).
 */
export function Card({
  title,
  step,
  count,
  intro,
  side,
  nav,
  as = 'section',
  className,
  children,
  ...rest
}: {
  title?: ReactNode;
  step?: ReactNode;
  count?: ReactNode;
  intro?: ReactNode;
  side?: boolean;
  nav?: boolean;
  as?: 'section' | 'div' | 'nav' | 'aside';
  className?: string;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, 'title'>) {
  const Tag = as;
  const hClass = side || nav ? 'h2-side' : 'h2';
  const heading =
    title &&
    (count !== undefined && count !== null && count !== false ? (
      <h2 className={cx(hClass, 'h2-count')}>
        <span>{title}</span>
        <span className="heading-count">{count}</span>
      </h2>
    ) : (
      <h2 className={hClass}>{title}</h2>
    ));
  return (
    <Tag className={cx('card', nav && 'card-nav', className)} {...rest}>
      {step && <div className="step-label">{step}</div>}
      {heading}
      {intro && <p className="card-intro card-intro-capped">{intro}</p>}
      {children}
    </Tag>
  );
}

type BoxProps = { className?: string; style?: CSSProperties; children?: ReactNode } & Omit<HTMLAttributes<HTMLElement>, 'className' | 'style' | 'children'>;

/**
 * A panel inside a card (grey ground, radius 6, no border).
 * - `text`: quotes, replies, notes; padding 16px 18px, a flex column with gap 10px (one <p> per paragraph).
 *   Quote panels follow this rule too, not the 14px 16px drawn on screens 4 and 5 (section 3 is the later rule).
 * - `pair`: a value pair (WAS/NOW, Run A/Run B, Key); padding 12px 16px, a flex column with gap 2px,
 *   `flex: 1 1 200px`; give its label first with <PairLabel>, then the value. Put pairs side by side in <PairRow>.
 * `gold` gives the pale gold ground of the NOW or changed side (its PairLabel turns gold too).
 * `className`, `style` (e.g. `{ flexBasis: 300 }`) and other attributes pass through.
 */
export function Panel({
  kind = 'text',
  gold,
  as = 'div',
  className,
  children,
  ...rest
}: { kind?: 'text' | 'pair'; gold?: boolean; as?: 'div' | 'blockquote' | 'section' | 'p' } & BoxProps) {
  const Tag = as;
  return (
    <Tag className={cx(kind === 'pair' ? 'panel-pair' : 'panel', gold && 'panel-gold', className)} {...rest}>
      {children}
    </Tag>
  );
}
/** The mono label of a value pair panel ("Was", "Now", "Run A"). */
export function PairLabel({ children }: { children: ReactNode }) {
  return <span className="pair-label">{children}</span>;
}
/** Value pair panels side by side: flex wrap, gap 12px. */
export function PairRow({ className, children, ...rest }: BoxProps) {
  return (
    <div className={cx('pair-row', className)} {...rest}>
      {children}
    </div>
  );
}

/**
 * Two columns: main plus a 360 px side column on the right, or a 280 px nav column on the left.
 * Each takes `className`, `style` and other attributes, e.g. <MainColumn style={{ flex: '999 1 640px' }}> (screens 8, 10).
 */
export function Columns({ className, children, ...rest }: BoxProps) {
  return (
    <div className={cx('cols', className)} {...rest}>
      {children}
    </div>
  );
}
export function MainColumn({ className, children, ...rest }: BoxProps) {
  return (
    <div className={cx('col-main', className)} {...rest}>
      {children}
    </div>
  );
}
export function SideColumn({ as = 'aside', className, children, ...rest }: { as?: 'aside' | 'div' } & BoxProps) {
  const Tag = as;
  return (
    <Tag className={cx('col-side', className)} {...rest}>
      {children}
    </Tag>
  );
}
export function NavColumn({ as = 'aside', className, children, ...rest }: { as?: 'aside' | 'div' } & BoxProps) {
  const Tag = as;
  return (
    <Tag className={cx('col-nav', className)} {...rest}>
      {children}
    </Tag>
  );
}

/* ---------- Nav list (nav cards of screens 8 and 11) ---------- */

/**
 * The list of a nav card. Items are links; the current one is pale gold, gold text, 700.
 *   <NavList label="Systems" mono>{systems.map(s => <NavItem key={s} to={...} current={s === sel}>{s}</NavItem>)}</NavList>
 * `mono`: Space Mono 13 px items, padding 6px 10px (screen 11). Items with `count` are the 40 px rows of
 * screen 8 (14 px, the count muted at the right). <NavGroupLabel> is the mono group line ("Industries").
 * With `label` the list is wrapped in <nav aria-label>.
 */
export function NavList({ label, mono, className, children }: { label?: string; mono?: boolean; className?: string; children: ReactNode }) {
  const list = <ul className={cx('nav-list', mono && 'nav-list-mono', className)}>{children}</ul>;
  return label ? (
    <nav aria-label={label} className="nav-list-wrap">
      {list}
    </nav>
  ) : (
    list
  );
}
/**
 * One item of a NavList. `current` marks it (aria-current). Without it, the item is current when the address
 * matches its exact path and, when `to` has a query (`/templates?pack=insurance`), that same query too.
 */
export function NavItem({ to, count, current, children }: { to: To; count?: ReactNode; current?: boolean; children: ReactNode }) {
  const location = useLocation();
  const target = useResolvedPath(to);
  if (current === undefined) {
    const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
    const sameQuery = !target.search || new URLSearchParams(target.search).toString() === new URLSearchParams(location.search).toString();
    current = norm(location.pathname) === norm(target.pathname) && sameQuery;
  }
  const withCount = count !== undefined && count !== null;
  const inner = withCount ? (
    <>
      <span>{children}</span>
      <span className="nav-item-count-n">{count}</span>
    </>
  ) : (
    children
  );
  const className = cx('nav-item', withCount && 'nav-item-count');
  return (
    <li>
      <Link to={to} className={className} aria-current={current ? 'page' : undefined}>
        {inner}
      </Link>
    </li>
  );
}
/** The mono group label inside a nav card ("Industries", "Departments"). */
export function NavGroupLabel({ children }: { children: ReactNode }) {
  return <div className="nav-group-label">{children}</div>;
}

/* ---------- Chips, tags, marks ---------- */

export type ChipKind = 'simulated' | 'running' | 'progress' | 'fits' | 'needs-data' | 'grey' | 'gold' | 'failed' | 'proposal';

/**
 * A chip is a state (pill). `large` beside an h1 or in a header status row, small otherwise.
 * kind="running" is the company Running chip with its dot. kind="progress" is a run in progress.
 */
export function Chip({ kind, large, children }: { kind: ChipKind; large?: boolean; children?: ReactNode }) {
  if (kind === 'running')
    return (
      <span className={cx('chip chip-dot chip-running', large && 'chip-lg')}>
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
          <circle cx="5" cy="5" r="4" fill="#2D6A4F" />
        </svg>
        {children ?? 'Running'}
      </span>
    );
  const text = children ?? (kind === 'simulated' ? 'Simulated' : kind === 'proposal' ? 'Proposal' : '');
  return <span className={cx('chip', `chip-${kind}`, large && 'chip-lg')}>{text}</span>;
}

/** The Proposal chip and its 14 px sentence, as on screens 13 to 16. */
export function ProposalLine({ children }: { children: ReactNode }) {
  return (
    <p className="proposal-line">
      <Chip kind="proposal" />
      <span>{children}</span>
    </p>
  );
}

/** A tag is an attribute (square). gold only for the Draft effect. */
export function Tag({ gold, children }: { gold?: boolean; children: ReactNode }) {
  return <span className={cx('tag', gold && 'tag-gold')}>{children}</span>;
}

/** The small Pass or Fail pill: table cells and check lists. */
export function Mark({ pass }: { pass: boolean }) {
  return <span className={cx('mark', !pass && 'mark-fail')}>{pass ? 'Pass' : 'Fail'}</span>;
}

/** The large Pass or Fail pill with its icon: the verdict of a page or a card. `label` overrides the word ("Connected"). */
export function Verdict({ pass, label }: { pass: boolean; label?: ReactNode }) {
  return (
    <span className={cx('verdict', !pass && 'verdict-fail')}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {pass ? <path d="M3.5 8.5l3 3 6-7" /> : <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />}
      </svg>
      {label ?? (pass ? 'Pass' : 'Fail')}
    </span>
  );
}

/** A counter (3 calls, 8 passed). kind: pass, gold (in progress or draft), grey (neutral), zero (a count of 0), plain (a total, navy on the ground: "3 calls"). */
export function Counter({ kind, children }: { kind: 'pass' | 'gold' | 'grey' | 'zero' | 'plain'; children: ReactNode }) {
  return <span className={cx('counter', `counter-${kind}`)}>{children}</span>;
}
export function Counters({ children }: { children: ReactNode }) {
  return <div className="counters">{children}</div>;
}

/* ---------- Buttons ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'small';
const btnClass = (v: ButtonVariant) => cx('btn', v === 'primary' && 'btn-primary', v === 'small' && 'btn-small');

/** A button. At most one primary per screen. small: in table rows and the company status row. */
export function Button({ variant = 'secondary', className, type = 'button', ...rest }: { variant?: ButtonVariant } & ComponentProps<'button'>) {
  return <button type={type} className={cx(btnClass(variant), className)} {...rest} />;
}

/** A link that looks like a button (same variants). */
export function ButtonLink({ variant = 'secondary', className, ...rest }: { variant?: ButtonVariant } & ComponentProps<typeof Link>) {
  return <Link className={cx(btnClass(variant), className)} {...rest} />;
}

/** An action link: 14 px/600, padding 12 px 0 ("Connect your agent" on the Overview cards). */
export function ActionLink({ className, style, ...rest }: ComponentProps<typeof Link>) {
  return <Link className={cx('action-link', className)} style={{ alignSelf: 'flex-start', ...style }} {...rest} />;
}

/* ---------- Fields ---------- */

/**
 * A labelled field. `filter` gives the mono uppercase label of filter bars; otherwise the 14 px/600 form label.
 * Pass the control as children with the same id as `htmlFor`.
 */
export function Field({
  label,
  htmlFor,
  filter,
  help,
  style,
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  filter?: boolean;
  help?: ReactNode;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className="field-group" style={style}>
      <label htmlFor={htmlFor} className={filter ? 'label-filter' : 'label-form'}>
        {label}
      </label>
      {children}
      {help && <p className="help">{help}</p>}
    </div>
  );
}

/** Text input. mono for addresses, keys, dates, codes; readOnly gets the grey ground. Takes a ref. */
export const Input = forwardRef<HTMLInputElement, { mono?: boolean } & ComponentProps<'input'>>(function Input({ mono, className, readOnly, ...rest }, ref) {
  return <input ref={ref} className={cx('input', mono && 'input-mono', readOnly && 'input-readonly', className)} readOnly={readOnly} {...rest} />;
});

/** Select. `active` marks a filter that is set (pale gold, navy edge). Takes a ref. */
export const Select = forwardRef<HTMLSelectElement, { mono?: boolean; active?: boolean } & ComponentProps<'select'>>(function Select({ mono, active, className, ...rest }, ref) {
  return <select ref={ref} className={cx('input', mono && 'input-mono', active && 'input-active', className)} {...rest} />;
});

/** A bare checkbox, 18 px, navy. */
export function Checkbox({ className, ...rest }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input type="checkbox" className={cx('check', className)} {...rest} />;
}

/** A checkbox tile (mono 13 px): systems to choose. */
export function CheckTile({ label, checked, onChange, name, value }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; name?: string; value?: string }) {
  return (
    <label className={cx('tile', checked && 'selected')}>
      <Checkbox name={name} value={value} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** An option card: a radio with text. */
export function OptionCard({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className={cx('option', checked && 'selected')}>
      <input type="radio" className="check" name={name} value={value} checked={checked} onChange={() => onChange(value)} />
      <span>{children}</span>
    </label>
  );
}

/** A checkbox inside a table cell, 44 px target, with a hidden label ("Choose case BQ-7601"). */
export function CellCheckbox({ label, ...rest }: { label: string } & Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className="cell-check">
      <Checkbox {...rest} />
      <span className="sr">{label}</span>
    </label>
  );
}

/* ---------- Table ---------- */

/**
 * The table: <Table minWidth={980} head={[{label:'Company', width:'24%'}, {label:'Systems', n:true}]}>rows</Table>.
 * Put `className="n"` on numeric <td>s, `className="changed"` on a changed <tr>.
 * For a mono row header use <th scope="row" className="row-mono">.
 */
export function Table({
  head,
  minWidth,
  children,
  caption,
  stacks,
}: {
  head: { label: ReactNode; width?: string; n?: boolean; key?: string }[];
  minWidth?: number;
  children: ReactNode;
  caption?: string;
  /** The rows become blocks on a phone, so the roles are written out: a changed display can drop them.
   *  The caller then puts role="row" on its <tr>s and role="cell" on its <td>s. */
  stacks?: boolean;
}) {
  return (
    <div className="table-wrap">
      <table className="t" role={stacks ? 'table' : undefined} style={minWidth ? { minWidth } : undefined}>
        {caption && <caption className="sr">{caption}</caption>}
        <thead role={stacks ? 'rowgroup' : undefined}>
          <tr role={stacks ? 'row' : undefined}>
            {head.map((h, i) => (
              <th key={h.key ?? i} scope="col" role={stacks ? 'columnheader' : undefined} className={h.n ? 'n' : undefined} style={h.width ? { width: h.width } : undefined}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role={stacks ? 'rowgroup' : undefined}>{children}</tbody>
      </table>
    </div>
  );
}

/* ---------- Tabs ---------- */

/** Tabs that are links. `end` makes a tab current only on its exact path (e.g. Overview). */
export function Tabs({ label, items }: { label: string; items: { label: ReactNode; to: To; end?: boolean }[] }) {
  return (
    <nav aria-label={label} className="tabs">
      {items.map((it, i) => (
        <NavLink key={i} to={it.to} end={it.end}>
          {it.label}
        </NavLink>
      ))}
    </nav>
  );
}

/* ---------- Facts strip ---------- */

/**
 * The facts strip. Each fact: number (Baskerville 24), text (15/500), or lead (18/600, a single text in a strip of numbers).
 * basis: '150px' / '200px' for strips of numbers; default 'auto' for strips of text.
 */
export function Facts({ label = 'Facts', items }: { label?: string; items: { label: ReactNode; value: ReactNode; kind?: 'number' | 'text' | 'lead'; basis?: string; note?: ReactNode }[] }) {
  // A strip that holds numbers is the navy band of the page (look.css, .facts-hero); a strip of text stays plain.
  const hero = items.some((f) => f.kind === 'number');
  return (
    <section aria-label={label} className={cx('facts', hero && 'facts-hero')}>
      {items.map((f, i) => (
        <div key={i} className="fact" style={{ flex: `1 1 ${f.basis ?? 'auto'}` }}>
          <span className="fact-label">{f.label}</span>
          <span className={f.kind === 'number' ? 'fact-number' : f.kind === 'lead' ? 'fact-lead' : 'fact-text'}>
            {f.kind === 'number' && typeof f.value === 'string' ? <CountUp value={f.value} /> : f.value}
          </span>
          {f.note && <span className="fact-note">{f.note}</span>}
        </div>
      ))}
    </section>
  );
}

const lessMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A whole number ("18", "4,085") that counts up to its value once, when it is first shown. A reader who asks
 * for less motion, a value that is not a whole number, and every later change of the value show at once.
 */
export function CountUp({ value }: { value: string }) {
  const whole = /^\d{1,3}(,\d{3})+$|^\d+$/.test(value);
  const target = Number(value.replace(/,/g, ''));
  const animate = useRef(whole && target > 1 && !lessMotion());
  const [shown, setShown] = useState(animate.current ? '0' : value);
  useEffect(() => {
    if (!animate.current) {
      setShown(value);
      return;
    }
    animate.current = false;
    const commas = value.includes(',');
    const t0 = performance.now();
    let frame = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 900);
      const n = Math.round(target * (1 - Math.pow(1 - p, 4)));
      setShown(p === 1 ? value : commas ? n.toLocaleString('en-GB') : String(n));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setShown(value);
    };
  }, [value]);
  return <>{shown}</>;
}

/* ---------- Monogram ---------- */

const SMALL_WORDS = new Set(['of', 'the', 'and', 'for', 'a', 'an']);
/** The initials of a name: the first letters of its first two main words ("Thornmere Mutual Insurance" gives "TM"). */
export function initialsOf(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const main = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  const pick = (main.length ? main : words).slice(0, 2);
  const letters = pick.length === 1 ? [...pick[0]].slice(0, 2) : pick.map((w) => [...w][0]);
  return letters.join('').toUpperCase();
}

/**
 * The seal of a company: its initials on a navy tile (a company of your own: on pale gold). Decoration only:
 * the initials are drawn by the style sheet, so the tile adds no text to the page.
 */
export function Monogram({ name, own, large }: { name: string; own?: boolean; large?: boolean }) {
  return <span className={cx('mono-tile', own && 'mono-tile-own', large && 'mono-tile-lg')} aria-hidden="true" data-initials={initialsOf(name)} />;
}

/* ---------- Empty, note, loading, error ---------- */

/** A plain empty state: "This demo build holds no data for it yet." by default. */
export function EmptyState({ title, children, action }: { title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {title && <h2 className="h2-side">{title}</h2>}
      <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>{children ?? 'This demo build holds no data for it yet.'}</p>
      {action}
    </div>
  );
}

export const NOT_IN_DEMO = 'Not part of this demo build.';

/** The shared small note for a control that means nothing in a demo. */
export function NotInDemoNote() {
  return (
    <p className="note" role="status">
      {NOT_IN_DEMO}
    </p>
  );
}

/**
 * For a control that can mean nothing in a demo: const [note, show] = useNotInDemo();
 * <Button onClick={show}>Download</Button>{note}
 */
export function useNotInDemo(): [ReactNode, () => void] {
  const [on, setOn] = useState(false);
  return [on ? <NotInDemoNote /> : null, () => setOn(true)];
}

/** A Copy button that copies `text` and answers "Copied" for two seconds. Secondary by default. */
export function CopyButton({ text, variant = 'secondary', label = 'Copy' }: { text: string; variant?: ButtonVariant; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Button variant={variant} onClick={copy} aria-live="polite">
      {copied ? 'Copied' : label}
    </Button>
  );
}

/** A read-only field with its Copy button (MCP address, key). */
export function CopyField({ id, label, value }: { id: string; label: ReactNode; value: string }) {
  return (
    <Field label={label} htmlFor={id}>
      <div className="copy-row">
        <Input id={id} type="text" mono readOnly value={value} />
        <CopyButton text={value} />
      </div>
    </Field>
  );
}

export function Loading({ children = 'Loading' }: { children?: ReactNode }) {
  return (
    <p className="loading" role="status">
      {children}
    </p>
  );
}

/** An error in place of a page part, with "Try again" when `onRetry` is given. `inline` is the small line above data. */
export function ErrorNote({ error, onRetry, inline }: { error: { message: string; status?: number }; onRetry?: () => void; inline?: boolean }) {
  // A running company that gave no answer (server/real): its first sentence is the heading of the card, the rest says what to do.
  const lead = 'The company did not answer.';
  const split = !inline && error.message.startsWith(`${lead} `);
  const { id: companyId } = useParams();
  // The id of the address is a company's only under /companies/ (under /runs/ it is a run's).
  const onCompany = useLocation().pathname.startsWith('/companies/');
  return (
    <div className={inline ? 'error-inline' : 'empty'} role="alert">
      {split ? (
        <>
          <p className="error-title">{lead}</p>
          <p className="error-text">{error.message.slice(lead.length + 1)}</p>
        </>
      ) : (
        <p className="error-text">{error.message}</p>
      )}
      {split && companyId && onCompany ? (
        <div className="error-ways">
          {onRetry && (
            <Button variant="small" onClick={onRetry}>
              Try again
            </Button>
          )}
          <Link to={`/companies/${encodeURIComponent(companyId)}`}>Go to the company page</Link>
        </div>
      ) : (
        onRetry && (
          <Button variant="small" onClick={onRetry}>
            Try again
          </Button>
        )
      )}
    </div>
  );
}

/**
 * The failure of a change made with useAction: <ActionError error={action.error} />. Nothing when there is none.
 * Put it right under the button that made the change.
 */
export function ActionError({ error, id }: { error: { message: string } | undefined; id?: string }) {
  if (!error) return null;
  return (
    <p className="error-text" role="alert" id={id}>
      {error.message}
    </p>
  );
}

/**
 * Shows loading, then the error, then the data:
 *   <Loaded state={load}>{(data) => <Page data={data} />}</Loaded>
 * A 404 shows `notFound` when given. When a later load fails, the error shows in a small line above the data.
 */
export function Loaded<T>({ state, children, notFound }: { state: { data: T | undefined; error?: { message: string; status: number }; loading: boolean; reload: () => void }; children: (data: T) => ReactNode; notFound?: ReactNode }) {
  if (state.data !== undefined) {
    // A reload or a poll failed: the last good data stays, with the error above it.
    return (
      <>
        {state.error && <ErrorNote error={state.error} onRetry={state.reload} inline />}
        {children(state.data)}
      </>
    );
  }
  if (state.error) {
    if (state.error.status === 404 && notFound) return <>{notFound}</>;
    return <ErrorNote error={state.error} onRetry={state.reload} />;
  }
  return <Loading />;
}
