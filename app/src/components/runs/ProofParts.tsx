// Parts of the proof and compare pages (screens 4, 5, 6). Builder B2.
import type { ReactNode } from 'react';
import type { Proof, ProofCall, ProofCheck } from '../../../shared/types';
import { Counter, Counters, Mark, Table, Tag } from '../ui';

const TICK = <path d="M3.5 8.5l3 3 6-7" />;
const CROSS = <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />;

/** The tick or cross at the start of a check row, and of the "Expected and not found" line. */
export function CheckIcon({ pass, size = 18, color, style }: { pass: boolean; size?: number; color?: string; style?: React.CSSProperties }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke={color ?? (pass ? '#2D6A4F' : '#C41E3A')}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flex: 'none', ...style }}
    >
      {pass ? TICK : CROSS}
    </svg>
  );
}

/** "3 calls", "2 reads", "1 draft", "0 changes": coloured by role (a count of 0 is the zero counter). */
export function CallCounts({ did }: { did: NonNullable<Proof['did']> }) {
  const { counts, chips } = did;
  const kinds = [
    'plain',
    counts.reads ? 'grey' : 'zero',
    counts.drafts ? 'gold' : 'zero',
    counts.changes ? 'gold' : 'zero',
  ] as const;
  return (
    <Counters>
      {chips.map((c, i) => (
        <Counter key={c} kind={kinds[i] ?? 'plain'}>
          {c}
        </Counter>
      ))}
    </Counters>
  );
}

/** The calls table of "What the agent did". */
export function CallsTable({ calls }: { calls: ProofCall[] }) {
  return (
    <Table
      minWidth={620}
      head={[
        { label: 'No.', width: '7%' },
        { label: 'System', width: '15%' },
        { label: 'Operation', width: '40%' },
        { label: 'Effect', width: '12%' },
        { label: 'Door', width: '13%' },
        { label: 'Outcome', width: '13%' },
      ]}
    >
      {calls.map((c) => (
        <tr key={c.no}>
          <td>{c.no}</td>
          <td>{c.system}</td>
          <td>
            <span className="mono">{c.operation}</span>
          </td>
          <td>
            <Tag gold={c.effect === 'Draft'}>{c.effect}</Tag>
          </td>
          <td>{c.door}</td>
          <td>{c.outcome}</td>
        </tr>
      ))}
    </Table>
  );
}

/** "Expected and not found: save_broker_call_back_request" (red ground). */
export function MissingLine({ label, operations }: { label: string; operations: string[] }) {
  return (
    <div className="runs-missing">
      <CheckIcon pass={false} size={16} color="#8E1529" />
      <span>{label}</span>
      {operations.map((o) => (
        <span key={o} className="mono">
          {o}
        </span>
      ))}
    </div>
  );
}

/** A check list of the side card: icon, words (and the note under a failed check), Pass or Fail. */
export function CheckList({ checks }: { checks: ProofCheck[] }) {
  return (
    <ul className="runs-checks">
      {checks.map((k, i) => (
        <li key={i}>
          <CheckIcon pass={k.pass} style={{ marginTop: 2 }} />
          {k.note ? (
            <span className="runs-check-text runs-check-noted">
              <span>{k.text}</span>
              <span className="runs-check-note">{k.note}</span>
            </span>
          ) : (
            <span className="runs-check-text">{k.text}</span>
          )}
          <Mark pass={k.pass} />
        </li>
      ))}
    </ul>
  );
}

/** Paragraphs of a reply in a text panel (a paragraph may hold line breaks). */
export function Paragraphs({ items }: { items: string[] }): ReactNode {
  return items.map((p, i) => (
    <p key={i} className="runs-said">
      {p}
    </p>
  ));
}
