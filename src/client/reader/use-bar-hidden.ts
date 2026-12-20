'use client';

import { useEffect, useState } from 'react';

import { barHiddenAfterScroll } from '@/shared/helpers';

/**
 * Whether a bar fixed to the screen's edge is out of sight while the page is read: it slides away
 * on a scroll down and comes back on a scroll up, at the end of the page, and on a short page.
 * The rule is `barHiddenAfterScroll`; this reads the window and keeps its answer.
 */
export function useBarHidden(): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const top = Math.max(0, window.scrollY);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const moved = top - last;
      last = top;
      setHidden((was) => barHiddenAfterScroll(was, moved, { top, max }));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return hidden;
}
