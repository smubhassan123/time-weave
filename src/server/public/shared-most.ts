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

/**
 * The lives that shared the most events with one life (M4, "shared the most"): for each other
 * life, the number of distinct events both took part in, most first. Lives with the same count
 * come in name order, then by id, so the ranking is the same for everyone. A life that shares
 * nothing is not listed, and the life itself never is. A life that took part in an event twice
 * (two roles) counts it once.
 */
export function rankSharedMost(
  participations: readonly Pick<ReleasedParticipation, 'entity_id' | 'event_id'>[],
  entityId: string,
  nameOf: (id: string) => string,
): SharedCount[] {
  const own = new Set(
    participations.filter((row) => row.entity_id === entityId).map((row) => row.event_id),
  );
  const events = new Map<string, Set<string>>();
  for (const row of participations) {
    if (row.entity_id !== entityId && own.has(row.event_id)) {
      events.set(row.entity_id, (events.get(row.entity_id) ?? new Set()).add(row.event_id));
    }
  }
  return [...events]
    .map(([id, shared]) => ({ entityId: id, shared: shared.size }))
    .sort(
      (a, b) =>
        b.shared - a.shared ||
        compareText(nameOf(a.entityId), nameOf(b.entityId)) ||
        compareText(a.entityId, b.entityId),
    );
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
  const { content } = deps.repos;
  const entities = await content.releasedEntities(release);
  const participations = await content.participations(
    release,
    entities.map((entity) => entity.id),
  );
  const names = new Map(entities.map((entity) => [entity.id, entity.version.display_name]));
  return {
    counts: rankSharedMost(participations, entityId, (id) => names.get(id) ?? id),
    names,
  };
}
