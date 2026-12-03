'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches now, and again whenever it changes. The server has no
 * screen, so the first render and the server's HTML say `false`; the browser then corrects it.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => {
        list.removeEventListener('change', notify);
      };
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
