'use client';

import { useEffect, useRef } from 'react';

/**
 * Keeps the address bar in step with a view that changes without leaving the page: each new
 * `address` replaces the current history entry (`replaceState`), never before the first change,
 * so a link to the page opens the same view and back does not step through the changes.
 */
export function useReplaceAddress(address: string): void {
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) {
      touched.current = true;
      return;
    }
    window.history.replaceState(window.history.state, '', address);
  }, [address]);
}
