'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import styles from './show-more.module.css';

/**
 * A button that reveals more rows of a list, and does so by itself when the reader scrolls it into
 * view (the page of all lives, M62, and weave v2's list of everyone's events, M94). `rows` is how
 * many are shown now: it changes after each reveal, so the button asks again while it is still in
 * view. It sits in a column that centres it.
 */
export function ShowMore({
  rows,
  onMore,
  children,
}: {
  readonly rows: number;
  readonly onMore: () => void;
  readonly children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = button.current;
    if (target === null) {
      return undefined;
    }
    // Watching again after every reveal asks again while the button is still in view.
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onMore();
      }
    });
    watcher.observe(target);
    return () => {
      watcher.disconnect();
    };
  }, [rows, onMore]);
  return (
    <button ref={button} type="button" className={styles.more} onClick={onMore}>
      {children}
    </button>
  );
}
