'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import styles from './bottom-tabs.module.css';
import { DisplaySettingsSheet } from './display-settings-button';
import { isMoreRoute, publicRoutes } from './public-routes';
import { Sheet } from './sheet';
import { WeavePath } from './weave-icon';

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
    icon: <WeavePath />,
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

/** The More tab: three dots, which stay legible when the current tab fills its icon. */
const MORE_ICON = (
  <>
    <circle cx="4.5" cy="11" r="1.75" />
    <circle cx="11" cy="11" r="1.75" />
    <circle cx="17.5" cy="11" r="1.75" />
  </>
);

/**
 * What the More tab's sheet lists, in order (M103). A row with an `href` is a link; the one
 * without opens the display settings sheet. The older reader and older weave are not listed.
 */
export const MORE_ITEMS: { href?: string; label: string; icon: ReactNode }[] = [
  {
    href: publicRoutes.quran,
    label: strings.nav.quran,
    icon: <path d="M5 3 H16 C17 3 18 4 18 5 V19 H6 C5.4 19 5 18.6 5 18 Z M5 16 H18 M9 7 H14" />,
  },
  {
    href: publicRoutes.hadith,
    label: strings.nav.hadith,
    icon: <path d="M4 4 H18 V9 H4 Z M4 13 H18 V18 H4 Z" />,
  },
  {
    href: publicRoutes.howDatesWork,
    label: strings.nav.howDatesWork,
    icon: <path d="M4 5 H18 V19 H4 Z M4 9 H18 M8 3 V6 M14 3 V6" />,
  },
  {
    href: publicRoutes.sourcesAndMethod,
    label: strings.footer.sourcesAndMethod,
    icon: <path d="M6 3 H14 L18 7 V19 H6 Z M14 3 V7 H18 M9 11 H15 M9 15 H15" />,
  },
  {
    href: publicRoutes.privacy,
    label: strings.footer.privacy,
    icon: <path d="M11 3 L18 6 V11 C18 15 15 18 11 19 C7 18 4 15 4 11 V6 Z" />,
  },
  {
    label: strings.footer.displaySettings,
    icon: (
      <>
        <path d="M4 7 H18 M4 15 H18" />
        <circle cx="8" cy="7" r="2" />
        <circle cx="14" cy="15" r="2" />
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

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className={styles.icon}>
      {children}
    </svg>
  );
}

/** Narrow screens: the main navigation as a fixed bar at the bottom (M1), and More for the rest (M103). */
export function BottomTabs() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <>
      <nav aria-label={strings.nav.label} className={styles.tabs}>
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={styles.tab}
            aria-current={isCurrent(pathname, tab.href) ? 'page' : undefined}
          >
            <Icon>{tab.icon}</Icon>
            {tab.label}
          </Link>
        ))}
        <button
          type="button"
          className={styles.tab}
          aria-haspopup="dialog"
          aria-current={isMoreRoute(pathname) ? 'page' : undefined}
          onClick={() => {
            setMoreOpen(true);
          }}
        >
          <Icon>{MORE_ICON}</Icon>
          {strings.nav.more}
        </button>
      </nav>
      <Sheet
        open={moreOpen}
        onClose={() => {
          setMoreOpen(false);
        }}
        title={strings.nav.more}
      >
        <ul className={styles.rows}>
          {MORE_ITEMS.map((item) => (
            <li key={item.label}>
              {item.href === undefined ? (
                <button
                  type="button"
                  className={styles.row}
                  onClick={() => {
                    setMoreOpen(false);
                    setSettingsOpen(true);
                  }}
                >
                  <Icon>{item.icon}</Icon>
                  <span className={styles.rowLabel}>{item.label}</span>
                  <span aria-hidden="true">›</span>
                </button>
              ) : (
                <Link
                  href={item.href}
                  className={styles.row}
                  onClick={() => {
                    setMoreOpen(false);
                  }}
                >
                  <Icon>{item.icon}</Icon>
                  <span className={styles.rowLabel}>{item.label}</span>
                  <span aria-hidden="true">›</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
      {settingsOpen ? (
        <DisplaySettingsSheet
          open
          onClose={() => {
            setSettingsOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
