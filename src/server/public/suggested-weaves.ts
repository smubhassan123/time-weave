import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import type { EntityType } from '@/shared/model';

import type { PublicDeps } from './deps';
import { rankSharedPairs, releasedParticipations } from './shared-most';
import type { SharedPair } from './shared-most';

/** A pair with fewer events in common than this is not worth suggesting as a weave. */
export const MIN_SHARED_EVENTS = 3;

/** How many weaves the Weaves page suggests. */
export const SUGGESTED_WEAVES = 6;

/** A pair of lives to weave, and how many events they took part in together. */
export interface SuggestedWeave {
  readonly lives: readonly [
    { readonly id: string; readonly name: string },
    { readonly id: string; readonly name: string },
  ];
  readonly shared: number;
}

/** What the Weaves page suggests for one release. */
export interface SuggestedWeaves {
  readonly release: number;
  readonly weaves: readonly SuggestedWeave[];
}

/**
 * The pairs of lives of a release that share the most events, made from its own participations
 * (the same counting as "Shared the most with"). Pairs only: a group of three or more would be a
 * second ranking on top of the first, and the weave adds a life with one click. With
 * `entityTypes`, only lives of those kinds are paired (weave v2 asks for `person`, so no tribe
 * or dynasty is suggested); without it every life is.
 */
export async function getSuggestedWeaves(
  deps: PublicDeps,
  release: PublishedRelease,
  entityTypes?: readonly EntityType[],
): Promise<SuggestedWeaves> {
  const { participations, names, types } = await releasedParticipations(deps, release);
  const nameOf = (id: string) => names.get(id) ?? id;
  const events = new Map<string, Set<string>>();
  for (const row of participations) {
    events.set(row.entity_id, (events.get(row.entity_id) ?? new Set()).add(row.event_id));
  }
  // The life in more events leads the pair ("the Prophet ﷺ with Abū Bakr"); the ranking breaks ties.
  const lead = (pair: SharedPair) =>
    (events.get(pair.second)?.size ?? 0) > (events.get(pair.first)?.size ?? 0)
      ? [pair.second, pair.first]
      : [pair.first, pair.second];
  const pairs = rankSharedPairs(participations, nameOf, {
    minShared: MIN_SHARED_EVENTS,
    limit: SUGGESTED_WEAVES,
    ...(entityTypes === undefined
      ? {}
      : { types: { only: entityTypes, typeOf: (id) => types.get(id) } }),
  });
  return {
    release: release.number,
    weaves: pairs.map((pair) => {
      const [first = pair.first, second = pair.second] = lead(pair);
      return {
        lives: [
          { id: first, name: nameOf(first) },
          { id: second, name: nameOf(second) },
        ],
        shared: pair.shared,
      };
    }),
  };
}
