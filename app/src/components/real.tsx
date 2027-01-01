// Real mode on the screens (server/real): which companies run for real, and the words that say so.
// With the switch off GET /api/session/mode names no company, and nothing here changes a screen.
import { useEffect, useState } from 'react';
import type { RunFact } from '../../shared/types';
import { api } from '../api/client';

/** Beside every choice that real mode does not offer. */
export const NOT_IN_REAL = 'Not available yet for a company running on this computer.';
/** A run that came with the build, on a company that runs for real. */
export const SHIPPED: RunFact = { label: 'This run', value: 'Shipped with the build' };
/** A scripted run of "your own agent": it repeats the saved results of an example agent, and no agent was called. */
export const EXAMPLE_RUN: RunFact = { label: 'This run', value: 'An example. No agent of yours was called.' };
/** A scripted run of a template: it repeats saved results, and no model was called. */
export const EXAMPLE_TEMPLATE_RUN: RunFact = { label: 'This run', value: 'An example. No model was called.' };
/** A run that came with the app, in the runs lists of a company that does not run for real. */
export const CAME_WITH_APP = 'An example that came with the app';
/** How often a page asks again for what a running company does by itself. */
export const REAL_POLL_MS = 2000;

const DEMO_LINE = 'This is a demo. The runs and results shown are examples.';
/** A hosted copy (server/hosted.ts): the same scripted data, at a public address, for invited people. */
const PREVIEW_LINE = 'This is a preview. The runs and results shown are examples.';
const REAL_LINE = 'Thornmere Mutual Insurance runs for real on this computer. The other companies are scripted.';

const NONE: readonly string[] = [];
let known: readonly string[] | undefined;
/** True on a hosted copy. Known together with `known`. */
let preview = false;
let asking: Promise<readonly string[]> | undefined;

/** Asked once a page load: the mode is fixed when the app starts. A failed ask is tried again by the next page. */
export function askMode(): Promise<readonly string[]> {
  asking ??= api
    .get<{ companies?: string[]; hosted?: boolean }>('/session/mode')
    .then((d) => {
      preview = d.hosted === true;
      return (known = d.companies ?? NONE);
    })
    .catch(() => {
      asking = undefined;
      return NONE;
    });
  return asking;
}

/** The ids of the companies that run for real, empty with the switch off; undefined until the answer is here. */
function useMode(): readonly string[] | undefined {
  const [ids, setIds] = useState(known);
  useEffect(() => {
    // Asked even when it is known: the answer may have come between the first drawing and this effect.
    let live = true;
    void askMode().then((next) => live && setIds(next));
    return () => {
      live = false;
    };
  }, []);
  return ids;
}

/** True on a hosted copy; false on a laptop, and until the answer is here. */
export function useHosted(): boolean {
  return useMode() !== undefined && preview;
}

/** The ids of the companies that run for real; empty with the switch off, and until the answer is here. */
export function useRealCompanies(): readonly string[] {
  return useMode() ?? NONE;
}

/**
 * What this build is, on the sign-in page and in the account menu. An empty line until that is known.
 * With keepRoom, a line that was drawn before that is known has the room of the longest sentence from the start.
 */
export function BuildLine({ keepRoom }: { keepRoom?: boolean }) {
  const real = useMode();
  const [early] = useState(!real);
  return <p className={`demo-line${keepRoom && early ? ' demo-line-room' : ''}${!real ? ' demo-line-empty' : ''}`}>{!real ? '\u00a0' : real.length > 0 ? REAL_LINE : preview ? PREVIEW_LINE : DEMO_LINE}</p>;
}
