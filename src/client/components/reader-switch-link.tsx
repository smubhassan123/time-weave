import Link from 'next/link';

import styles from './reader-switch-link.module.css';

/**
 * The small link between the two readers of a life (M77): "Try the new reader" on the current
 * one, "Back to the current reader" on v2. It opens the same event, in the same order.
 */
export function ReaderSwitchLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.link}>
      {label}
    </Link>
  );
}
