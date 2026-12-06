import 'server-only';

import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { compareDecimal, compareText, parseDecimal } from '@/shared/helpers';
import type { NumrangeBounds } from '@/shared/model';

/**
 * Plain comparisons over the resolved windows of a release, for ordering and filtering what a
 * response lists. They read bounds only: what the rules entail goes through the engine's
 * queries (`stored-graph.ts`), never through these.
 */

const compareBounds = (a: string, b: string): number =>
  compareDecimal(parseDecimal(a), parseDecimal(b));

/** A bound that may be unbounded (`null`), compared at the side it is on. */
const lowerLeq = (a: string | null, b: string | null): boolean =>
  a === null || (b !== null && compareBounds(a, b) <= 0);
const upperLeq = (a: string | null, b: string | null): boolean =>
  b === null || (a !== null && compareBounds(a, b) <= 0);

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

/** Every point of `inner` lies inside `outer`: a necessary condition for entailed containment. */
export function extentWithin(inner: NumrangeBounds, outer: NumrangeBounds): boolean {
  return lowerLeq(outer.lower, inner.lower) && upperLeq(inner.upper, outer.upper);
}

/** The two extents share a point (touching counts, so nothing that may overlap is missed). */
export function extentsOverlap(a: NumrangeBounds, b: NumrangeBounds): boolean {
  const reaches = (lower: string | null, upper: string | null): boolean =>
    lower === null || upper === null || compareBounds(lower, upper) <= 0;
  return reaches(a.lower, b.upper) && reaches(b.lower, a.upper);
}

/** Nothing of the extent is at or after `bound`: it has an upper bound, and it is below it. */
export function extentEndsBefore(extent: NumrangeBounds, bound: string): boolean {
  return extent.upper !== null && compareBounds(extent.upper, bound) < 0;
}
