import Link from 'next/link';

import {
  featuredRoute,
  newFeaturedRoute,
  newPathRoute,
  pathRoute,
} from '@/client/author/author-routes';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorPaths } from '@/server/author';
import { plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.path.list;

/** The reading paths and the featured comparisons of the workspace: each opens its editor. */
export default async function PathsPage() {
  const { db } = await requireAuthorPage();
  const { paths, comparisons } = await listAuthorPaths(db);
  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{text.heading}</h1>
        <div className={styles.actions}>
          <Link href={newPathRoute} className={styles.button}>
            {text.newPath}
          </Link>
        </div>
      </header>
      <p className={styles.intro}>{text.intro}</p>
      {paths.length === 0 ? (
        <p>{text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {paths.map((path) => (
            <li key={path.id} className={styles.row}>
              <Link href={pathRoute(path.id)} className={styles.name}>
                {path.title}
              </Link>
              <span className={styles.meta}>
                {plural(path.steps, text.steps)}
                <span className={path.readiness === 'ready' ? styles.badgeReady : styles.badge}>
                  {text[path.readiness]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <header className={styles.header}>
        <h2 className={styles.subtitle}>{text.comparisonsHeading}</h2>
        <div className={styles.actions}>
          <Link href={newFeaturedRoute} className={styles.button}>
            {text.newComparison}
          </Link>
        </div>
      </header>
      <p className={styles.intro}>{text.comparisonsIntro}</p>
      {comparisons.length === 0 ? (
        <p>{text.comparisonsEmpty}</p>
      ) : (
        <ul className={styles.list}>
          {comparisons.map((comparison) => (
            <li key={comparison.id} className={styles.row}>
              <Link href={featuredRoute(comparison.id)} className={styles.name}>
                {comparison.title}
              </Link>
              <span className={styles.meta}>
                {plural(comparison.lives, text.lives)}
                <span
                  className={comparison.readiness === 'ready' ? styles.badgeReady : styles.badge}
                >
                  {text[comparison.readiness]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
