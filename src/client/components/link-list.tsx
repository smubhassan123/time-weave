import Link from 'next/link';

import styles from './link-list.module.css';

export interface LinkListItem {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  /** What is behind the link, such as "4 lives" or "11 events". */
  readonly meta: string;
}

/** A titled list of links with a short note each (the weaves and tellings of W1). */
export function LinkList({ heading, items }: { heading: string; items: readonly LinkListItem[] }) {
  return (
    <section className={styles.list}>
      <h2 className={styles.heading}>{heading}</h2>
      <ul className={styles.items}>
        {items.map((item) => (
          <li key={item.id} className={styles.item}>
            <Link href={item.href} className={styles.link}>
              <span className={styles.title}>{item.title}</span>
              <span className={styles.meta}>{item.meta} ›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
