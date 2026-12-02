'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider, useAuthorCheck } from './author-check';
import { authorRoutes } from './author-routes';
import styles from './author-shell.module.css';
import { summarizeCheck } from './check-summary';
import { describePublish } from './publish-outcome';

const text = strings.author.shell;

const NAV = [
  { href: authorRoutes.overview, label: text.nav.overview },
  { href: authorRoutes.entities, label: text.nav.entities },
  { href: authorRoutes.events, label: text.nav.events },
  { href: authorRoutes.paths, label: text.nav.paths },
  { href: authorRoutes.sources, label: text.nav.sources },
  { href: authorRoutes.releases, label: text.nav.releases },
] as const;

/** The overview is only itself; every other page owns the paths below it. */
function isCurrent(href: string, pathname: string): boolean {
  return href === authorRoutes.overview
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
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

function PublishButton() {
  const [state, publish] = useApiAction(authorApi.publish);
  const pending = state.status === 'pending';
  const outcome =
    state.status !== 'done'
      ? null
      : state.result.ok
        ? describePublish(state.result.data)
        : fillTemplate(text.publish.error, { message: state.result.error.message });
  return (
    <>
      <button
        type="button"
        className={styles.publish}
        disabled={pending}
        onClick={() => {
          void publish();
        }}
      >
        {pending ? text.publish.pending : text.publish.button}
      </button>
      <p role="status" className={styles.outcome} hidden={outcome === null}>
        {outcome}
      </p>
    </>
  );
}

/**
 * The shell of every author page (W13, W14): the dark header with the navigation, the
 * consistency status, "Publish release", and sign out, over the page. `signOut` is a server
 * action, passed in because client code cannot import the server.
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
          <span className={styles.brand}>{strings.appName}</span>
          <span className={styles.label}>{text.title}</span>
          <nav aria-label={text.navLabel} className={styles.nav}>
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href, pathname) ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={styles.actions}>
            <CheckStatus />
            <PublishButton />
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
