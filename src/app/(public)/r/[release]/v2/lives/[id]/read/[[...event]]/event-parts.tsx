import { notFound } from 'next/navigation';

import type { EventPlace } from '@/client/components/read-as';
import { ReaderV2Article, ReaderV2Sources } from '@/client/components/reader-v2-article';
import { ReaderV2People } from '@/client/components/reader-v2-people';
import type { ReadingTurns } from '@/client/components/reading-article';
import type { ReadingEvent } from '@/shared/model';

/**
 * The parts of reader v2's page that wait for the event itself (M77). The page holds one promise
 * of the reading and gives it to both, so the event is read once; each is drawn when it arrives,
 * inside the `Suspense` boundary the page puts around it.
 */
type Reading = Promise<ReadingEvent | null>;

async function opened(reading: Reading): Promise<ReadingEvent> {
  const event = await reading;
  if (event === null) {
    notFound();
  }
  return event;
}

/** The main column: the event's title plate, chips, part, story, what is within it, passages, documents, and the page turns. */
export async function EventArticle({
  reading,
  place,
  turns,
}: {
  reading: Reading;
  place: EventPlace;
  turns: ReadingTurns;
}) {
  return <ReaderV2Article reading={await opened(reading)} place={place} turns={turns} />;
}

/** The side column's people in the event: the first few, and everyone in a sheet. */
export async function EventPeople({ reading, place }: { reading: Reading; place: EventPlace }) {
  const { event, perspective, composition, participants } = await opened(reading);
  return (
    <ReaderV2People
      place={place}
      event={{ id: event.id, title: event.title }}
      exclude={perspective?.id ?? null}
      composition={composition}
      participants={participants}
    />
  );
}

/** The side column's sources for the event. */
export async function EventSources({ reading }: { reading: Reading }) {
  return <ReaderV2Sources reading={await opened(reading)} />;
}
