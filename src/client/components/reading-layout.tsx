import type { ReactNode } from 'react';

import styles from './reading-layout.module.css';

/**
 * The page of a life or a reading path being read: the areas the chrome (bar and contents rail)
 * and the article (the article, the aside, and the rest) draw themselves into.
 */
export function ReadingLayout({ children }: { children: ReactNode }) {
  return <div className={styles.reading}>{children}</div>;
}

/** What a page of reading says when there is nothing to read in it. */
export function NothingToRead({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}
