import type { ReactNode } from 'react';

import { BottomTabs } from '@/client/components/bottom-tabs';
import { SiteFooter } from '@/client/components/site-footer';
import { SiteHeader } from '@/client/components/site-header';
import { strings } from '@/shared/strings';

import styles from './layout.module.css';

const MAIN_ID = 'main';

/**
 * The public shell: a link past the header to the page, then header, page, footer, and the
 * bottom tab bar on narrow screens.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <a href={`#${MAIN_ID}`} className={styles.skip}>
        {strings.nav.skip}
      </a>
      <SiteHeader />
      <main id={MAIN_ID} className={styles.main}>
        {children}
      </main>
      <SiteFooter />
      <BottomTabs />
    </div>
  );
}
