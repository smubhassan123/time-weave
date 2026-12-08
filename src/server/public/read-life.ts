import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';
import { openingPlace, readingOrder } from '@/shared/model';
import type { ContentsOrder, Endpoint, ReadingEvent } from '@/shared/model';

import { getAlsoAlive } from './also-alive';
import type { AlsoAlive } from './also-alive';
import { getReleaseLives } from './current-lives';
import { pinnedRelease } from './deps';
import { getDefaultPerspective } from './events';
import { listedLives } from './lives';
import { orNull } from './or-null';
import { getEventPeople } from './people';
import type { EventPeople } from './people';
import { getReadingContents, getReadingEvent } from './reading';
import type { ReadingContents } from './reading';
import { getReadingPath } from './reading-path';
import type { ReadingPathContents } from './reading-path';

/**
 * The reading pages' data (a life's contents or a path's steps, an event read as someone, everyone in an event),
 * kept per release. A published release never changes, so there is nothing to purge: the release number is part of every key, and a new release has new entries.
 */
const readContents = cachePerDeploy(
  async (releaseNumber: number, lifeId: string, order: ContentsOrder): Promise<ReadingContents> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingContents(deps, release, lifeId, order);
  },
  ['reading-contents'],
);

const readPath = cachePerDeploy(
  async (releaseNumber: number, pathId: string): Promise<ReadingPathContents> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingPath(deps, release, pathId);
  },
  ['reading-path'],
);

const readEvent = cachePerDeploy(
  async (
    releaseNumber: number,
    eventId: string,
    perspective: string | null,
    life: string | null,
    endpoint: Endpoint | null,
  ): Promise<ReadingEvent> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getReadingEvent(deps, release, eventId, {
      perspective: perspective ?? undefined,
      life: life ?? undefined,
      endpoint,
    });
  },
  ['reading-event'],
);

const readDefaultPerspective = cachePerDeploy(
  async (releaseNumber: number, eventId: string): Promise<string | null> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getDefaultPerspective(deps, release, eventId);
  },
  ['event-default-perspective'],
);

const readPeople = cachePerDeploy(
  async (releaseNumber: number, eventId: string, life: string | null): Promise<EventPeople> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getEventPeople(deps, release, eventId, life ?? undefined);
  },
  ['event-people'],
);

const readAlsoAlive = cachePerDeploy(
  async (releaseNumber: number, eventId: string, lifeId: string): Promise<AlsoAlive[]> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    const candidates = listedLives(await getReleaseLives(releaseNumber));
    return getAlsoAlive(deps, release, { eventId, lifeId, candidates });
  },
  ['also-alive'],
);

export const getLifeContents = (
  release: number,
  lifeId: string,
  order: ContentsOrder,
): Promise<ReadingContents | null> => orNull(() => readContents(release, lifeId, order));

/** A reading path's steps in the author's order; `null` when the release or the path is not there. */
export const getPathContents = (
  release: number,
  pathId: string,
): Promise<ReadingPathContents | null> => orNull(() => readPath(release, pathId));

/**
 * One event read as `perspective` (`null`: everyone), with `life` the life being read, if any,
 * and `endpoint` the one end of it a step of a path reads. `null` when the release or the event
 * is not there.
 */
export const getEventReading = (
  release: number,
  eventId: string,
  perspective: string | null,
  life: string | null,
  endpoint: Endpoint | null = null,
): Promise<ReadingEvent | null> =>
  orNull(() => readEvent(release, eventId, perspective, life, endpoint));

/**
 * A few lives that were alive when an event began, other than `lifeId`, the one being read; none
 * for an event the release has not placed, or one it does not have.
 */
export const getEventAlsoAlive = async (
  release: number,
  eventId: string,
  lifeId: string,
): Promise<AlsoAlive[]> => (await orNull(() => readAlsoAlive(release, eventId, lifeId))) ?? [];

/**
 * The person an event opens read as when the reader chose no one: its one central figure, else
 * `null` (everyone), also for a release or an event that is not there.
 */
export const getEventDefaultPerspective = async (
  release: number,
  eventId: string,
): Promise<string | null> => (await orNull(() => readDefaultPerspective(release, eventId))) ?? null;

/** Everyone in an event, with `life` the life the reader came from; `null` for a 404. */
export const getEventCast = (
  release: number,
  eventId: string,
  life: string | null,
): Promise<EventPeople | null> => orNull(() => readPeople(release, eventId, life));

/**
 * Reads what `/r/{release}/lives/{id}/read` opens with (the life's contents in time order, and
 * its first event read as the life), so those entries are kept before the first reader asks.
 */
export async function readLifeOpening(release: number, lifeId: string): Promise<void> {
  const contents = await getLifeContents(release, lifeId, 'time');
  const opening = contents === null ? null : openingPlace(readingOrder(contents), undefined);
  if (opening !== null) {
    await getEventReading(release, opening.current.id, lifeId, lifeId);
  }
}
