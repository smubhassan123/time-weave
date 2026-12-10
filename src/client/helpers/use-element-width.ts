'use client';

import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * The width of an element in pixels, measured once it is in the page and again whenever the
 * window is resized. Until then (and in the page the server sends) it is `initial`.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, initial: number): number {
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const measure = () => {
      setWidth(ref.current?.clientWidth ?? initial);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [ref, initial]);
  return width;
}
