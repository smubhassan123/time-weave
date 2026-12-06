import type { ReactNode } from 'react';

import { PublicShell } from '@/client/components/public-shell';
import { SiteFooter } from '@/client/components/site-footer';
import { SiteHeader } from '@/client/components/site-header';

/** The public pages' shell: header, page, footer, and the tab bar (see `PublicShell`). */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <PublicShell header={<SiteHeader />} footer={<SiteFooter />}>
      {children}
    </PublicShell>
  );
}
