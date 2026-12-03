import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './archived-link.module.css';
import { publicRoutes } from './public-routes';

const text = strings.links.archived;

/**
 * The page for an old link to a life or event the author retired with nothing to take its place
 * (plan 7.7): a short notice and the way on, never a missing page.
 */
export function ArchivedLink({ title }: { title: string }) {
  return (
    <section className={styles.archived} aria-labelledby="archived-heading">
      <h1 id="archived-heading" className={styles.heading}>
        {fillTemplate(text.title, { title })}
      </h1>
      <p className={styles.text}>{text.text}</p>
      <div className={styles.ways}>
        <Link href={publicRoutes.home}>{text.home}</Link>
        <Link href={publicRoutes.lives}>{text.lives}</Link>
      </div>
    </section>
  );
}
