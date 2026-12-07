import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';

import { getCrossSection } from './cross-section';
import type { PublicDeps } from './deps';
import type { ListedLife } from './lives';

/** How many lives "Also alive then" names. */
export const ALSO_ALIVE_SHOWN = 3;

/** A life that was alive when an event began: enough to name it, show its years, and weave it in. */
export type AlsoAlive = Pick<ListedLife, 'id' | 'name' | 'arabic' | 'honorific' | 'lifespan'>;

/**
 * The first few of `candidates` (in their own order) that the engine entails were alive at an
 * event, never the life being read. The answer is the cross-section's own: a life whose dates
 * leave it only possibly alive is not named, and an event with no dates names no one.
 */
export async function getAlsoAlive(
  deps: PublicDeps,
  release: PublishedRelease,
  request: {
    readonly eventId: string;
    readonly lifeId: string;
    readonly candidates: readonly ListedLife[];
  },
): Promise<AlsoAlive[]> {
  const others = request.candidates.filter((life) => life.id !== request.lifeId);
  if (others.length === 0) {
    return [];
  }
  const { entries } = await getCrossSection(deps, release, {
    entities: others.map((life) => life.id),
    at: { kind: 'event', eventId: request.eventId },
    ages: 'lunar',
  });
  const alive = new Set(
    entries.filter((entry) => entry.status === 'alive').map((entry) => entry.entityId),
  );
  return others
    .filter((life) => alive.has(life.id))
    .slice(0, ALSO_ALIVE_SHOWN)
    .map(({ id, name, arabic, honorific, lifespan }) => ({
      id,
      name,
      arabic,
      honorific,
      lifespan,
    }));
}
