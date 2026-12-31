// Before the first hosted test: open the sign-in page once and wait until it is drawn. The dev app (Vite) prepares its
// files at the first request, and on a busy computer that first page has taken more than the 30 seconds one test gets,
// so the first test failed for a reason that is not the app's. Here the first page has three minutes. No test's own
// limit is changed. On the built app the page is there at once and this takes a second.
import { chromium } from '@playwright/test';
import { baseURL } from './settings';

export default async function warmUp(): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.goto(`${baseURL}/sign-in`, { timeout: 180_000 });
    await page.getByRole('link', { name: /^Sign in with / }).first().waitFor({ timeout: 180_000 });
  } finally {
    await browser.close();
  }
}
