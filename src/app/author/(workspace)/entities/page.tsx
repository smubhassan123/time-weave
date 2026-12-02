import Link from 'next/link';

import { entityRoute, newEntityRoute } from '@/client/author/author-routes';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorEntities } from '@/server/author';
import { entityTypeConventions } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.entity.list;

/** The entities of the workspace (W14's list): each opens its editor. */
export default async function EntitiesPage() {
  const { db } = await requireAuthorPage();
  const entities = await listAuthorEntities(db);
  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{text.heading}</h1>
        <div className={styles.actions}>
          <Link href={newEntityRoute('person')} className={styles.button}>
            {text.newPerson}
          </Link>
          <Link href={newEntityRoute('polity')} className={styles.button}>
            {text.newPolity}
          </Link>
          <Link href={newEntityRoute('group')} className={styles.button}>
            {text.newGroup}
          </Link>
        </div>
      </header>
      {entities.length === 0 ? (
        <p>{text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {entities.map((entity) => (
            <li key={entity.id} className={styles.row}>
              <Link href={entityRoute(entity.id)} className={styles.name}>
                {entity.displayName}
              </Link>
              <span className={styles.meta}>
                {entityTypeConventions[entity.entityType].label}
                <span className={entity.readiness === 'ready' ? styles.badgeReady : styles.badge}>
                  {text[entity.readiness]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
