// Route /people, on a hosted copy and for its owners only (server/people.ts, server/routes/people.ts): who may sign
// in. An owner invites a person by their address, removes one, blocks one. To everybody else the page is not there.
import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { useAction } from '../../api/useAction';
import { useLoad } from '../../api/useLoad';
import { ActionError, Button, Card, Chip, Field, Input, Loaded, PageHead, Table, usePageTitle, type ChipKind } from '../../components/ui';
import NotFoundPage from '../NotFoundPage';
import type { PeopleAnswer, PersonRow } from '../../../shared/types';

/** "2 Jan 2027", in the visitor's own days. */
const day = (iso: string | undefined): string => {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
/** "Microsoft", "Microsoft or Google", "Microsoft, Google or GitHub". */
const listOf = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : (names[0] ?? ''));

const STATUS: Record<PersonRow['status'], { kind: ChipKind; label: string }> = {
  'signed-in': { kind: 'fits', label: 'Signed in' },
  invited: { kind: 'grey', label: 'Not signed in yet' },
  removed: { kind: 'needs-data', label: 'Removed' },
  blocked: { kind: 'failed', label: 'Blocked' },
};

/** The line under the status: how the person came to be as they are. */
function about(p: PersonRow): string {
  const who = p.by ? (p.at ? ` by ${p.by} on ${day(p.at)}` : ` by ${p.by}`) : '';
  if (p.status === 'blocked') return p.locked ? 'On the block list in the settings of this copy.' : `Blocked${who}.`;
  if (p.status === 'removed') return `Removed${who}. ${p.dataGone ? `Their data was deleted on ${day(p.dataGone)}.` : `Their data is kept until ${day(p.dataUntil)}.`}`;
  if (p.from === 'settings') return 'Named as an owner in the settings of this copy.';
  if (p.from === 'app') return `Invited${who}.`;
  return 'On the invitation list in the settings of this copy.';
}

type Step = { what: 'remove' | 'block'; address: string };

export default function PeoplePage() {
  usePageTitle('People');
  const load = useLoad(() => api.get<PeopleAnswer>('/people'), [], { live: true });
  return (
    <Loaded state={load} notFound={<NotFoundPage />}>
      {(data) => <People data={data} setData={load.setData} />}
    </Loaded>
  );
}

