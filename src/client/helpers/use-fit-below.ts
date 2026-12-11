'use client';

import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

/**
 * Tells a scroller how much of the window is above it, as the custom property `--above` in pixels
 * (kept up to date when the window is resized), so its stylesheet can give it the height the page
 * leaves under the toolbar: weave v2's storyline and its list of everyone's events.
 */
export function useFitBelow(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      el?.style.setProperty(
        '--above',
        `${String(el.getBoundingClientRect().top + window.scrollY)}px`,
      );
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
    };
  }, [ref]);
}
