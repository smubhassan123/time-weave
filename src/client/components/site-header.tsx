import Link from 'next/link';

import { strings } from '@/shared/strings';

import { publicRoutes } from './public-routes';
import styles from './site-header.module.css';

export function Logo() {
  return (
    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true" className={styles.mark}>
      <path d="M1 5 H25 M1 15 H25" className={styles.markRule} />
      <path d="M13 5 V15" className={styles.markStitch} />
      <circle cx="13" cy="5" r="3" className={styles.markDotFirst} />
      <circle cx="13" cy="15" r="3" className={styles.markDotSecond} />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={styles.searchIcon}
    >
      <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11 L15 15" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Web: logo, links, and the search field in one row. Narrow screens show only the logo row;
 * the links are the bottom tab bar (BottomTabs).
 */
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link href={publicRoutes.home} className={styles.logo}>
        <Logo />
        <span className={styles.name}>{strings.appName}</span>
      </Link>
      <nav aria-label={strings.nav.label} className={styles.links}>
        <Link href={publicRoutes.lives}>{strings.nav.lives}</Link>
        <Link href={publicRoutes.weaves}>{strings.nav.weaves}</Link>
        <Link href={publicRoutes.quran}>{strings.nav.quran}</Link>
        <Link href={publicRoutes.howDatesWork}>{strings.nav.howDatesWork}</Link>
        <form action={publicRoutes.search} role="search" className={styles.search}>
          <label>
            <span className="visually-hidden">{strings.nav.search}</span>
            <SearchIcon />
            <input
              type="search"
              name="q"
              placeholder={strings.nav.searchPlaceholder}
              className={styles.searchInput}
            />
          </label>
        </form>
      </nav>
    </header>
  );
}
