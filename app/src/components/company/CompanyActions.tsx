// Builder A1. The actions of the Overview header (screen 1): in the status row "Change date" (a date field in
// place with Save and Cancel) and "Reset to starting data" for a running company, "Start" for one that is not
// started; at the right "Run a template" and "Connect your agent". Escape closes the date field like Cancel; after
// Cancel, Save or Escape the focus goes back to "Change date". After Start the focus goes to the first running
// action; "Reset to starting data" keeps the focus while it works (aria-disabled, a press while busy is ignored).
// A company that runs for real (company.real) has Start or "Start again", and Stop; its date cannot be changed.
// "Change date" shows only when the company has a date to show (a company with none would edit a hidden date).
import { useEffect, useRef, useState } from 'react';
import { companyDateToIso, type Company } from '../../../shared/types';
import { slugId } from '../../../shared/ids';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { CompanyHeaderActions, CompanyStatusActions, useCompany } from '../../company/CompanyFrame';
import { NOT_IN_REAL, useHosted } from '../real';
import { ActionError, Button, ButtonLink, Input } from '../ui';

type Answer = { company: Company };

/**
 * The first pack of a company, as a Templates address: /templates?pack=insurance. A company of your own keeps only
 * some systems, so only some templates of its pack work on it: its Cases page lists exactly those.
 */
export function templatesHref(company: Company): string {
  if (company.own) return `/companies/${company.id}/cases`;
  const first = company.packs?.[0];
  return first ? `/templates?pack=${slugId(first.pack)}` : '/templates';
}

export function OverviewHeaderActions() {
  const { company } = useCompany();
  const hosted = useHosted();
  return (
    <CompanyHeaderActions>
      <ButtonLink to={templatesHref(company)}>Run a template</ButtonLink>
      <ButtonLink variant="primary" to={`/companies/${company.id}/connect`}>
        {hosted ? 'See how an agent connects' : 'Connect your agent'}
      </ButtonLink>
    </CompanyHeaderActions>
  );
}

export function OverviewStatusActions() {
  const { company } = useCompany();
  const [started, setStarted] = useState(false);
  if (company.real)
    return (
      <CompanyStatusActions>
        <RealActions />
      </CompanyStatusActions>
    );
  return (
    <CompanyStatusActions>
      {company.status === 'running' ? <RunningActions focusFirst={started} onFocused={() => setStarted(false)} /> : <StartAction onStarted={() => setStarted(true)} />}
    </CompanyStatusActions>
  );
}

/** The actions of a company that runs for real, in each of its states. */
function RealActions() {
  const { company, setCompany } = useCompany();
  const { state, reason } = company.real!;
  const up = state === 'starting' || state === 'running';
  const change = useAction((what: 'start' | 'stop') => api.post<Answer>(`/companies/${company.id}/${what}`));
  // Start and Stop take each other's place, so the focus moves on to the one that came.
  const refocus = useRef(false);
  // The company can also change by itself. When that takes away the button that had the focus, the focus moves on too.
  const focusHere = useRef(false);
  useEffect(() => {
    const at = document.activeElement;
    const lost = focusHere.current && (!at || at === document.body || !document.contains(at));
    if (!refocus.current && !lost) return;
    refocus.current = false;
    document.querySelector<HTMLButtonElement>('button[data-company-power]')?.focus({ preventScroll: true });
  }, [up]);
  const press = async (what: 'start' | 'stop') => {
    if (change.busy) return;
    refocus.current = true;
    const r = await change.run(what);
    if (r) setCompany(r.company);
    else refocus.current = false;
  };
  // The buttons are one group, so that on a narrow page they go to the next line together.
  return (
    <>
      <span
        className="status-actions"
        onFocus={() => (focusHere.current = true)}
        onBlur={(e) => {
          // Not when the whole window loses the focus: the button then keeps its place.
          if (document.activeElement !== e.target) focusHere.current = false;
        }}
      >
        {up ? (
          // The second press of a double click on Start lands here, and must not stop the company.
          <Button key="stop" variant="small" data-company-power="" aria-disabled={change.busy || undefined} onClick={(e) => e.detail < 2 && void press('stop')}>
            Stop
          </Button>
        ) : (
          <Button key="start" variant="small" data-company-power="" aria-disabled={change.busy || undefined} onClick={(e) => e.detail < 2 && void press('start')}>
            {state === 'failed' ? 'Start again' : 'Start'}
          </Button>
        )}
        {state === 'running' && <RunningActions focusFirst={false} onFocused={() => undefined} />}
      </span>
      {state === 'failed' && reason && (
        <p className="error-text" role="alert">
          {reason}
        </p>
      )}
      <ActionError error={change.error} />
    </>
  );
}

