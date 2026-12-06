'use client';

import Link from 'next/link';

import { DateLabel } from '@/client/components/date-label';
import { fillTemplate } from '@/shared/helpers';
import type { PersonEvent } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventRoute, newEventWithRoute } from './author-routes';
import controls from './form-controls.module.css';
import { datesOfStep } from './path-timing';
import { MISSING_KEYS, inTimeOrder } from './person-events';
import styles from './person-events-section.module.css';
import { usePathTiming } from './use-path-timing';
import type { PathTimingState } from './use-path-timing';

const text = strings.author.entity.editor.events;

/**
 * "Their events" (M51): every event the entity takes part in, in time order with the undated
 * last, each row opening that event in the event editor, and the button that adds more. Drafts
 * are listed with the rest; an archived event is named but has no editor to open.
 */
export function PersonEventsList({
  entityId,
  kind,
  events,
  timing,
}: {
  readonly entityId: string;
  /** What the entity is, in lower case: "person". */
  readonly kind: string;
  readonly events: readonly PersonEvent[];
  readonly timing: PathTimingState;
}) {
  const ready = timing.status === 'ready';
  return (
    <section aria-labelledby="events-title" className={controls.card}>
      <h2 id="events-title" className={controls.sectionTitle}>
        {strings.author.entity.editor.sections.events}
      </h2>
      {events.length === 0 ? (
        <p className={controls.note}>{text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {inTimeOrder(events, timing.timing).map((event) => {
            const dates = datesOfStep(timing.timing, { eventId: event.eventId, endpoint: null });
            const missing = MISSING_KEYS.filter((key) => event.missing[key]);
            return (
              <li key={event.eventId} className={styles.row}>
                <span className={styles.title}>
                  {event.archived ? (
                    event.title
                  ) : (
                    <Link href={eventRoute(event.eventId)}>{event.title}</Link>
                  )}
                </span>
                <span className={styles.meta}>
                  {dates === null ? (
                    ready && <span>{text.noDate}</span>
                  ) : (
                    <DateLabel ah={dates.ah} ce={dates.ce} />
                  )}
                  <span>{event.roles.join(', ')}</span>
                  {event.readiness === 'draft' && <span>{text.draft}</span>}
                  {event.archived && <span>{text.archived}</span>}
                </span>
                {event.headlines.length > 0 && (
                  <span className={styles.headline}>{event.headlines.join(' · ')}</span>
                )}
                {missing.length > 0 && (
                  <span className={styles.missing}>
                    {missing.map((key) => text.missing[key]).join(' · ')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {(timing.status === 'validation' || timing.status === 'contradiction') && (
        <p className={controls.note}>{text.noDates}</p>
      )}
      <div className={controls.actions}>
        <Link href={newEventWithRoute(entityId)} className={styles.add}>
          {text.add}
        </Link>
        <span className={controls.note}>{fillTemplate(text.addNote, { kind })}</span>
      </div>
    </section>
  );
}

/** The section as the editor shows it: the dates are read again whenever the latest check changes. */
export function PersonEventsSection(props: {
  readonly entityId: string;
  readonly kind: string;
  readonly events: readonly PersonEvent[];
  /** The latest workspace check; a new one means the events may have new dates. */
  readonly check: unknown;
}) {
  const timing = usePathTiming(props.check);
  return <PersonEventsList {...props} timing={timing} />;
}
