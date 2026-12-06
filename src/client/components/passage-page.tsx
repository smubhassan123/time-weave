import Link from 'next/link';
import type { ReactNode } from 'react';

import { ArabicText } from './arabic-text';
import { IsolatedText } from './isolated-text';
import styles from './passage-page.module.css';

/** The column the Quran and hadith pages are drawn in. */
export function PassagePage({ children }: { children: ReactNode }) {
  return <article className={styles.page}>{children}</article>;
}

/** Where the page is: the places above it as links, then this page. */
export function PassageCrumbs({
  label,
  above,
  current,
}: {
  label: string;
  /** A place with no page of its own (there is no list of hadith collections) has no `href`. */
  above: readonly { readonly href?: string; readonly text: string }[];
  current: string;
}) {
  return (
    <nav className={styles.crumbs} aria-label={label}>
      {above.map(({ href, text }) => (
        <span key={text}>
          {href === undefined ? text : <Link href={href}>{text}</Link>}
          <span aria-hidden="true"> › </span>
        </span>
      ))}
      <span aria-current="page">{current}</span>
    </nav>
  );
}

/** A part of a page of its own: a small heading over what it holds. */
export function PassageSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.label}>{heading}</h2>
      {children}
    </section>
  );
}

/** The top of a page of a surah, a collection, or a passage: what it is, its name, and the name in Arabic. */
export function PassageHeading({
  eyebrow,
  title,
  arabic,
}: {
  eyebrow: string;
  title: string;
  arabic: string | null;
}) {
  return (
    <header className={styles.head}>
      <span className={styles.eyebrow}>
        <IsolatedText>{eyebrow}</IsolatedText>
      </span>
      <h1 className={styles.title}>
        <IsolatedText>{title}</IsolatedText>
      </h1>
      {arabic === null ? null : (
        <span className={styles.arabic}>
          <ArabicText>{arabic}</ArabicText>
        </span>
      )}
    </header>
  );
}
