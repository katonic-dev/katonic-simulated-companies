// What the hosted tests share: the ports, the addresses, and the secrets of this one run. The Playwright config, the
// stand-in and the tests all read them here. A secret is made at random and kept in the environment, so the test
// workers (which load this file again) hold the same one as the app and the stand-in. None of them is a real secret
// of anything: they exist for one test run on this computer.
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import type { Client, Service } from './stand-in';

const once = (name: string): string => (process.env[name] ??= crypto.randomBytes(32).toString('base64url'));

export const port = Number(process.env.HOSTED_E2E_PORT ?? 8872);
export const standInPort = Number(process.env.HOSTED_E2E_STAND_IN_PORT ?? port + 1);
/** The public address of the hosted copy under test. A name, where the stand-in has a number: to a browser they are two sites. */
export const baseURL = `http://localhost:${port}`;
export const standInBase = `http://127.0.0.1:${standInPort}`;

export const sessionSecret = once('HOSTED_E2E_SESSION_SECRET');
export const clients: Record<Service, Client> = {
  microsoft: { id: 'sicaya-tests-at-microsoft', secret: once('HOSTED_E2E_MICROSOFT_SECRET'), redirectUri: `${baseURL}/api/session/callback/microsoft` },
  google: { id: 'sicaya-tests-at-google', secret: once('HOSTED_E2E_GOOGLE_SECRET'), redirectUri: `${baseURL}/api/session/callback/google` },
  github: { id: 'sicaya-tests-at-github', secret: once('HOSTED_E2E_GITHUB_SECRET'), redirectUri: `${baseURL}/api/session/callback/github` },
};
/** Where the app is told to sign people in (SICAYA_MICROSOFT_AUTHORITY, SICAYA_GOOGLE_ISSUER, SICAYA_GITHUB_URL): the stand-in. */
export const issuers: Record<Service, string> = {
  microsoft: `${standInBase}/microsoft/organizations/v2.0`,
  google: `${standInBase}/google`,
  github: `${standInBase}/github`,
};
/**
 * HOSTED_E2E_GITHUB_OPEN=1: this run is of a copy where GitHub is open to anyone (SICAYA_GITHUB_OPEN=1). Without it
 * GitHub is for invited people, as Microsoft and Google always are. The tests say which of the two they are for.
 */
export const githubOpen = process.env.HOSTED_E2E_GITHUB_OPEN === '1';
export const labels: Record<Service, string> = { microsoft: 'Microsoft', google: 'Google', github: 'GitHub' };

/** The invitation list of the run, in the system's temp folder. */
export const invitedFile = path.join(os.tmpdir(), `sicaya-hosted-e2e-${port}`, 'invited.txt');

/** The block list of the run (SICAYA_BLOCKED_FILE), beside the invitation list. Empty unless a test fills it. */
export const blockedFile = path.join(os.tmpdir(), `sicaya-hosted-e2e-${port}`, 'blocked.txt');

/**
 * The limits for one person in this run (server/limits.ts), small so a test reaches them in a few steps. The data
 * limit and the room for people who are not invited are tried by tools/check-hosted.mjs, on a copy that saves.
 */
export const LIMITS = { companies: 2, runs: 3, casesARun: 4, casesAMinute: 12 } as const;

/** The people of the tests. None of them exists. */
export const PEOPLE = {
  /** Invited; a work account at Microsoft. */
  asha: { email: 'asha.rao@northwind.example', name: 'Asha Rao' },
  /** Invited; a work account at Microsoft. */
  ben: { email: 'ben.okafor@northwind.example', name: 'Ben Okafor' },
  /** Invited; a Google Workspace account, and a Microsoft work account on the same address. */
  cara: { email: 'cara.lindt@fabrikam.example', name: 'Cara Lindt' },
  /** Invited; a Gmail account. */
  dev: { email: 'sicaya.test.person@gmail.com', name: 'Dev Mehta' },
  /** Invited; a GitHub account that holds the address as a verified one. */
  eve: { email: 'eve.tanaka@contoso.example', name: 'Eve Tanaka' },
  /** An owner of the copy (SICAYA_OWNERS), on no invitation list: an owner may always sign in. A work account at Microsoft. */
  olga: { email: 'olga.petrov@northwind.example', name: 'Olga Petrov' },
  /** Not invited. */
  mallory: { email: 'mallory.vance@elsewhere.example', name: 'Mallory Vance' },
  /** Not invited either. */
  noor: { email: 'noor.haddad@elsewhere.example', name: 'Noor Haddad' },
  /** Not invited: the person an owner invites on the People screen (e2e-hosted/people.spec.ts). */
  pia: { email: 'pia.moreau@elsewhere.example', name: 'Pia Moreau' },
} as const;
/** The owners of the copy under test (SICAYA_OWNERS): they keep the people on the People screen (e2e-hosted/people.spec.ts). */
export const OWNERS: readonly string[] = [PEOPLE.olga.email];
export const INVITED: readonly string[] = [PEOPLE.asha.email, PEOPLE.ben.email, PEOPLE.cara.email, PEOPLE.dev.email, PEOPLE.eve.email];
