import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { compareText } from '@/shared/helpers';
import { branchingOrder } from '@/shared/model';
import type { OrderEdge } from '@/shared/model';

import type { PublicDeps } from './deps';
import { chapterClasses } from './entities';
import { getUnplaced } from './unplaced';
import { namesOf } from './views';

/** An event the release has no date for. */
export interface UndatedEvent {
  readonly id: string;
  readonly title: string;
  /** In the life's reading list. A phase or an office is counted but is not read as an event. */
  readonly readable: boolean;
}

/**
 * The events of a life that no calendar bound holds (plan 10.6), by title, and the order the
 * engine entails among them and the other undated events they are tied to. The life's own
 * lifespan is not one of its events. This is the count the weave's "N undated" chip states.
 */
export async function undatedEventsOf(
  deps: PublicDeps,
  release: PublishedRelease,
  lifeId: string,
): Promise<{ events: UndatedEvent[]; order: OrderEdge[] }> {
  const [unplaced, participations] = await Promise.all([
    getUnplaced(deps, release, [lifeId]),
    deps.repos.content.participations(release, [lifeId]),
  ]);
  const own = new Set(participations.map((row) => row.event_id));
  return {
    events: unplaced.groups
      .flatMap((group) => group.events)
      .filter((event) => own.has(event.id))
      .map(({ id, title, displayClass }) => ({
        id,
        title,
        readable: !chapterClasses.has(displayClass),
      }))
      .sort((a, b) => compareText(a.title, b.title) || compareText(a.id, b.id)),
    order: unplaced.groups.flatMap((group) => group.order),
  };
}

/** An event in a branching order, with the titles of the events it is known to come after. */
export interface UndatedNode extends UndatedEvent {
  readonly after: readonly string[];
}

/** What the page of a life's undated events draws (W9, M11). */
export interface Undated {
  readonly release: number;
  readonly life: ReturnType<typeof namesOf> & { readonly id: string };
  readonly total: number;
  /** Each connected group of events (a graph, not a chain) as its ranks, earliest first. */
  readonly branches: readonly (readonly (readonly UndatedNode[])[])[];
  /** Events the order ties to no other event of the life. */
  readonly alone: readonly UndatedEvent[];
}

/**
 * The undated events of a life, as the branching order they are known by. Events of one rank
 * have no known order between them, and separate groups have no known alignment: nothing here
 * says two events are at the same time.
 */
export async function getUndated(
  deps: PublicDeps,
  release: PublishedRelease,
  lifeId: string,
): Promise<Undated> {
  const [life] = await deps.repos.content.entities(release, [lifeId]);
  if (life === undefined) {
    throw new AppError('not_found', 'That life is not in this release.');
  }
  const { events, order } = await undatedEventsOf(deps, release, lifeId);
  const layout = branchingOrder(
    events.map((event) => event.id),
    order,
  );
  const eventOf = (id: string) => events.filter((event) => event.id === id);
  const nodeOf = (id: string, edges: readonly OrderEdge[]) =>
    eventOf(id).map((event): UndatedNode => ({
      ...event,
      after: edges
        .filter((edge) => edge.after === id)
        .flatMap((edge) => eventOf(edge.before).map((before) => before.title)),
    }));
  return {
    release: release.number,
    life: { id: lifeId, ...namesOf(life) },
    total: events.length,
    branches: layout.branches.map((branch) =>
      branch.ranks.map((rank) => rank.flatMap((id) => nodeOf(id, branch.edges))),
    ),
    alone: layout.alone.flatMap(eventOf),
  };
}
