'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import styles from './bottom-tabs.module.css';
import { publicRoutes } from './public-routes';

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: publicRoutes.home,
    label: strings.nav.home,
    icon: <path d="M3 10 L11 3 L19 10 V19 H3 Z" />,
  },
  {
    href: publicRoutes.lives,
    label: strings.nav.read,
    icon: (
      <path d="M3 4 H9 C10 4 11 5 11 6 V19 C11 18 10 17 9 17 H3 Z M19 4 H13 C12 4 11 5 11 6 V19 C11 18 12 17 13 17 H19 Z" />
    ),
  },
  {
    href: publicRoutes.weaves,
    label: strings.nav.weave,
    icon: (
      <path d="M7 2 C 7 8, 10 10, 10 11 C 10 12, 7 14, 7 20 M15 2 C 15 8, 12 10, 12 11 C 12 12, 15 14, 15 20" />
    ),
  },
  {
    href: publicRoutes.search,
    label: strings.nav.search,
    icon: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="M14.5 14.5 L19 19" />
      </>
    ),
  },
];

function isCurrent(pathname: string | null, href: string): boolean {
  if (pathname === null) {
    return false;
  }
  return href === publicRoutes.home
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

/** Narrow screens: the main navigation as a fixed bar at the bottom (M1). */
export function BottomTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label={strings.nav.label} className={styles.tabs}>
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={styles.tab}
          aria-current={isCurrent(pathname, tab.href) ? 'page' : undefined}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 22 22"
            aria-hidden="true"
            className={styles.icon}
          >
            {tab.icon}
          </svg>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
