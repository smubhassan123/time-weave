import type { ReadingEvent } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './reader-v2-article.module.css';
import {
  EventChips,
  EventHero,
  EventStory,
  PartSection,
  Passages,
  SourcesSection,
  Turns,
  partHasText,
  sourcesOf,
} from './reading-article';
import type { ReadingTurns } from './reading-article';
import { SearchHighlight } from './search-highlight';

/**
 * The main column of reader v2 (M77), top to bottom: the title plate, the chips, their part (quiet),
 * the event's story, the passages as cards, and ‹ Previous / Next ›. It pieces together the
 * parts of the current reader's article, so the two read the same; what the board drops (the
 * eyebrow, the Arabic title, how we know when, the order against neighbours, the cast) is not here.
 */
export function ReaderV2Article({
  reading,
  turns,
}: {
  readonly reading: ReadingEvent;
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
        {/* Read as (M79) goes at the right end of this row. */}
        <div className={styles.chips}>
          <EventChips reading={reading} />
        </div>
        {written.map((part, index) => (
          <PartSection key={`${part.role}-${String(index)}`} part={part} index={index} quiet />
        ))}
        {event.bodyHtml === null ? null : <EventStory html={event.bodyHtml} />}
        <Passages release={reading.release} passages={event.passages} cards />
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
