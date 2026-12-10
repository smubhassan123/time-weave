import Link from 'next/link';

import styles from './reader-switch-link.module.css';

/**
 * The small link between a page and its v2 (M77, M86): "Try the new reader" on the current
 * reader and "Back to the current reader" on v2, and the same for the weave. It opens the same
 * event, in the same order, or the same lives.
 */
export function ReaderSwitchLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.link}>
      {label}
    </Link>
  );
}
