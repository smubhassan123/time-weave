import { ORIGIN, pointId } from './points';
import { findPotential } from './potential';
import { compareRational, negateRational } from './rational';
import type { Rational } from './rational';
import { createReach } from './reach';
import { assertSpan } from './result';
import type { EndpointWindow } from './result';
import type { SolveResult } from './solve';
import type { CompileOutput, Edge } from './types';
import { weight } from './weight';

/**
 * Where an event can be on the axis (plan 10.4 and 9.4), read from the windows of its start and
 * end points. A duration occupies `[start, end)`.
 *
 * - **Possible extent**: from the start's infimum (included only if some start attains it) to the
 *   end's supremum, which is excluded because an actual end is exclusive. An end with no upper
 *   bound, or no end at all (an ongoing lifespan, which never ends), leaves it open above.
 * - **Definite core**: from the start's supremum (included, every start is at or before it) to
 *   the end's infimum, included only when no end attains it. It is empty when the supremum is
 *   past the infimum, a single instant when they are equal and that inclusivity says so, and
 *   never a positive width that is not certain. Without a finite start supremum or end infimum
 *   there is none. An ongoing lifespan never ends, so its core runs up from the start's supremum.
 * - A **momentary** event uses its occurrence window as the extent, and has a core only when that
 *   window is one instant.
 *
 * An unknown event, or one in an inconsistent group, throws a `RangeError` as in M18.
 */
export interface Occupancy {
  /** The extent is never empty. */
  readonly possibleExtent: EndpointWindow;
  /** `null` is the empty core. */
  readonly definiteCore: EndpointWindow | null;
}

export interface OccupancyQueries {
  readonly occupancy: (eventId: string) => Occupancy;
  /**
   * Whether some feasible occurrence overlaps the half-open window `[from, to)` (plan 9.4): a
   * duration overlaps when `start < to` and `end > from`, a momentary event when
   * `from <= at < to`. It asks the solver for one solution of all the rules at once, so two
   * ends that cannot be met together are not both counted. Throws a `RangeError` unless
   * `from < to`.
   */
  readonly possiblyActive: (eventId: string, from: Rational, to: Rational) => boolean;
  /**
   * Whether every feasible occurrence overlaps `[from, to)`. This is not the definite core: the
   * core can be empty while every occurrence overlaps a broad window.
   */
  readonly definitelyOverlaps: (eventId: string, from: Rational, to: Rational) => boolean;
}

/** Every value in the window is at least `limit` (above it when `strict`). */
function entailsAtLeast(window: EndpointWindow, limit: Rational, strict: boolean): boolean {
  if (window.lower === null) {
    return false;
  }
  const order = compareRational(window.lower, limit);
  return order > 0 || (order === 0 && (!strict || !window.lowerInclusive));
}

/** Every value in the window is at most `limit` (below it when `strict`). */
function entailsAtMost(window: EndpointWindow, limit: Rational, strict: boolean): boolean {
  if (window.upper === null) {
    return false;
  }
  const order = compareRational(window.upper, limit);
  return order < 0 || (order === 0 && (!strict || !window.upperInclusive));
}

function isInstant(window: EndpointWindow): boolean {
  return (
    window.lower !== null &&
    window.upper !== null &&
    compareRational(window.lower, window.upper) === 0
  );
}

/** The §10.4 core of a duration from its start and end windows. */
function coreOf(start: EndpointWindow, end: EndpointWindow | undefined): EndpointWindow | null {
  if (start.upper === null) {
    return null;
  }
  if (end === undefined) {
    return { lower: start.upper, lowerInclusive: true, upper: null, upperInclusive: false };
  }
  if (end.lower === null) {
    return null;
  }
  const order = compareRational(start.upper, end.lower);
  // Every actual end is later than the infimum exactly when no end attains it.
  const upperInclusive = !end.lowerInclusive;
  if (order > 0 || (order === 0 && !upperInclusive)) {
    return null;
  }
  return { lower: start.upper, lowerInclusive: true, upper: end.lower, upperInclusive };
}

export function createOccupancy(compiled: CompileOutput, result: SolveResult): OccupancyQueries {
  const reach = createReach(compiled, result);
  const momentary = new Set(
    compiled.rules.flatMap((rule) => (rule.kind === 'momentary' ? [rule.eventId] : [])),
  );
  const pointIds = new Set(compiled.points.map((point) => point.id));
  const edgesOfGroup = new Map(compiled.groups.map((group) => [group.id, group.edges]));

  /** The windows of the event's start and end (absent for an ongoing lifespan), and its group. */
  function windowsOf(eventId: string) {
    const startId = pointId(eventId, 'start');
    const endId = pointId(eventId, 'end');
    const group = reach.groupOf(startId);
    const start = group?.windows.get(startId);
    if (group === undefined || start === undefined) {
      throw new RangeError(`${eventId} is not an event`);
    }
    return { group, start, end: group.windows.get(endId), isMomentary: momentary.has(eventId) };
  }

  function occupancy(eventId: string): Occupancy {
    const { start, end, isMomentary } = windowsOf(eventId);
    if (isMomentary) {
      return { possibleExtent: start, definiteCore: isInstant(start) ? start : null };
    }
    return {
      possibleExtent: {
        lower: start.lower,
        lowerInclusive: start.lowerInclusive,
        upper: end?.upper ?? null,
        upperInclusive: false,
      },
      definiteCore: coreOf(start, end),
    };
  }

  function possiblyActive(eventId: string, from: Rational, to: Rational): boolean {
    assertSpan(from, to);
    const { group, isMomentary } = windowsOf(eventId);
    const startId = pointId(eventId, 'start');
    const endId = pointId(eventId, 'end');
    const query = (edgeFrom: string, edgeTo: string, bound: Rational, strict: boolean): Edge => ({
      from: edgeFrom,
      to: edgeTo,
      weight: weight(bound, strict),
      ruleId: 'query',
    });
    // `start < to`, and either `end > from` or, for a momentary event, `start >= from`.
    const asked = [
      query(ORIGIN, startId, to, true),
      ...(isMomentary
        ? [query(startId, ORIGIN, negateRational(from), false)]
        : pointIds.has(endId)
          ? [query(endId, ORIGIN, negateRational(from), true)]
          : []),
    ];
    const edges = edgesOfGroup.get(group.groupId) ?? [];
    return findPotential([], [...edges, ...asked], group.potential).status === 'feasible';
  }

  function definitelyOverlaps(eventId: string, from: Rational, to: Rational): boolean {
    assertSpan(from, to);
    const { start, end, isMomentary } = windowsOf(eventId);
    if (!entailsAtMost(start, to, true)) {
      return false;
    }
    if (isMomentary) {
      return entailsAtLeast(start, from, false);
    }
    // An end that never comes is later than `from`.
    return end === undefined || entailsAtLeast(end, from, true);
  }

  return { occupancy, possiblyActive, definitelyOverlaps };
}
