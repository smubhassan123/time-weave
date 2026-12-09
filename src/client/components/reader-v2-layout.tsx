import Link from 'next/link';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import { IsolatedText } from './isolated-text';
import type { LifeListItem } from './life-list';
import { LifeSwitcher } from './life-switcher';
import { publicRoutes } from './public-routes';
import { ReaderSwitchLink } from './reader-switch-link';
import styles from './reader-v2-layout.module.css';
import { ReaderV2Tools } from './reader-v2-tools';

/**
 * Where the reader is, under the site's header: Lives › the life ▾ › the event (M77). The life's
 * name opens the list of lives, and a life chosen there opens in reader v2. At the right end,
 * the reader's display settings (Aa) and Share (M80), and the way back to the current reader at
 * the same event; on a phone the row wraps.
 */
export function ReaderV2Crumbs({
  release,
  life,
  lives,
  eventTitle,
  readAs,
  currentReaderHref,
}: {
  readonly release: number;
  readonly life: Parameters<typeof LifeSwitcher>[0]['current'];
  readonly lives: readonly LifeListItem[];
  readonly eventTitle: string;
  /** The person the event is read as, for what a shared link says. */
  readonly readAs: string | null;
  readonly currentReaderHref: string;
}) {
  return (
    <nav className={styles.crumbs} aria-label={strings.person.breadcrumbLabel}>
      <Link href={publicRoutes.lives}>{strings.person.breadcrumb}</Link>
      <span aria-hidden="true">›</span>
      <LifeSwitcher release={release} current={life} lives={lives} v2 />
      <span aria-hidden="true">›</span>
      <span className={styles.here} aria-current="page">
        <IsolatedText>{eventTitle}</IsolatedText>
      </span>
      <span className={styles.tools}>
        <ReaderV2Tools eventTitle={eventTitle} readAs={readAs} />
      </span>
      <ReaderSwitchLink href={currentReaderHref} label={strings.reading.v2.back} />
    </nav>
  );
}

/**
 * Reader v2's page: the breadcrumb, then the main column (the article) beside the side column.
 * Both columns are the page's own frame, so a page turn leaves them in place while the article
 * waits for its data.
 */
export function ReaderV2Layout({
  breadcrumb,
  main,
  side,
}: {
  readonly breadcrumb: ReactNode;
  readonly main: ReactNode;
  readonly side: ReactNode;
}) {
  return (
    <div className={styles.page}>
      {breadcrumb}
      <div className={styles.columns}>
        <div className={styles.main}>{main}</div>
        <aside className={styles.side}>{side}</aside>
      </div>
    </div>
  );
}

/** The last link of the side column. */
export function ReaderV2DatesLink() {
  return (
    <Link href={publicRoutes.howDatesWork} className={styles.dates}>
      {`${strings.reading.how.method} ›`}
    </Link>
  );
}
