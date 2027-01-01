import fs from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/**
 * The demo account, read from server/data/users.json. No password ships with the app: the tests start it with one
 * of their own (SICAYA_PASSWORD, set in playwright.config.ts), so the sign-in page and its form are there to test.
 */
export function demoUser(): { name: string; email: string; password: string } {
  const users = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'server', 'data', 'users.json'), 'utf8'));
  return { ...users.find((u: { demo?: boolean }) => u.demo), password: process.env.SICAYA_PASSWORD ?? '' };
}

/** Sign in through the page with "Continue on this computer"; ends on Companies. */
export async function signInDemo(page: Page) {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Continue on this computer' }).click();
  await expect(page).toHaveURL(/\/companies$/);
}

/** Put the back end back to its starting data. Signs the request context in first. */
export async function resetData(request: APIRequestContext) {
  await request.post('/api/session/demo');
  const res = await request.post('/api/reset');
  expect(res.status()).toBe(204);
}
