import Link from 'next/link';

import { eventRoute, newEventRoute } from '@/client/author/author-routes';
import { FilteredList } from '@/client/author/filtered-list';
import { ArabicText } from '@/client/components/arabic-text';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorEvents } from '@/server/author';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.event.list;

/** The events of the workspace (W13's list): each opens its editor, and a box filters them by title. */
export default async function EventsPage() {
  const { db } = await requireAuthorPage();
  const events = await listAuthorEvents(db);
  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{text.heading}</h1>
        <div className={styles.actions}>
          <Link href={newEventRoute} className={styles.button}>
            {text.newEvent}
          </Link>
        </div>
      </header>
      {events.length === 0 ? (
        <p>{text.empty}</p>
      ) : (
        <FilteredList
          text={text}
          listClassName={styles.list}
          rows={events.map((event) => ({
            id: event.id,
            names: [event.title, event.titleAr ?? ''],
            row: (
              <li className={styles.row}>
                <Link href={eventRoute(event.id)} className={styles.name}>
                  {event.title}
                  {event.titleAr !== null && (
                    <>
                      {' · '}
                      <ArabicText>{event.titleAr}</ArabicText>
                    </>
                  )}
                </Link>
                <span className={styles.meta}>
                  {text.kinds[event.kind]}
                  <span className={event.readiness === 'ready' ? styles.badgeReady : styles.badge}>
                    {text[event.readiness]}
                  </span>
                </span>
              </li>
            ),
          }))}
        />
      )}
    </main>
  );
}
