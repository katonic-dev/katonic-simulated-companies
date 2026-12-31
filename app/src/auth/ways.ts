// How this copy signs people in (GET /api/session/ways): the form and the demo account on a laptop, Microsoft or Google
// on a hosted copy. Asked once a page load: it is fixed when the app starts. The note of a sign-in that did not end
// well comes with the answer and is given by the server only once, so a page loaded again no longer shows it.
import { useCallback, useEffect, useState } from 'react';
import type { SignInWays } from '../../shared/types';
import { api } from '../api/client';

let asking: Promise<SignInWays> | undefined;

/** A failed ask is tried again by the next call. */
export function askWays(): Promise<SignInWays> {
  asking ??= api.get<SignInWays>('/session/ways').catch((error: unknown) => {
    asking = undefined;
    throw error;
  });
  return asking;
}

/** `ways` is undefined until the answer is here, and null when the service did not answer (`retry` asks again). */
export function useWays(): { ways: SignInWays | null | undefined; retry: () => void } {
  const [ways, setWays] = useState<SignInWays | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    askWays().then(
      (answer) => live && setWays(answer),
      () => live && setWays(null),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setWays(undefined);
    setAttempt((n) => n + 1);
  }, []);
  return { ways, retry };
}
