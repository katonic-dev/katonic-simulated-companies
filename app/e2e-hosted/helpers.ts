import fs from 'node:fs';
import path from 'node:path';
import type { APIRequestContext, Page } from '@playwright/test';
import { baseURL, blockedFile, INVITED, invitedFile, labels, standInBase } from './settings';
import { person, type GitHubPlan, type Plan, type Service, type StandIn } from './stand-in';

async function control<T>(method: 'GET' | 'POST', pathName: string, body?: unknown): Promise<T> {
  const res = await fetch(standInBase + pathName, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`The stand-in answered ${res.status} at ${pathName}.`);
  return (await res.json()) as T;
}

/** The stand-in for Microsoft, Google and GitHub (e2e-hosted/stand-in.ts), told what to do over its control addresses. */
export const standIn = {
  /** What the next sign-ins at a service do, until said otherwise. */
  plan: (service: Service, plan: Plan) => control<unknown>('POST', '/control/plan', { service, plan }),
  seen: () => control<StandIn['seen']>('GET', '/control/seen'),
  /** No plans, nothing seen. */
  clear: () => control<unknown>('POST', '/control/clear'),
};

type Who = { email: string; name: string };
/** A work account at Microsoft whose tenant owns the address's domain. */
export const atMicrosoft = (who: Who, more: Record<string, unknown> = {}): Plan => person(who.email, who.name, more);
/** A Google Workspace account (Google hosts the domain), or a Gmail account. */
export const atGoogle = (who: Who, more: Record<string, unknown> = {}): Plan =>
  person(who.email, who.name, { ...(who.email.endsWith('@gmail.com') ? {} : { hd: who.email.slice(who.email.indexOf('@') + 1) }), ...more });
/** A GitHub account whose one address is the person's, primary and verified. `more` lays other facts over it. */
export const atGitHub = (who: Who, more: GitHubPlan = {}): Plan => ({
  github: { name: who.name, emails: [{ email: who.email, primary: true, verified: true, visibility: 'private' }], ...more },
});

/** Write the invitation list anew, in one step, so the app never reads half a file. */
export function writeInvited(addresses: readonly string[], head = '# The invitation list of the hosted tests. Nobody on it exists.\n'): void {
  fs.mkdirSync(path.dirname(invitedFile), { recursive: true });
  const tmp = `${invitedFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${head}${addresses.join('\n')}\n`);
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, invitedFile);
      return;
    } catch (err) {
      // Windows refuses for a moment while the app is reading the file.
      if (i >= 20) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
export const resetInvited = (): void => writeInvited(INVITED);
/** Write the block list anew (server/blocked.ts): addresses, and GitHub accounts as "github:<number>". */
export function writeBlocked(entries: readonly string[]): void {
  const tmp = `${blockedFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `# The block list of the hosted tests.\n${entries.join('\n')}\n`);
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, blockedFile);
      return;
    } catch (err) {
      if (i >= 20) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
/** The app looks at the list again two seconds after it last did (server/invited.ts): after this wait a change counts. */
export const LIST_COUNTS_AFTER_MS = 2300;

/** Through the page: the sign-in page, then the button of a service. The stand-in signs in whoever `plan` names. */
export async function signIn(page: Page, service: Service, plan: Plan): Promise<void> {
  await standIn.plan(service, plan);
  await page.goto('/sign-in');
  await page.getByRole('link', { name: `Sign in with ${labels[service]}` }).click();
}

/** Without a page: start a sign-in and follow it to its end. The context then holds the session cookie, if one was given. */
export async function signInApi(ctx: APIRequestContext, service: Service, plan: Plan, next?: string) {
  await standIn.plan(service, plan);
  return ctx.get(`/api/session/start/${service}${next === undefined ? '' : `?next=${encodeURIComponent(next)}`}`);
}

export interface Hop {
  url: string;
  status: number;
  /** Where this answer sends the browser, as it is written. */
  location?: string;
  setCookie: string[];
}
/** Follow an address one answer at a time, as a browser would, and keep every answer on the way. */
export async function hops(ctx: APIRequestContext, start: string, most = 8): Promise<Hop[]> {
  const trail: Hop[] = [];
  let at = new URL(start, baseURL).toString();
  for (let i = 0; i < most; i++) {
    const res = await ctx.get(at, { maxRedirects: 0 });
    const location = res.headers()['location'];
    const setCookie = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'set-cookie')
      .map((h) => h.value);
    trail.push({ url: at, status: res.status(), ...(location ? { location } : {}), setCookie });
    if (res.status() < 300 || res.status() >= 400 || !location) break;
    at = new URL(location, at).toString();
  }
  return trail;
}

/** Who the app says this context is, or null. */
export async function whoAmI(ctx: APIRequestContext): Promise<{ id: string; name: string; email: string } | null> {
  const res = await ctx.get('/api/session');
  return (await res.json()).user;
}
/** The note the sign-in page would show now. Asking clears it, as on the page. */
export async function noteOf(ctx: APIRequestContext): Promise<{ kind: string; via: string; address?: string } | undefined> {
  const res = await ctx.get('/api/session/ways');
  return (await res.json()).note;
}
