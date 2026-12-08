import Link from 'next/link';

import styles from './page-bar.module.css';

/**
 * The top bar of a page that is a card on the web and a page on a phone (M69): ‹ back, to where
 * the card's Close goes, and the page's title. It is only there below 720px.
 */
export function PageBar({
  href,
  backLabel,
  title,
}: {
  readonly href: string;
  readonly backLabel: string;
  readonly title: string;
}) {
  return (
    <div className={styles.bar}>
      <Link href={href} className={styles.back} aria-label={backLabel}>
        <span aria-hidden="true">‹</span>
      </Link>
      <span className={styles.title}>{title}</span>
    </div>
  );
}
