import styles from './siyar-mark.module.css';

/**
 * The logo (M76, option 01 "Shared moment"): three life threads meet at one gilt dot. It sits
 * before the name "Siyar", which says it in words, so it is hidden from readers of the page. The
 * page that places it sets the size (`--mark-size`).
 */
export function SiyarMark() {
  return (
    <svg viewBox="0 0 96 96" className={styles.mark} aria-hidden="true">
      <path d="M6 22 C30 22 34 48 48 48 C62 48 66 22 90 22" className={styles.thread1} />
      <path d="M6 48 H90" className={styles.thread2} />
      <path d="M6 74 C30 74 34 48 48 48 C62 48 66 74 90 74" className={styles.thread3} />
      <circle cx="48" cy="48" r="7" className={styles.dot} />
    </svg>
  );
}
