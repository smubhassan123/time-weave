import Link from 'next/link';

import { entityRoute, newEntityRoute } from '@/client/author/author-routes';
import { DeleteControl } from '@/client/author/delete-control';
import { FilteredList } from '@/client/author/filtered-list';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorArchivedEntities, listAuthorEntities } from '@/server/author';
import { entityTypeConventions } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.entity.list;

/**
 * The entities of the workspace (W14's list): each opens its editor, and a box filters them by
 * name. Below them, the archived ones, which can only be deleted for good (and are not filtered).
 */
export default async function EntitiesPage() {
  const { db } = await requireAuthorPage();
  const [entities, archived] = await Promise.all([
    listAuthorEntities(db),
    listAuthorArchivedEntities(db),
  ]);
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
        <FilteredList
          text={text}
          listClassName={styles.list}
          rows={entities.map((entity) => ({
            id: entity.id,
            names: [entity.displayName],
            row: (
              <li className={styles.row}>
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
            ),
          }))}
        />
      )}
      {archived.length > 0 && (
        <section aria-labelledby="archived-entities">
          <h2 id="archived-entities">{text.archived.heading}</h2>
          <p>{text.archived.note}</p>
          <ul className={styles.list}>
            {archived.map((entity) => (
              <li key={entity.id} className={styles.row}>
                <span className={styles.name}>{entity.displayName}</span>
                <DeleteControl entityId={entity.id} name={entity.displayName} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
