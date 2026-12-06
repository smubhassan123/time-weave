'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import { BottomTabs } from './bottom-tabs';
import { isFullScreenRoute } from './public-routes';
import styles from './public-shell.module.css';

const MAIN_ID = 'main';

/**
 * The public shell: a link past the header to the page, then header, page, footer, and the
 * bottom tab bar on narrow screens. The weave fills the window under its own toolbar, so there
 * the header and footer are left out and the page loses its width limit (M64).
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
  const full = isFullScreenRoute(usePathname());
  return (
    <div className={[styles.shell, full ? styles.full : ''].join(' ')}>
      <a href={`#${MAIN_ID}`} className={styles.skip}>
        {strings.nav.skip}
      </a>
      {full ? null : header}
      <main id={MAIN_ID} className={styles.main}>
        {children}
      </main>
      {full ? null : footer}
      <BottomTabs />
    </div>
  );
}
