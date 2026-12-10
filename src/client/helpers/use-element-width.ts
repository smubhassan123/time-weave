'use client';

import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * The width of an element in pixels, measured once it is in the page and again whenever the
 * window is resized or the element changes size. Until then (and in the page the server sends) it
 * is `initial`.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, initial: number): number {
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const measure = () => {
      setWidth(ref.current?.clientWidth ?? initial);
    };
    measure();
    window.addEventListener('resize', measure);
    // A browser tells of a change a window resize does not cause, such as a pane taking room.
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (ref.current !== null) {
      watcher?.observe(ref.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      watcher?.disconnect();
    };
  }, [ref, initial]);
  return width;
}
