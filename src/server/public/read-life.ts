import 'server-only';

import { unstable_cache } from 'next/cache';

import { toAppError } from '@/server/http';
import type { ContentsOrder } from '@/shared/model';

import { pinnedRelease } from './deps';
import { getReadingContents, getReadingEvent } from './reading';
import type { ReadingContents, ReadingEvent } from './reading';

/**
 * The reading pages' data, kept per release. A published release never changes, so there is
 * nothing to purge: the release number is part of every key, and a new release has new entries.
 */
const readContents = unstable_cache(
  async (releaseNumber: number, lifeId: string, order: ContentsOrder): Promise<ReadingContents> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingContents(deps, release, lifeId, order);
  },
  ['reading-contents'],
);

const readEvent = unstable_cache(
  async (releaseNumber: number, lifeId: string, eventId: string): Promise<ReadingEvent> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingEvent(deps, release, lifeId, eventId);
  },
  ['reading-event'],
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

export const getLifeEvent = (
  release: number,
  lifeId: string,
  eventId: string,
): Promise<ReadingEvent | null> => orNull(() => readEvent(release, lifeId, eventId));
