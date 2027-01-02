// Core types (lead). Builders: put your types in your own area file, not here.

export interface User {
  id: string;
  name: string;
  email: string;
  /** A hosted copy only, and only in the answer of GET /api/session: this person is an owner and keeps the people. */
  owner?: boolean;
}

/** One person on the People screen of a hosted copy (GET /api/people). */
export interface PersonRow {
  address: string;
  /** The name the sign-in service gave at their last sign-in. */
  name?: string;
  role: 'owner' | 'member';
  /**
   * signed-in  may sign in, and has done so
   * invited    may sign in, and has not yet
   * removed    may no longer sign in; the data is kept until `dataUntil`, or was deleted on `dataGone`
   * blocked    is never signed in
   */
  status: 'signed-in' | 'invited' | 'removed' | 'blocked';
  /** Where the address comes from: the settings of the copy (an owner), its invitation list, or an invitation made here. */
  from: 'settings' | 'list' | 'app';
  /** Who invited, removed or blocked the person here, and when. */
  by?: string;
  at?: string;
  firstSeen?: string;
  lastSeen?: string;
  /** How often the person signed in since sign-ins are recorded. */
  signIns?: number;
  dataUntil?: string;
  dataGone?: string;
  /** Blocked by the block list in the settings of the copy: not changed here. */
  locked?: boolean;
  /** The owner who asks. */
  you?: boolean;
  /** What the owner can do with this person now. */
  can: ('invite' | 'remove' | 'block' | 'unblock')[];
}
/** One person on the Activity screen of a hosted copy (GET /api/activity). Runs that came with the app are not counted. */
export interface PersonActivity {
  address: string;
  name?: string;
  role: PersonRow['role'];
  status: PersonRow['status'];
  you?: boolean;
  signIns: number;
  lastSeen?: string;
  /** The latest of: a sign-in, a change they made, a run they started. */
  lastActive?: string;
  /** Companies of their own, and companies they started that are running now (not the ones that run from the start). */
  ownCompanies: number;
  started: number;
  /** Runs they started and keep, and the cases of those runs by how they ended. */
  runs: number;
  passed: number;
  failed: number;
  noResult: number;
  /** The size of their saved data. Not there when nothing of theirs is on disk. */
  dataMb?: number;
  /**
   * How far they got: 0 signed in, 1 started a company, 2 started a run, 3 ran their own agent. Not there for a
   * person who never signed in.
   */
  step?: 0 | 1 | 2 | 3;
  /** They were here in more than one week. */
  cameBack?: boolean;
}
/** What the record of a hosted copy holds, counted (server/record.ts): the past, which what people keep cannot tell. */
export interface RecordSums {
  /** When the oldest line that is still kept was written. Not there while the record is empty. */
  since?: string;
  /** How many months of the record the copy keeps, this month included: no line is kept longer. */
  keepMonths: number;
  /** First sign-ins since the record began. */
  signUps: number;
  /** People with a line of their own, whatever they did. */
  people: number;
  /** The last weeks, oldest first. `week` is its Monday (UTC), yyyy-mm-dd. */
  weeks: { week: string; signUps: number; active: number; runs: number; refused: number }[];
  /** How many of the people did each of these at least once. */
  did: { startedCompany: number; madeCompany: number; startedRun: number; ranTemplate: number; ranOwn: number; cameBack: number };
  /** People turned away at sign-in since the record began. */
  refused: { notInvited: number; blocked: number; full: number };
}
export interface ActivityAnswer {
  people: PersonActivity[];
  totals: { mayIn: number; active: number; runs: number; runsLately: number; passed: number; failed: number; noResult: number };
  /** Runs started on each of the last days (days of UTC, yyyy-mm-dd), oldest first. */
  days: { day: string; runs: number }[];
  topCompanies: { name: string; runs: number }[];
  topAgents: { name: string; runs: number }[];
  /** The most one person keeps here. */
  limits: { companies: number; runs: number; dataMb: number };
  /** "Active" and "lately" mean within this many days. */
  activeDays: number;
  /** People who are not invited and hold data here (GitHub open to anyone). They are not in the figures above. */
  uninvited?: number;
  /** The past, from the record of the copy. Everyone is in it, invited or not. */
  record?: RecordSums;
}
export interface PeopleAnswer {
  people: PersonRow[];
  /** How long the data of a removed person is kept, in days. */
  keepDays: number;
  /** The names of the services people sign in with here: "GitHub". */
  ways: string[];
  /** What the change just made did, in a sentence. */
  said?: string;
}

/** GET /api/session/ways: how this copy signs people in. */
export interface SignInWays {
  /** True on a hosted copy: invited people sign in with the ways below. False: the form and the demo account. */
  hosted: boolean;
  /** `open`: anyone with an account at that service can sign in, invited or not. Without it: invited people only. */
  ways: { id: SignInWayId; label: string; open?: boolean }[];
  /** Why the last sign-in of this browser did not end well. Given once. */
  note?: SignInNote;
  /** A laptop copy only. True where who started the app chose a password (SICAYA_PASSWORD): the form is shown. */
  form?: boolean;
  /** A laptop copy only. True for a browser on the computer the app runs on: the demo account opens there. */
  demo?: boolean;
  /** A hosted copy with owners: it keeps a record of who signed in and what each person uses. The page says so. */
  watched?: boolean;
  /** On such a copy: how many months of that record are kept at the most. */
  recordMonths?: number;
  /** A laptop copy only. What the copy holds, counted from its data, for the sign-in page. */
  facts?: { companies: number; systems: number; operations: number };
}
export type SignInWayId = 'microsoft' | 'google' | 'github';
export interface SignInNote {
  /**
   * not-invited  the address is not on the invitation list (GitHub: none of the account's verified addresses is)
   * cancelled    the person stopped, or their organisation did not let them go on
   * expired      the sign-in took too long, or was started in another window
   * service      the sign-in service could not be reached, or refused
   * token        its answer could not be trusted
   * no-address   it vouches for no email address of this account
   * personal     a personal Microsoft account, where a work or school account is needed
   * guest        a guest account in another organisation's Microsoft tenant, where the person's own is needed
   * blocked      the account, or an address of it, is on the block list of this copy
   * full         the person is not invited, and this copy holds as many such people as it has room for
   */
  kind: 'not-invited' | 'cancelled' | 'expired' | 'service' | 'token' | 'no-address' | 'personal' | 'guest' | 'blocked' | 'full';
  via: SignInWayId;
  /** The address that signed in, when the service vouched for one (GitHub: the first of them). */
  address?: string;
}

export interface ApiErrorBody {
  error: string;
}
