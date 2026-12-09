import Link from 'next/link';

import type { ReadingEvent } from '@/shared/model';
import { strings } from '@/shared/strings';

import { PersonName } from './person-name';
import { readAsHref } from './read-as';
import type { EventPlace } from './read-as';
import styles from './reader-v2-article.module.css';
import {
  Documents,
  EventChips,
  EventHero,
  EventStory,
  PartSection,
  Passages,
  SourcesSection,
  Turns,
  Within,
  partHasText,
  sourcesOf,
} from './reading-article';
import type { ReadingTurns } from './reading-article';
import { SearchHighlight } from './search-highlight';

/**
 * "Read as" at the right end of the chips (M79): a pill that opens the lives with a part to read,
 * the life being read first. It is a plain `details` of links, so it works without script, and
 * it is left out when no one but the life being read has anything to read.
 */
function ReadAs({ reading, place }: { reading: ReadingEvent; place: EventPlace }) {
  const options = reading.readAsText;
  if (options.length < 2) {
    return null;
  }
  const words = strings.reading.readAs;
  const current = reading.perspective;
  return (
    <div className={styles.readAs}>
      <span className={styles.readAsLead}>{words.lead}</span>
      <details className={styles.menu}>
        <summary className={styles.pill}>
          {current === null ? strings.reading.v2.readAs.choose : <PersonName entity={current} />}
          <span aria-hidden="true" className={styles.caret}>
            ▾
          </span>
        </summary>
        <ul className={styles.options} aria-label={words.label}>
          {options.map((entity) => (
            <li key={entity.id}>
              <Link
                href={readAsHref(place, reading.event.id, entity.id)}
                className={styles.option}
                {...(entity.id === current?.id ? { 'aria-current': 'true' as const } : {})}
              >
                <PersonName entity={entity} />
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/**
 * The main column of reader v2 (M77), top to bottom: the title plate, the chips, their part (quiet),
 * the event's story, the events within it, the passages as cards, its PDF documents, and
 * ‹ Previous / Next ›. It pieces together the
 * parts of the current reader's article, so the two read the same; what the board drops (the
 * eyebrow, the Arabic title, how we know when, the order against neighbours, the cast) is not here.
 */
export function ReaderV2Article({
  reading,
  place,
  turns,
}: {
  readonly reading: ReadingEvent;
  readonly place: EventPlace;
  readonly turns: ReadingTurns;
}) {
  const { event } = reading;
  // A part with neither a headline nor an account is left out, not shown as a lone role.
  const written = reading.parts.filter(partHasText);
  return (
    <>
      <SearchHighlight />
      <article className={styles.article}>
        <EventHero reading={reading} plate />
        <div className={styles.chips}>
          <EventChips reading={reading} />
          <ReadAs reading={reading} place={place} />
        </div>
        {written.map((part, index) => (
          <PartSection key={`${part.role}-${String(index)}`} part={part} index={index} quiet />
        ))}
        {event.bodyHtml === null ? null : <EventStory html={event.bodyHtml} />}
        <Within reading={reading} place={place} />
        <Passages release={reading.release} passages={event.passages} cards />
        <Documents reading={reading} />
        <Turns turns={turns} plain />
      </article>
    </>
  );
}

/** The side column's sources: those of their part, then of the event, each only when it has any. */
export function ReaderV2Sources({ reading }: { readonly reading: ReadingEvent }) {
  const sources = sourcesOf(reading);
  return (
    <>
      <SourcesSection heading={strings.reading.sources.part} sources={sources.part} />
      <SourcesSection
        heading={strings.reading.sources.event}
        sources={sources.event}
        notAnchored={sources.notAnchored}
      />
    </>
  );
}
