import { compareDecimal, parseDecimal } from '@/shared/helpers';

import type { NumrangeBounds } from './bounds';

/**
 * Plain comparisons over the windows of the release, for ordering and filtering what a response
 * lists and what weave v2 splits into "certain" and "might fall". They read bounds only: what the
 * rules entail goes through the engine's queries, never through these.
 */

export const compareBounds = (a: string, b: string): number =>
  compareDecimal(parseDecimal(a), parseDecimal(b));

/** A bound that may be unbounded (`null`), compared at the side it is on. */
const lowerLeq = (a: string | null, b: string | null): boolean =>
  a === null || (b !== null && compareBounds(a, b) <= 0);
const upperLeq = (a: string | null, b: string | null): boolean =>
  b === null || (a !== null && compareBounds(a, b) <= 0);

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
