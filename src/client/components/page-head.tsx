import styles from './page-head.module.css';

/** The top of a plain public page: its one h1 and a line saying what the page is. */
export function PageHead({ title, intro }: { title: string; intro: string }) {
  return (
    <header className={styles.head}>
      <h1 className={styles.heading}>{title}</h1>
      <p className={styles.intro}>{intro}</p>
    </header>
  );
}
