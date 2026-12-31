// Parts of area "named" (Companies, a company of your own, Named systems). Owned by builder C1.
import { Fragment, type ReactNode } from 'react';
import { Chip } from '../ui';
import type { NamedSystemsCell, Product } from '../../../shared/types';

/** "a, b, c and d" with each item as given (mono spans for system names). */
export function joinAnd(items: ReactNode[]): ReactNode {
  return items.map((it, i) => (
    <Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? ' and ' : ', ')}
      {it}
    </Fragment>
  ));
}

/** A system name in Space Mono 13 px. */
export function SystemName({ children }: { children: ReactNode }) {
  return <span className="mono">{children}</span>;
}

/**
 * The Named systems cell of screen 15: one line per cell, "<systems> as <products joined with or>", a comma
 * after every line but the last. The line with the chosen product comes first (screen 15: support as Zendesk first).
 */
export function NamedSystemsLines({ cells, names, chosen }: { cells: NamedSystemsCell[]; names: Map<string, string>; chosen?: string }) {
  const ordered = chosen ? [...cells.filter((c) => c.products.includes(chosen)), ...cells.filter((c) => !c.products.includes(chosen))] : cells;
  return (
    <div className="named-lines">
      {ordered.map((c, i) => (
        <span key={i}>
          {joinAnd(c.systems.map((s) => <SystemName key={s}>{s}</SystemName>))} as {c.products.map((p) => names.get(p) ?? p).join(' or ')}
          {i < ordered.length - 1 ? ',' : ''}
        </span>
      ))}
    </div>
  );
}

/** The status chip of a product (screen 16). */
export function ProductStatusChip({ product }: { product: Pick<Product, 'status' | 'statusLabel'> }) {
  const kind = product.status === 'fits' ? 'fits' : product.status === 'more-data' ? 'needs-data' : 'grey';
  return <Chip kind={kind}>{product.statusLabel}</Chip>;
}

/** "1 product", "8 products". */
export const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** One line of the side panel of screen 12 and similar lists: mono label, then the value (500). */
export function SideItem({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <li className="named-side-item">
      <span className="pair-label">{label}</span>
      <span className="named-side-value">{children}</span>
    </li>
  );
}
