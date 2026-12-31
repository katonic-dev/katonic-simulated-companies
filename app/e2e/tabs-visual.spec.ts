// Builder A2: screenshots of Connect, ConnectNamed, Cases and Look inside in their drawn state at 1440 px, written to
// test-results/a2-<port>/app-<Screen>.png beside the plain copies of tools/a2-plain-shots.ts, to compare slice by slice.
// The check that fails a run is in the page tests (e2e/tabs-*.spec.ts); this file only takes the pictures.
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { resetData, signInDemo } from './helpers';

test.setTimeout(120_000);

const out = path.resolve('test-results', `a2-${process.env.E2E_PORT ?? '8861'}`);

const drawn: [string, string, string][] = [
  ['Connect', '/companies/thornmere/connect', 'get_claim_status_for_broker'],
  ['ConnectNamed', '/companies/tarnwell/connect?system=support&door=zendesk', 'resolve_tool_schema'],
  ['Cases', '/companies/thornmere/cases?template=broker-query', 'Proof'],
  ['LookInside', '/companies/thornmere/inside?system=servicing&set=sv_brokers&record=BRK-7503', 'On what date will the loss adjuster visit the house?'],
];

for (const [name, url, last] of drawn) {
  test(`picture of ${name}`, async ({ page, request }) => {
    await resetData(request);
    await signInDemo(page);
    await page.goto(url);
    await expect(page.getByText(last, { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `app-${name}.png`), fullPage: true });
  });
}
