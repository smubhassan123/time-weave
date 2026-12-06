import Link from 'next/link';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import { publicRoutes } from './public-routes';
import styles from './status-page.module.css';

export interface StatusPageProps {
  readonly title: string;
  readonly text: string;
  /** What the reader can do about it besides the links, such as "Try again". */
  readonly children?: ReactNode;
  /** The ways on; by default the pages every error page leads to. */
  readonly ways?: readonly { readonly label: string; readonly href: string }[];
}

/** The ways out of a page with nothing to read: the start, every life, and search. */
export const recoveryWays = [
  { label: strings.statusPages.links.home, href: publicRoutes.home },
  { label: strings.statusPages.links.lives, href: publicRoutes.lives },
  { label: strings.statusPages.links.search, href: publicRoutes.search },
] as const;

/**
 * A page that says one thing and leads on: a retired link (plan 7.7), a link that leads nowhere,
 * or a page that broke. It sits in the public shell, so the header and footer stay around it.
 */
export function StatusPage({ title, text, children, ways = recoveryWays }: StatusPageProps) {
  return (
    <section className={styles.page} aria-labelledby="status-heading">
      <h1 id="status-heading" className={styles.heading}>
        {title}
      </h1>
      <p className={styles.text}>{text}</p>
      <div className={styles.ways}>
        {children}
        {ways.map((way) => (
          <Link key={way.href} href={way.href}>
            {way.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
