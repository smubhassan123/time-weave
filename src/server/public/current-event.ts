import 'server-only';

import type { EventResponse } from '@/shared/model';

import { cachePerRelease } from './cache-per-release';
import { pinnedRelease } from './deps';
import { getEvent } from './events';

/**
 * An event of one release read as no one in particular, kept per release number and event. The
 * event route and `warmRelease` both read through it, so the first tap on an event is a cache
 * read, not the dozen reads `getEvent` makes. A read as a perspective is not kept here: the
 * route's edge cache serves a repeat of it.
 */
const readEvent = cachePerRelease(
  async (releaseNumber: number, eventId: string): Promise<EventResponse> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getEvent(deps, release, eventId, undefined);
  },
  ['event', 'v1'],
);

/** The neutral view of an event of the release with that number; one that is not there is `not_found`. */
export const getReleaseEvent = (releaseNumber: number, eventId: string): Promise<EventResponse> =>
  readEvent(releaseNumber, eventId);
