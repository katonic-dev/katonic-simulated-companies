// Which case sets of the demo build hold recorded results, said before a person starts a run.
// The demo build repeats the results of the template runs that came with it (server/runs/script.ts); a run of any
// other case set ends with "No result". The Cases page says so per case set; this note says it on the pages a
// person meets first: the list of companies, a company, the agent templates and a template.
// Nothing is drawn when the build holds no such run (and for a company that runs for real, the caller leaves it out).
import { Link } from 'react-router-dom';
import type { RecordedAt } from '../../shared/types';
import { api } from '../api/client';
import { useLoad } from '../api/useLoad';

interface Props {
  /** On a company's page: the company. */
  company?: { id: string; startsFrom?: string };
  /** On a template's page: the template. */
  template?: { id: string };
}

function Where({ at, companyId, named }: { at: RecordedAt; companyId?: string; named?: boolean }) {
  return (
    <Link to={`/companies/${encodeURIComponent(companyId ?? at.companyId)}/cases?template=${encodeURIComponent(at.setId)}`}>
      {at.setName}
      {named && ` on ${at.companyName}`}
    </Link>
  );
}

export function RecordedNote({ company, template }: Props) {
  const load = useLoad(() => api.get<{ sets: RecordedAt[] }>('/recorded'), []);
  const sets = load.data?.sets ?? [];
  if (sets.length === 0) return null;
  const list = (items: RecordedAt[], companyId?: string, named?: boolean) =>
    items.map((s, i) => (
      <span key={`${s.companyId}/${s.setId}`}>
        {i > 0 && ', '}
        <Where at={s} companyId={companyId} named={named} />
      </span>
    ));

  let body;
  if (company) {
    // A company of your own repeats the results of the company it starts from.
    const here = sets.filter((s) => s.companyId === company.id || s.companyId === company.startsFrom);
    body = here.length ? (
      <>
        <strong>Recorded results here: {list(here, company.id)}.</strong> This demo build holds none for the other case sets of this company, so a run of one of them ends with no result.
      </>
    ) : (
      <>
        <strong>A run on this company ends with no result.</strong> This demo build holds no recorded result for it yet. To see a run with results, open {list(sets.slice(0, 1), undefined, true)}.
      </>
    );
  } else if (template) {
    if (sets.some((s) => s.setId === template.id)) return null;
    body = (
      <>
        <strong>A run of this template ends with no result.</strong> This demo build holds no recorded result for it yet. To see a run with results, open {list(sets.slice(0, 1), undefined, true)}.
      </>
    );
  } else {
    body = (
      <>
        <strong>
          This demo build holds recorded results for {sets.length === 1 ? 'one case set' : `${sets.length} case sets`}: {list(sets, undefined, true)}.
        </strong>{' '}
        A run of any other case set ends with no result.
      </>
    );
  }
  return (
    <p className="tabs-hosted-note recorded-note" role="note">
      {body}
    </p>
  );
}
