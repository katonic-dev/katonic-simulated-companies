import fs from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** The demo account, read from server/data/users.json. */
export function demoUser(): { name: string; email: string; password: string } {
  const users = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'server', 'data', 'users.json'), 'utf8'));
  return users.find((u: { demo?: boolean }) => u.demo);
}

/** Sign in through the page with "Use the demo account"; ends on Companies. */
export async function signInDemo(page: Page) {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Use the demo account' }).click();
  await expect(page).toHaveURL(/\/companies$/);
}

/** Put the back end back to its starting data. Signs the request context in first. */
export async function resetData(request: APIRequestContext) {
  await request.post('/api/session/demo');
  const res = await request.post('/api/reset');
  expect(res.status()).toBe(204);
}
