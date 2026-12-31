// Parts of the catalog area (screens 8 and 9). Owned by builder C2.
import { Button, Card, NOT_IN_DEMO } from '../ui';
import { useState, type ReactNode } from 'react';

/** The three places a template runs, as screens 8 and 9 list them. */
export const WHERE_IT_RUNS = [
  'With the open runner, on your laptop or your infrastructure.',
  'On Sicaya, hosted (coming soon).',
  'On Katonic, in your infrastructure, with approvals by named people, access and audit.',
];

/** A button that only answers "Not part of this demo build." beside itself (ruling 9). */
export function NotInDemoButton({ children, variant = 'secondary' }: { children: ReactNode; variant?: 'primary' | 'secondary' }) {
  const [on, setOn] = useState(false);
  return (
    <span className="catalog-note-pair">
      <Button variant={variant} onClick={() => setOn(true)}>
        {children}
      </Button>
      {on && (
        <span className="note" role="status">
          {NOT_IN_DEMO}
        </span>
      )}
    </span>
  );
}

/**
 * "Where a template runs" (screen 8, a main-column card) and "Where it runs" (screen 9, a side card).
 * Deploy on Katonic shows the shared note (ruling 9).
 */
export function WhereItRuns({ side }: { side?: boolean }) {
  return (
    <Card title={side ? 'Where it runs' : 'Where a template runs'} side={side}>
      <ul className={side ? 'catalog-list-14' : 'list'}>
        {WHERE_IT_RUNS.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      {side ? (
        <NotInDemoButton>Deploy on Katonic</NotInDemoButton>
      ) : (
        <div>
          <NotInDemoButton>Deploy on Katonic</NotInDemoButton>
        </div>
      )}
    </Card>
  );
}
