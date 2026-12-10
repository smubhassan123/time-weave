import 'server-only';

import type { ReleasedParticipation } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { compareText } from '@/shared/helpers';

import type { PublicDeps } from './deps';

/** Another life and how many events it and the life asked about both took part in. */
export interface SharedCount {
  readonly entityId: string;
  readonly shared: number;
}

/** The kinds of life a ranking looks at, with each life's kind (an entity's `entity_type`). */
export interface OnlyTypes {
  readonly only: readonly string[];
  readonly typeOf: (id: string) => string | undefined;
}

/**
 * Who took part in each event, each life once however many roles it had there. Both rankings
 * below count shared events from it, so a life that took part in an event twice counts it once.
 * With `types`, lives of other kinds are left out (weave v2 suggests people, never groups).
 */
function peopleByEvent(
  participations: readonly Pick<ReleasedParticipation, 'entity_id' | 'event_id'>[],
  types?: OnlyTypes,
): Map<string, Set<string>> {
  const people = new Map<string, Set<string>>();
  for (const row of participations) {
    const type = types?.typeOf(row.entity_id);
    if (types === undefined || (type !== undefined && types.only.includes(type))) {
      people.set(row.event_id, (people.get(row.event_id) ?? new Set()).add(row.entity_id));
    }
  }
  return people;
}

/**
 * The lives that shared the most events with one life (M4, "shared the most"): for each other
 * life, the number of distinct events both took part in, most first. Lives with the same count
 * come in name order, then by id, so the ranking is the same for everyone. A life that shares
 * nothing is not listed, and the life itself never is.
 */
export function rankSharedMost(
  participations: readonly Pick<ReleasedParticipation, 'entity_id' | 'event_id'>[],
  entityId: string,
  nameOf: (id: string) => string,
): SharedCount[] {
  const shared = new Map<string, number>();
  for (const people of peopleByEvent(participations).values()) {
    if (people.has(entityId)) {
      for (const other of people) {
        if (other !== entityId) {
          shared.set(other, (shared.get(other) ?? 0) + 1);
        }
      }
    }
  }
  return [...shared]
    .map(([id, count]) => ({ entityId: id, shared: count }))
    .sort(
      (a, b) =>
        b.shared - a.shared ||
        compareText(nameOf(a.entityId), nameOf(b.entityId)) ||
        compareText(a.entityId, b.entityId),
    );
}

/** Two lives and how many events they both took part in; `first` comes before `second` by name, then id. */
export interface SharedPair {
  readonly first: string;
  readonly second: string;
  readonly shared: number;
}

/**
 * The pairs of lives that share the most events (M63's suggested weaves), most first. A pair
 * with fewer than `minShared` events is left out, and only the first `limit` are kept. Pairs
 * with the same count come in the name order of their lives, then by id. With `types`, only
 * lives of those kinds are paired.
 */
export function rankSharedPairs(
  participations: readonly Pick<ReleasedParticipation, 'entity_id' | 'event_id'>[],
  nameOf: (id: string) => string,
  { minShared, limit, types }: { minShared: number; limit: number; types?: OnlyTypes },
): SharedPair[] {
  const before = (a: string, b: string) => compareText(nameOf(a), nameOf(b)) || compareText(a, b);
  const shared = new Map<string, SharedPair>();
  for (const people of peopleByEvent(participations, types).values()) {
    const ordered = [...people].sort(before);
    for (const [index, first] of ordered.entries()) {
      for (const second of ordered.slice(index + 1)) {
        const key = `${first} ${second}`;
        shared.set(key, { first, second, shared: (shared.get(key)?.shared ?? 0) + 1 });
      }
    }
  }
  return [...shared.values()]
    .filter((pair) => pair.shared >= minShared)
    .sort((a, b) => b.shared - a.shared || before(a.first, b.first) || before(a.second, b.second))
    .slice(0, limit);
}

/** Every released life with its name and kind, and the participations of them all, read once per release. */
export async function releasedParticipations(deps: PublicDeps, release: PublishedRelease) {
  const { content } = deps.repos;
  const entities = await content.releasedEntities(release);
  const participations = await content.participations(
    release,
    entities.map((entity) => entity.id),
  );
  const names = new Map(entities.map((entity) => [entity.id, entity.version.display_name]));
  const types = new Map(entities.map((entity) => [entity.id, entity.entity_type]));
  return { participations, names, types };
}

/**
 * The lives of the release ranked by the events they share with `entityId`. It reads the
 * participations of every released life, once per release (the page that asks caches it).
 */
export async function getSharedMost(
  deps: PublicDeps,
  release: PublishedRelease,
  entityId: string,
): Promise<{ readonly counts: SharedCount[]; readonly names: Map<string, string> }> {
  const { participations, names } = await releasedParticipations(deps, release);
  return {
    counts: rankSharedMost(participations, entityId, (id) => names.get(id) ?? id),
    names,
  };
}
