import type { ReactNode } from 'react';

import styles from './page-columns.module.css';

/**
 * A page of two columns under its head (reader v2, M77; weave v2's landing, M85): the main column
 * beside the side column, which follows it on a phone. Both columns are the page's own frame, so
 * the page can stream into them.
 */
export function PageColumns({
  head,
  main,
  side,
}: {
  readonly head: ReactNode;
  readonly main: ReactNode;
  readonly side: ReactNode;
}) {
  return (
    <div className={styles.page}>
      {head}
      <div className={styles.columns}>
        <div className={styles.main}>{main}</div>
        <aside className={styles.side}>{side}</aside>
      </div>
    </div>
  );
}
