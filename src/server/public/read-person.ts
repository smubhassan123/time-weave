import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { pinnedRelease } from './deps';
import { orNull } from './or-null';
import { getPerson } from './person';
import type { Person } from './person';
import { getUndated } from './undated';
import type { Undated } from './undated';

/**
 * The person page's data, kept per release. A published release never changes, so there is
 * nothing to purge: the release number is part of every key, and a new release has new entries.
 */
const readPerson = cachePerDeploy(
  async (releaseNumber: number, lifeId: string): Promise<Person> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getPerson(deps, release, lifeId);
  },
  ['person'],
);

const readUndated = cachePerDeploy(
  async (releaseNumber: number, lifeId: string): Promise<Undated> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getUndated(deps, release, lifeId);
  },
  ['undated'],
);

/** The answer, or `null` when the release or the life is not there (a 404). */
export const getLifePerson = (release: number, lifeId: string): Promise<Person | null> =>
  orNull(() => readPerson(release, lifeId));

export const getLifeUndated = (release: number, lifeId: string): Promise<Undated | null> =>
  orNull(() => readUndated(release, lifeId));
