import 'server-only';

import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { compareText } from '@/shared/helpers';
import { compareBounds } from '@/shared/model';
import type { NumrangeBounds } from '@/shared/model';

/**
 * Plain comparisons over the resolved windows of a release, for ordering and filtering what a
 * response lists. They read bounds only: what the rules entail goes through the engine's
 * queries (`stored-graph.ts`), never through these.
 */

/** Neither endpoint has a calendar bound: the event is placed only by its order (plan 6.8). */
export function isUnplaced(event: PublicResolvedEvent): boolean {
  return event.startKind === 'unbounded' && event.endKind === 'unbounded';
}

/** The earliest bound that exists: the lower side of the possible extent, else its upper. */
export function earliestBound(event: PublicResolvedEvent): string | null {
  return event.possibleExtent.lower ?? event.possibleExtent.upper;
}

/** Two bounds that may be missing: a missing one is first or last, as `missing` says. */
function compareOptional(a: string | null, b: string | null, missing: -1 | 1): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return missing;
  }
  if (b === null) {
    return -missing;
  }
  return compareBounds(a, b);
}

/**
 * The deterministic order of plan 2.7 and 9.7: earliest bound (an event with none comes
 * first), then event id.
 */
export function compareInTime(
  a: { readonly bound: string | null; readonly eventId: string },
  b: { readonly bound: string | null; readonly eventId: string },
): number {
  return compareOptional(a.bound, b.bound, -1) || compareText(a.eventId, b.eventId);
}

export const timeKeyOf = (event: PublicResolvedEvent) => ({
  bound: earliestBound(event),
  eventId: event.eventId,
});

/**
 * The windows of two events of one life in time: earliest bound, then latest bound. A side the
 * event's window leaves open is read as the life's own (`life`, the lifespan's possible extent),
 * since an event of the life is read within it; an event still open where the life is too comes
 * first or last. Used for the order of reading only, never shown as a date. Zero is a tie the
 * rules and the creation order settle.
 */
export function compareExtents(
  a: PublicResolvedEvent,
  b: PublicResolvedEvent,
  life: Pick<NumrangeBounds, 'lower' | 'upper'>,
): number {
  const lower = (event: PublicResolvedEvent) =>
    event.possibleExtent.lower ?? life.lower ?? event.possibleExtent.upper;
  const upper = (event: PublicResolvedEvent) => event.possibleExtent.upper ?? life.upper;
  return compareOptional(lower(a), lower(b), -1) || compareOptional(upper(a), upper(b), 1);
}

/** Nothing of the extent is at or after `bound`: it has an upper bound, and it is below it. */
export function extentEndsBefore(extent: NumrangeBounds, bound: string): boolean {
  return extent.upper !== null && compareBounds(extent.upper, bound) < 0;
}
