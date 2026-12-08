'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import { BottomTabs } from './bottom-tabs';
import {
  isFullScreenRoute,
  isPreviewRoute,
  isReadingPathRoute,
  isReadingRoute,
} from './public-routes';
import styles from './public-shell.module.css';

const MAIN_ID = 'main';

/**
 * The public shell: a link past the header to the page, then header, page, footer, and the
 * bottom tab bar on narrow screens. The weave fills the window under its own toolbar, so there
 * the header and footer are left out and the page loses its width limit (M64). A life being read
 * has a bar of its own, so there the header and the tab bar are left out (M66); so are a reading
 * path's on a phone (M69). The author's preview has a bar above the page, which a page that
 * fills the window takes off its height (M70).
 */
export function PublicShell({
  header,
  footer,
  children,
}: {
  readonly header: ReactNode;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  const full = isFullScreenRoute(pathname);
  const reading = isReadingRoute(pathname);
  const path = isReadingPathRoute(pathname);
  const preview = isPreviewRoute(pathname);
  return (
    <div
      className={[
        styles.shell,
        full ? styles.full : '',
        reading ? styles.reading : '',
        path ? styles.path : '',
        preview ? styles.preview : '',
      ].join(' ')}
    >
      <a href={`#${MAIN_ID}`} className={styles.skip}>
        {strings.nav.skip}
      </a>
      {full || reading ? null : path ? <div className={styles.webOnly}>{header}</div> : header}
      <main id={MAIN_ID} className={styles.main}>
        {children}
      </main>
      {full ? null : footer}
      {reading || path ? null : <BottomTabs />}
    </div>
  );
}
