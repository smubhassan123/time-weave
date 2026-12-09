'use client';

import Link from 'next/link';
import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { Composition, ParticipantsPage } from '@/shared/model';
import { strings } from '@/shared/strings';

import { CAST_SHOWN, EventCast } from './event-cast';
import { LifeGlyph } from './life-glyph';
import { PersonName } from './person-name';
import type { EventPlace } from './read-as';
import styles from './reader-v2-people.module.css';
import { Sheet } from './sheet';

export interface ReaderV2PeopleProps {
  readonly place: EventPlace;
  readonly event: { readonly id: string; readonly title: string };
  /** The entity the page is read as, whose part is shown apart and so is not in the list. */
  readonly exclude: string | null;
  readonly composition: Composition;
  /** The first page of the others, as the server read it. */
  readonly participants: ParticipantsPage;
}

/**
 * "People in this event" in reader v2's side column (M79): the first few of the others, each
 * with the avatar of their kind of life, their name and their part, and "All N people ›" to
 * open everyone in a sheet, grouped by part. The column stays as short whatever the number.
 */
export function ReaderV2People({
  place,
  event,
  exclude,
  composition,
  participants,
}: ReaderV2PeopleProps) {
  const [open, setOpen] = useState(false);
  const text = strings.reading.v2.people;
  const everyone = composition.people + composition.groups;
  const entities = new Map(participants.entities.map((entity) => [entity.id, entity]));
  const rows = participants.items.slice(0, CAST_SHOWN).flatMap((item, index) => {
    const entity = entities.get(item.entityId);
    return entity === undefined ? [] : [{ item, entity, index }];
  });
  if (rows.length === 0) {
    return null;
  }
  return (
    <section className={styles.people} aria-label={text.heading}>
      <h2 className={styles.heading}>{text.heading}</h2>
      <ul className={styles.list}>
        {rows.map(({ item, entity, index }) => (
          <li key={`${item.entityId}-${item.role}-${String(index)}`} className={styles.person}>
            <Link href={hrefs.entity(place.release, entity.id)} className={styles.name}>
              <span className={styles.avatar}>
                <LifeGlyph
                  id={entity.id}
                  entityType={entity.type}
                  honorificKey={entity.honorificKey}
                />
              </span>
              <PersonName entity={entity} />
            </Link>
            <span className={styles.part}>{item.roleLabel}</span>
          </li>
        ))}
      </ul>
      {everyone > CAST_SHOWN ? (
        <>
          <button
            type="button"
            className={styles.all}
            onClick={() => {
              setOpen(true);
            }}
          >
            {fillTemplate(text.all, { count: everyone })}
            <span aria-hidden="true"> ›</span>
          </button>
          <Sheet
            open={open}
            onClose={() => {
              setOpen(false);
            }}
            title={text.heading}
            tall
          >
            <EventCast
              place={place}
              event={event}
              mode="sheet"
              exclude={exclude}
              weaveWith={null}
              life={null}
              composition={composition}
              initial={participants}
            />
          </Sheet>
        </>
      ) : null}
    </section>
  );
}
