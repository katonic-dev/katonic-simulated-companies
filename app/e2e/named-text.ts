// Builder C1: text check shared by the named-* tests. The visible strings of a spec's `text`, in order.
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export function specText(name: string): string[] {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'design', 'spec', `${name}.json`), 'utf8')).text as string[];
}

/**
 * The page's visible text with each select read as its chosen option only and each field as its value (as a
 * screen shows them). Selects and fields are swapped for their chosen text in place, so call this last in a test.
 */
export async function pageText(page: Page): Promise<string> {
  return page.evaluate(() => {
    for (const s of Array.from(document.querySelectorAll('select'))) {
      const span = document.createElement('span');
      span.textContent = ` ${s.selectedOptions[0]?.textContent ?? ''} `;
      s.replaceWith(span);
    }
    for (const i of Array.from(document.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="number"], input[type="search"]'))) {
      const span = document.createElement('span');
      span.textContent = ` ${i.value} `;
      i.replaceWith(span);
    }
    return document.body.innerText.replace(/\s+/g, ' ');
  });
}

/** Every string of the spec appears in the page in the spec's order (case-insensitive: labels are uppercase by CSS). */
export async function expectSpecTextInOrder(page: Page, strings: string[]) {
  const text = (await pageText(page)).toLowerCase();
  let at = 0;
  const missing: string[] = [];
  for (const s of strings) {
    const i = text.indexOf(s.replace(/\s+/g, ' ').toLowerCase(), at);
    if (i < 0) missing.push(s);
    else at = i + s.length;
  }
  expect(missing, 'strings of the spec missing or out of order').toEqual([]);
}
