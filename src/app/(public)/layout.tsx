import type { ReactNode } from 'react';

import { BottomTabs } from '@/client/components/bottom-tabs';
import { SiteFooter } from '@/client/components/site-footer';
import { SiteHeader } from '@/client/components/site-header';

import styles from './layout.module.css';

/** The public shell: header, page, footer, and the bottom tab bar on narrow screens. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <SiteHeader />
      <main className={styles.main}>{children}</main>
      <SiteFooter />
      <BottomTabs />
    </div>
  );
}
