'use client';

import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';
import { eventRoute } from './author-routes';
import controls from './form-controls.module.css';
import type { SimilarEvent } from './similar-events';

const text = strings.author.event.editor.similar;
const stateText = strings.author.event.list;

/**
 * "Is this already here?" (W6t): the events that look like the one being entered, shown first so
 * that a shared event stays one event. The author opens the existing one or says this is a
 * different event; nothing is merged for them.
 */
export function SimilarEventsCard({
  similar,
  onDismiss,
}: {
  readonly similar: readonly SimilarEvent[];
  readonly onDismiss: (eventId: string) => void;
}) {
  if (similar.length === 0) {
    return null;
  }
  return (
    <section className={styles.card} aria-labelledby="similar-title">
      <h3 id="similar-title" className={styles.title}>
        {text.heading}
      </h3>
      {similar.map((event) => (
        <div key={event.id} className={styles.duplicate}>
          <p className={styles.body}>
            {fillTemplate(event.sharesParticipants ? text.bodyShared : text.body, {
              title: event.title,
              state: stateText[event.readiness].toLowerCase(),
            })}
          </p>
          <div className={controls.actions}>
            <Link href={eventRoute(event.id)} className={styles.linkButton}>
              {text.open}
            </Link>
            <button
              type="button"
              className={controls.pillButton}
              onClick={() => {
                onDismiss(event.id);
              }}
            >
              {text.different}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
