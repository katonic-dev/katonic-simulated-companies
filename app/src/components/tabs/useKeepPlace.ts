// Builder A2. A change of the query on the same page (setParams with replace: the view toggle and the reset of
// Look inside, a choice on Connect) is a change in place, not a new page. The app's navigation effect (App.tsx)
// skips a new query on the same path; this also puts the scroll position and the focus back where the user was
// should a re-render have moved them.
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export function useKeepPlace(): () => void {
  const location = useLocation();
  const saved = useRef<{ el: Element | null; x: number; y: number } | null>(null);
  useEffect(() => {
    const s = saved.current;
    if (!s) return;
    saved.current = null;
    const put = () => {
      window.scrollTo(s.x, s.y);
      if (s.el instanceof HTMLElement && s.el !== document.body && document.contains(s.el) && document.activeElement !== s.el) s.el.focus({ preventScroll: true });
    };
    const t = setTimeout(put, 0);
    return () => clearTimeout(t);
  }, [location]);
  return () => {
    saved.current = { el: document.activeElement, x: window.scrollX, y: window.scrollY };
  };
}