function StartAction({ onStarted }: { onStarted: () => void }) {
  const { company, setCompany } = useCompany();
  const start = useAction(() => api.post<Answer>(`/companies/${company.id}/start`));
  return (
    <>
      <Button
        variant="small"
        aria-disabled={start.busy || undefined}
        onClick={async () => {
          if (start.busy) return;
          const r = await start.run();
          if (r) {
            onStarted();
            setCompany(r.company);
          }
        }}
      >
        Start
      </Button>
      <ActionError error={start.error} />
    </>
  );
}

function RunningActions({ focusFirst, onFocused }: { focusFirst: boolean; onFocused: () => void }) {
  const { company, setCompany } = useCompany();
  const hasDate = !!company.companyDate;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [resetDone, setResetDone] = useState(false);
  const refocus = useRef(false);
  const save = useAction((companyDate: string) => api.patch<Answer>(`/companies/${company.id}`, { companyDate }));
  const reset = useAction(() => api.post<Answer>(`/companies/${company.id}/reset`));

  // Back on "Change date" once the field has closed by the user's hand (not after a reset elsewhere).
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      // Button passes no ref in React 18; the button is found by its data attribute.
      document.querySelector<HTMLButtonElement>('button[data-change-date]')?.focus();
    }
  }, [editing]);
  // Just started: "Start" has gone, so the focus moves to the first running action, not to the page.
  useEffect(() => {
    if (!focusFirst) return;
    onFocused();
    document.querySelector<HTMLButtonElement>('button[data-change-date], button[data-reset-company]')?.focus();
  }, [focusFirst]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    refocus.current = true;
    setEditing(false);
  };

  const open = () => {
    setValue(companyDateToIso(company.companyDate));
    save.reset();
    setResetDone(false);
    setEditing(true);
  };

  return (
    <>
      {editing ? (
        <form
          className="company-date-form"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await save.run(value);
            if (r) {
              setCompany(r.company);
              close();
            }
          }}
        >
          <label htmlFor="company-date" className="sr">
            Company date
          </label>
          <Input id="company-date" type="date" min="1900-01-01" max="2999-12-31" mono className="company-date-input" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus />
          <Button variant="small" type="submit" disabled={save.busy}>
            Save
          </Button>
          <Button variant="small" onClick={close}>
            Cancel
          </Button>
          <ActionError error={save.error} />
        </form>
      ) : (
        hasDate &&
        !company.real && (
          <Button variant="small" onClick={open} data-change-date="">
            Change date
          </Button>
        )
      )}
      <Button
        variant="small"
        data-reset-company=""
        aria-disabled={reset.busy || undefined}
        onClick={async () => {
          if (reset.busy) return;
          setResetDone(false);
          const r = await reset.run();
          if (r) {
            setCompany(r.company);
            setEditing(false);
            setResetDone(true);
          }
        }}
      >
        Reset to starting data
      </Button>
      {resetDone && (
        <span className="note" role="status">
          Back to starting data.
        </span>
      )}
      {hasDate && company.real && (
        <span className="status-off">
          <Button variant="small" disabled aria-describedby="date-off">
            Change date
          </Button>
          <span className="note" id="date-off">
            {NOT_IN_REAL}
          </span>
        </span>
      )}
      <ActionError error={reset.error} />
    </>
  );
}
