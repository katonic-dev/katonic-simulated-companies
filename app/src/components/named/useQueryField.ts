// Builder C1 (used by C1's Companies and C2's Templates). A search field whose text also lives in the address (?q=).
// The field is the only source while the visitor types: the address follows it a moment later (the router updates
// in a transition), so a q that is only an older value the field itself wrote never overwrites what was typed since.
// A q the field did not write (a link, Back, a typed address) does replace the text.
import { useEffect, useRef, useState } from 'react';

/**
 * The query of the address as it is now. The router changes the address at once and draws the page a moment later
 * (in a transition), so the query a page was last drawn with can be one change behind. A control that changes one
 * part of the query starts from this, and so keeps what another control changed a moment before.
 */
export const liveParams = (): URLSearchParams => new URLSearchParams(window.location.search);

export function useQueryField(q: string, write: (value: string) => void): [string, (value: string) => void] {
  const [text, setText] = useState(q);
  // The values the field wrote that the address has not caught up with yet, oldest first.
  const pending = useRef<string[]>([]);
  useEffect(() => {
    const at = pending.current.indexOf(q);
    if (at >= 0) {
      pending.current.splice(0, at + 1);
      return;
    }
    pending.current = [];
    setText(q);
  }, [q]);
  const change = (value: string) => {
    setText(value);
    // Writing the value the address already holds changes nothing there, so nothing is waited for.
    if (value === q && pending.current.length === 0) return write(value);
    pending.current.push(value);
    write(value);
  };
  return [text, change];
}
