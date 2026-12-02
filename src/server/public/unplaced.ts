import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { compareText } from '@/shared/helpers';
import type { UnplacedResponse } from '@/shared/model';
import { pointId } from '@/shared/timing';

import type { PublicDeps } from './deps';
import { loadQueries } from './stored-graph';
import type { StoredQueries } from './stored-graph';
import { summariesOf } from './views';

/**
 * The order the engine entails among the starts of a group's events, reduced to the edges no
 * other edge implies (plan 10.6): for `A before B` and `A before C` there are two edges, and
 * B and C have no edge, so the group is drawn as a branching graph and not a chain. An order
 * entailed through an event outside the selection counts, because the engine's answer is read
 * from the whole stored graph.
 */
function orderOf(stored: StoredQueries, events: readonly PublicResolvedEvent[]) {
  const ids = events.map((event) => event.eventId);
  const after = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const a of ids) {
    for (const b of ids) {
      if (a !== b && stored.queries.order(pointId(a, 'start'), pointId(b, 'start')) === 'before') {
        after.get(a)?.add(b);
      }
    }
  }
  return ids.flatMap((before) =>
    [...(after.get(before) ?? [])]
      .filter(
        (next) => ![...(after.get(before) ?? [])].some((between) => after.get(between)?.has(next)),
      )
      .map((next) => ({ before, after: next })),
  );
}

/**
 * `GET /r/{release}/unplaced?entities=` (plan 9.4, 10.6): the events of the selected lives, and
 * their lifespans, that have no calendar bound at either end, grouped by the component the
 * release solved them in. Groups are separate and not aligned with each other. These events
 * are never in a comparison.
 */
export async function getUnplaced(
  deps: PublicDeps,
  release: PublishedRelease,
  entities: readonly string[],
): Promise<UnplacedResponse> {
  const { content, timing } = deps.repos;
  const identities = await content.entityIdentities(release, entities);
  const missing = entities.find((id) => !identities.some((identity) => identity.id === id));
  if (missing !== undefined) {
    throw new AppError('not_found', `The life ${missing} is not in this release.`);
  }
  const participations = await content.participations(release, entities);
  const unplaced = await timing.resolved(
    release,
    [
      ...new Set([
        ...identities.map((identity) => identity.lifespan_event_id),
        ...participations.map((row) => row.event_id),
      ]),
    ],
    'unplaced',
  );
  const byGroup = new Map<string, PublicResolvedEvent[]>();
  for (const event of unplaced) {
    byGroup.set(event.componentResultId, [...(byGroup.get(event.componentResultId) ?? []), event]);
  }
  const stored = await loadQueries(deps, release, [...byGroup.keys()]);
  const groups = await Promise.all(
    [...byGroup]
      .sort(([a], [b]) => compareText(a, b))
      .map(async ([id, events]) => ({
        id,
        events: await summariesOf(deps, release, events),
        order: orderOf(stored, events).sort(
          (a, b) => compareText(a.before, b.before) || compareText(a.after, b.after),
        ),
      })),
  );
  return { release: release.number, groups };
}