function People({ data, setData }: { data: PeopleAnswer; setData: (d: PeopleAnswer) => void }) {
  const [address, setAddress] = useState('');
  const [said, setSaid] = useState('');
  const [step, setStep] = useState<Step | null>(null);
  const invite = useAction((a: string) => api.post<PeopleAnswer>('/people', { address: a }));
  const act = useAction((what: 'remove' | 'block' | 'unblock' | 'invite', a: string) => api.post<PeopleAnswer>(what === 'invite' ? '/people' : `/people/${what}`, { address: a }));
  const took = (answer: PeopleAnswer | undefined): boolean => {
    if (!answer) return false;
    setData(answer);
    setSaid(answer.said ?? '');
    return true;
  };
  const onInvite = async (e: FormEvent) => {
    e.preventDefault();
    act.reset();
    setSaid('');
    if (took(await invite.run(address.trim()))) setAddress('');
  };
  const run = async (what: 'remove' | 'block' | 'unblock' | 'invite', a: string) => {
    invite.reset();
    setSaid('');
    setStep(null);
    took(await act.run(what, a));
  };
  const busy = invite.busy || act.busy;
  const members = data.people.filter((p) => p.status === 'signed-in' || p.status === 'invited').length;

  return (
    <>
      <PageHead
        label="People"
        title="People"
        intro="Who may sign in to this copy of Sicaya. Each person has companies and runs of their own, and nobody sees another person's."
      />
      <Card title="Invite a person" className="people-invite">
        <form onSubmit={onInvite} className="people-form" noValidate>
          <Field
            label="Email address"
            htmlFor="people-address"
            help={`They sign in with ${listOf(data.ways)}, using the account of this address. Sicaya sends no email, so tell them the address of this copy yourself.`}
          >
            <div className="people-form-row">
              <Input
                id="people-address"
                type="email"
                mono
                autoComplete="off"
                spellCheck={false}
                placeholder="name@example.com"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                aria-describedby={invite.error ? 'people-invite-error' : undefined}
                aria-invalid={invite.error ? true : undefined}
              />
              <Button type="submit" variant="primary" disabled={busy || address.trim() === ''}>
                Invite
              </Button>
            </div>
          </Field>
          <ActionError error={invite.error} id="people-invite-error" />
        </form>
      </Card>

      <Card title="Who may sign in" count={`${members} ${members === 1 ? 'person' : 'people'}`} className="people-list">
        <p className="people-said" role="status">
          {said}
        </p>
        <ActionError error={act.error} />
        <Table
          minWidth={860}
          stacks
          caption="The people of this copy"
          head={[{ label: 'Person', width: '30%' }, { label: 'Role', width: '10%' }, { label: 'Status' }, { label: 'Last signed in', width: '14%' }, { label: <span className="sr">What you can do</span>, width: '20%', key: 'do' }]}
        >
          {data.people.map((p) => {
            const asked = step?.address === p.address ? step : null;
            return (
              <tr key={p.address} role="row" className={asked ? 'people-asked' : undefined}>
                <th scope="row" role="rowheader" className="row-mono people-person">
                  {p.address}
                  {(p.name || p.you) && (
                    <span className="people-name">
                      {p.name}
                      {p.name && p.you ? ' · ' : ''}
                      {p.you ? 'You' : ''}
                    </span>
                  )}
                </th>
                <td role="cell">{p.role === 'owner' ? 'Owner' : 'Member'}</td>
                <td role="cell">
                  <Chip kind={STATUS[p.status].kind}>{STATUS[p.status].label}</Chip>
                  <span className="people-about">{about(p)}</span>
                </td>
                <td role="cell" data-label="Last signed in">{p.lastSeen ? day(p.lastSeen) : p.status === 'signed-in' ? 'Before this was recorded' : 'Never'}</td>
                <td role="cell" className="people-do">
                  {asked ? (
                    <div className="people-confirm" role="group" aria-label={`${asked.what === 'remove' ? 'Remove' : 'Block'} ${p.address}`}>
                      <span>
                        {asked.what === 'remove'
                          ? `They are signed out, and their data is deleted after ${data.keepDays} days.`
                          : 'They are signed out and cannot sign in again until you unblock them.'}
                      </span>
                      <span className="people-buttons">
                        <Button variant="small" disabled={busy} onClick={() => run(asked.what, p.address)}>
                          {asked.what === 'remove' ? 'Yes, remove' : 'Yes, block'}
                        </Button>
                        <Button variant="small" disabled={busy} onClick={() => setStep(null)}>
                          Cancel
                        </Button>
                      </span>
                    </div>
                  ) : (
                    <span className="people-buttons">
                      {p.can.includes('invite') && (
                        <Button variant="small" disabled={busy} aria-label={`Invite ${p.address} again`} onClick={() => run('invite', p.address)}>
                          Invite again
                        </Button>
                      )}
                      {p.can.includes('remove') && (
                        <Button variant="small" disabled={busy} aria-label={`Remove ${p.address}`} onClick={() => setStep({ what: 'remove', address: p.address })}>
                          Remove
                        </Button>
                      )}
                      {p.can.includes('block') && (
                        <Button variant="small" disabled={busy} aria-label={`Block ${p.address}`} onClick={() => setStep({ what: 'block', address: p.address })}>
                          Block
                        </Button>
                      )}
                      {p.can.includes('unblock') && (
                        <Button variant="small" disabled={busy} aria-label={`Unblock ${p.address}`} onClick={() => run('unblock', p.address)}>
                          Unblock
                        </Button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
        <p className="help">
          Owners are named in the settings of this copy and cannot be changed here. A removed person can be invited again; until their data is deleted they get it back.
        </p>
      </Card>
    </>
  );
}
