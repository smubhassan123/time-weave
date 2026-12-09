'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { SiyarMark } from '@/client/components/siyar-mark';
import { PREVIEW_PATH } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider, useAuthorCheck } from './author-check';
import { authorRoutes } from './author-routes';
import styles from './author-shell.module.css';
import { summarizeCheck } from './check-summary';
import { PreviewLink } from './preview-link';

const text = strings.author.shell;

interface NavItem {
  readonly href: string;
  readonly label: string;
  /** Another path the page also owns (the featured comparisons sit beside the reading paths). */
  readonly also?: string;
}

const NAV: readonly NavItem[] = [
  { href: authorRoutes.overview, label: text.nav.overview },
  { href: authorRoutes.entities, label: text.nav.entities },
  { href: authorRoutes.events, label: text.nav.events },
  { href: authorRoutes.paths, label: text.nav.paths, also: authorRoutes.featured },
  { href: authorRoutes.sources, label: text.nav.sources },
  { href: authorRoutes.passages, label: text.nav.passages },
  { href: authorRoutes.releases, label: text.nav.releases },
];

const owns = (href: string, pathname: string): boolean =>
  pathname === href || pathname.startsWith(`${href}/`);

/** The overview is only itself; every other page owns the paths below it. */
function isCurrent(item: NavItem, pathname: string): boolean {
  return item.href === authorRoutes.overview
    ? pathname === item.href
    : owns(item.href, pathname) || (item.also !== undefined && owns(item.also, pathname));
}

function CheckStatus() {
  const { check, unavailable } = useAuthorCheck();
  if (check === null) {
    return (
      <span className={styles.status} role="status">
        {unavailable ? text.check.unavailable : text.check.checking}
      </span>
    );
  }
  const summary = summarizeCheck(check);
  return (
    <span
      className={summary.tone === 'ok' ? styles.statusOk : styles.statusWarning}
      role="status"
      aria-label={text.check.label}
    >
      {summary.text}
    </span>
  );
}

/**
 * The shell of every author page (W13, W14): the dark header with the navigation, the
 * consistency status, a link to the preview, a link to the publish panel ("Publish release"), and
 * sign out, over the page. `signOut` is a server action, passed in because client code cannot
 * import the server.
 */
export function AuthorShell({
  signOut,
  children,
}: {
  readonly signOut: () => Promise<void>;
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <AuthorCheckProvider>
      <header className={styles.header}>
        <div className={styles.bar}>
          <span className={styles.brand}>
            <span className={styles.brandMark}>
              <SiyarMark />
            </span>
            {strings.appName}
          </span>
          <span className={styles.label}>{text.title}</span>
          <nav aria-label={text.navLabel} className={styles.nav}>
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item, pathname) ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={styles.actions}>
            <CheckStatus />
            <PreviewLink href={PREVIEW_PATH} className={styles.preview} />
            <Link href={authorRoutes.publish} className={styles.publish}>
              {text.publish.button}
            </Link>
            <form action={signOut}>
              <button type="submit" className={styles.signOut}>
                {text.signOut}
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className={styles.page}>{children}</div>
    </AuthorCheckProvider>
  );
}
