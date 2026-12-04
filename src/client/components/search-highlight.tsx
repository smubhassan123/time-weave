'use client';

import { useEffect } from 'react';

import { matchRanges } from '@/client/reader/highlight-matches';
import { HIGHLIGHT_PARAM, withoutParams } from '@/shared/model';

/** The name of the highlight the stylesheet draws (`::highlight(search-match)`). */
const HIGHLIGHT_NAME = 'search-match';

/**
 * A page a search result opened (`?hl=`) draws the same matches over its text (plan 10.10), and
 * Esc clears them. The browser paints them from ranges (the CSS Custom Highlight API), so the
 * text itself is never changed; a browser without that API shows the page without them. It
 * draws nothing.
 */
export function SearchHighlight() {
  useEffect(() => {
    const text = new URLSearchParams(window.location.search).get(HIGHLIGHT_PARAM);
    const main = document.querySelector('main');
    if (text === null || main === null || !('highlights' in CSS)) {
      return;
    }
    const ranges = matchRanges(main, text);
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
    ranges[0]?.startContainer.parentElement?.scrollIntoView({ block: 'center' });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        CSS.highlights.delete(HIGHLIGHT_NAME);
        window.history.replaceState(
          window.history.state,
          '',
          withoutParams(`${window.location.pathname}${window.location.search}`, [HIGHLIGHT_PARAM]),
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      CSS.highlights.delete(HIGHLIGHT_NAME);
    };
  }, []);
  return null;
}
