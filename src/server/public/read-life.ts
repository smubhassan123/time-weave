import 'server-only';

import { unstable_cache } from 'next/cache';

import { toAppError } from '@/server/http';
import type { ContentsOrder, ReadingEvent } from '@/shared/model';

import { pinnedRelease } from './deps';
import { getEventPeople } from './people';
import type { EventPeople } from './people';
import { getReadingContents, getReadingEvent } from './reading';
import type { ReadingContents } from './reading';

/**
 * The reading pages' data (a life's contents, an event read as someone, everyone in an event),
 * kept per release. A published release never changes, so there is nothing to purge: the release number is part of every key, and a new release has new entries.
 */
const readContents = unstable_cache(
  async (releaseNumber: number, lifeId: string, order: ContentsOrder): Promise<ReadingContents> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingContents(deps, release, lifeId, order);
  },
  ['reading-contents'],
);

const readEvent = unstable_cache(
  async (
    releaseNumber: number,
    eventId: string,
    perspective: string | null,
    life: string | null,
  ): Promise<ReadingEvent> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingEvent(deps, release, eventId, {
      perspective: perspective ?? undefined,
      life: life ?? undefined,
    });
  },
  ['reading-event'],
);

const readPeople = unstable_cache(
  async (releaseNumber: number, eventId: string, life: string | null): Promise<EventPeople> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getEventPeople(deps, release, eventId, life ?? undefined);
  },
  ['event-people'],
);

/** The answer, or `null` when the release, the life, or the event is not there (a 404). */
async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      return null;
    }
    throw error;
  }
}

export const getLifeContents = (
  release: number,
  lifeId: string,
  order: ContentsOrder,
): Promise<ReadingContents | null> => orNull(() => readContents(release, lifeId, order));

/**
 * One event read as `perspective` (`null`: everyone), with `life` the life being read, if any.
 * `null` when the release or the event is not there.
 */
export const getEventReading = (
  release: number,
  eventId: string,
  perspective: string | null,
  life: string | null,
): Promise<ReadingEvent | null> => orNull(() => readEvent(release, eventId, perspective, life));

/** Everyone in an event, with `life` the life the reader came from; `null` for a 404. */
export const getEventCast = (
  release: number,
  eventId: string,
  life: string | null,
): Promise<EventPeople | null> => orNull(() => readPeople(release, eventId, life));
