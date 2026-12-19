import Link from 'next/link';

import styles from './reader-switch-link.module.css';

/**
 * The small link between a page and its v2 (M77, M86): "Open the older reader" on v2, the
 * default, and "Open the new reader" on the older reader, and the same for the weave. It opens
 * the same event, in the same order, or the same lives.
 */
export function ReaderSwitchLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.link}>
      {label}
    </Link>
  );
}
