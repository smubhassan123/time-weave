import Link from 'next/link';

import { newSourceRoute, sourceRoute } from '@/client/author/author-routes';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorSources } from '@/server/author';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.source;

/** The sources of the workspace: each opens its editor. */
export default async function SourcesPage() {
  const { db } = await requireAuthorPage();
  const sources = await listAuthorSources(db);
  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{text.list.heading}</h1>
        <div className={styles.actions}>
          <Link href={newSourceRoute} className={styles.button}>
            {text.list.newSource}
          </Link>
        </div>
      </header>
      <p className={styles.intro}>{text.list.intro}</p>
      {sources.length === 0 ? (
        <p>{text.list.empty}</p>
      ) : (
        <ul className={styles.list}>
          {sources.map((source) => (
            <li key={source.id} className={styles.row}>
              <Link href={sourceRoute(source.id)} className={styles.name}>
                {source.title}
              </Link>
              <span className={styles.meta}>
                {[text.kinds[source.kind], source.author]
                  .filter((part) => part !== null)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
