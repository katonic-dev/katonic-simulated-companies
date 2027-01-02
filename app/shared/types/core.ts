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
  dataUntil?: string;
  dataGone?: string;
  /** Blocked by the block list in the settings of the copy: not changed here. */
  locked?: boolean;
  /** The owner who asks. */
  you?: boolean;
  /** What the owner can do with this person now. */
  can: ('invite' | 'remove' | 'block' | 'unblock')[];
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
