import 'server-only';

import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { compareText } from '@/shared/helpers';
import type { NumrangeBounds } from '@/shared/model';
import { pointId } from '@/shared/timing';

import { compareExtents } from './extent';
import type { StoredQueries } from './stored-graph';

/**
 * The order a life's events are read in, in time (plan 2.7): earliest bound, then latest bound,
 * then what the engine entails about which comes first, then the order the events were created
 * (which keeps an import's file order), and the event id only between events created in the
 * same instant. No midpoint is used: an order the rules do not decide stays undecided, and
 * only the sequence a reader pages through is settled.
 *
 * The rules cannot be a comparator, because "entailed before" mixed with bounds is not
 * transitive, so the sort is by bounds and creation, and the rules reorder only inside a run of
 * events whose bounds tie.
 */

const startOf = (event: PublicResolvedEvent) => pointId(event.eventId, 'start');

/**
 * The events sorted by bounds, creation, and id, as runs: consecutive events that tie on both
 * bounds share a run, which is in creation order. `createdAt` is `events.created_at`, and
 * `life` the lifespan's possible extent, which stands in for a side an event's window leaves open.
 */
export function boundRuns(
  events: readonly PublicResolvedEvent[],
  createdAt: ReadonlyMap<string, string>,
  life: Pick<NumrangeBounds, 'lower' | 'upper'>,
): PublicResolvedEvent[][] {
  const created = (event: PublicResolvedEvent) => createdAt.get(event.eventId) ?? '';
  const sorted = [...events].sort(
    (a, b) =>
      compareExtents(a, b, life) ||
      compareText(created(a), created(b)) ||
      compareText(a.eventId, b.eventId),
  );
  const runs: PublicResolvedEvent[][] = [];
  for (const event of sorted) {
    const run = runs[runs.length - 1];
    if (run?.[0] !== undefined && compareExtents(run[0], event, life) === 0) {
      run.push(event);
    } else {
      runs.push([event]);
    }
  }
  return runs;
}

/** The graph components the runs need: those holding two events of one run. */
export function tiedComponents(runs: readonly (readonly PublicResolvedEvent[])[]): Set<string> {
  const needed = new Set<string>();
  for (const run of runs) {
    const counts = new Map<string, number>();
    for (const event of run) {
      counts.set(event.componentResultId, (counts.get(event.componentResultId) ?? 0) + 1);
    }
    for (const [component, count] of counts) {
      if (count > 1) {
        needed.add(component);
      }
    }
  }
  return needed;
}

/**
 * One run in the order the rules entail, by Kahn's algorithm: of the events nothing left is
 * entailed to start strictly before, the first in creation order goes next. `a` is before `b`
 * when `a` is entailed to start strictly before `b`; a pair the rules do not decide (or two
 * events of different components, which only the calendar relates) keeps creation order.
 */
function entailedOrder(
  run: readonly PublicResolvedEvent[],
  { queries, hasPoint }: StoredQueries,
): PublicResolvedEvent[] {
  const before = (a: PublicResolvedEvent, b: PublicResolvedEvent): boolean =>
    a.componentResultId === b.componentResultId &&
    hasPoint(startOf(a)) &&
    hasPoint(startOf(b)) &&
    queries.entails(startOf(a), startOf(b), true);
  const blockers = new Map(
    run.map((event) => [event, new Set(run.filter((other) => before(other, event)))]),
  );
  const remaining = new Set(run);
  const ordered: PublicResolvedEvent[] = [];
  while (remaining.size > 0) {
    const next = run.find(
      (event) =>
        remaining.has(event) &&
        ![...(blockers.get(event) ?? [])].some((other) => remaining.has(other)),
    );
    if (next === undefined) {
      throw new RangeError('The rules entail a cycle of strict orders among events.');
    }
    remaining.delete(next);
    ordered.push(next);
  }
  return ordered;
}

/**
 * The runs of `boundRuns` flattened into reading order. `stored` holds the components of
 * `tiedComponents(runs)`, and is `undefined` when there are none (nothing is then entailed).
 */
export function inLifeOrder(
  runs: readonly (readonly PublicResolvedEvent[])[],
  stored: StoredQueries | undefined,
): PublicResolvedEvent[] {
  return runs.flatMap((run) =>
    stored === undefined || run.length < 2 ? run : entailedOrder(run, stored),
  );
}
