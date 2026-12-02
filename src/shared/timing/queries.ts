import { assertNever } from '@/shared/helpers';
import type { CrossSectionStatus, MembershipAnswer, OrderAnswer } from '@/shared/model';

import { ORIGIN, pointId } from './points';
import { addRational, compareRational, negateRational, ZERO } from './rational';
import type { Rational } from './rational';
import { pointWindow } from './result';
import type { EndpointWindow } from './result';
import type { ConsistentSolveGroup, SolveGroupResult, SolveResult } from './solve';
import type { CompileInput, CompileOutput } from './types';
import { addWeight, compareWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * The engine's questions about a production solve (plan 8.5, 9.3, 9.4): order, difference
 * bounds, cross-section, and period membership. They are read off the solver's single-source
 * runs, never off the windows, so they are as tight as the rules allow and an unknown order
 * stays unknown. Every point is named by its id (`pointId(eventId, endpoint)`).
 *
 * A query that touches an unknown point, event, or entity, or a point of an inconsistent group,
 * throws a `RangeError`: an inconsistent group publishes nothing (plan 8.1).
 */

/** Where a cross-section or a membership is taken (plan 9.3). */
export type Cursor =
  | { readonly kind: 'event'; readonly eventId: string }
  | { readonly kind: 'instant'; readonly at: Rational }
  /** The half-open `[from, to)` window of a day or a year, as the calendar returns it. */
  | { readonly kind: 'span'; readonly from: Rational; readonly to: Rational };

/** What is entailed about one life at the cursor. A death side is `null` for an ongoing entity. */
export interface CrossSectionKnown {
  /** `birth <= E.start`. */
  readonly bornByStart: boolean;
  /** `E.end < birth`. */
  readonly bornAfterEnd: boolean;
  /** `E.start <= death`. */
  readonly aliveAtStart: boolean | null;
  /** `death < E.start`. */
  readonly diedBeforeStart: boolean | null;
}

export interface CrossSectionEntry {
  readonly entityId: string;
  readonly status: CrossSectionStatus;
  /** `E.start - birth` in seconds (no clamping, no years), `null` when both sides are unbounded. */
  readonly age: EndpointWindow | null;
  /** The entity's participations in the cursor event, in input order. Empty for a date cursor. */
  readonly roles: readonly string[];
  /** For `possibly`, this is what is known. */
  readonly known: CrossSectionKnown;
}

export interface Queries {
  /** The tightest bounds on `to - from`, in seconds. A `null` side is unbounded. */
  readonly difference: (from: string, to: string) => EndpointWindow;
  /** Whether `a <= b` (or `a < b` when `strict`) holds in every solution. */
  readonly entails: (a: string, b: string, strict: boolean) => boolean;
  /** `before` and `after` are strict; `same_time` needs both `a <= b` and `b <= a`. */
  readonly order: (a: string, b: string) => OrderAnswer;
  /** One entry per entity, in the order given. */
  readonly crossSection: (cursor: Cursor, entityIds: readonly string[]) => CrossSectionEntry[];
  /** Whether the cursor event, instant, or span falls inside the period event. */
  readonly membership: (cursor: Cursor, periodEventId: string) => MembershipAnswer;
}

/**
 * A value of the cursor: `source + offset`, where `source` is a point or `ORIGIN`. Its bounds to
 * any point come from the memoized runs of `source`, so one cursor costs a few runs, not one per
 * entity (plan 8.5).
 */
interface Side {
  /** The tightest bound on `point - side`. */
  readonly pointMinusSide: (point: string) => Weight | null;
  /** The tightest bound on `side - point`. */
  readonly sideMinusPoint: (point: string) => Weight | null;
}

/** A cursor as its start and end values. A missing `end` is an event that never ends. */
interface Span {
  readonly start: Side;
  readonly end: Side | null;
  /** The end of a half-open span is not part of it, so `x <= end` means `x < end`. */
  readonly endExclusive: boolean;
  readonly duration: boolean;
  /** The cursor event, for roles. */
  readonly eventId: string | null;
}

/** `bound` is a bound on `x - y`: `x <= y` is entailed when it is at most 0, `x < y` below 0. */
function entailed(bound: Weight | null, strict: boolean): boolean {
  if (bound === null) {
    return false;
  }
  const side = compareWeight(bound, ZERO_WEIGHT);
  return strict ? side < 0 : side <= 0;
}

function shift(bound: Weight | null, by: Rational): Weight | null {
  return bound === null ? null : { value: addRational(bound.value, by), strict: bound.strict };
}

export function createQueries(
  input: CompileInput,
  compiled: CompileOutput,
  result: SolveResult,
): Queries {
  const kinds = new Map(input.events.map((event) => [event.id, event.kind]));
  const entities = new Map(input.entities.map((entity) => [entity.id, entity]));
  const solvedGroups = new Map(result.groups.map((group) => [group.groupId, group]));
  const groupOfEvent = new Map<string, SolveGroupResult | undefined>(
    compiled.groups.flatMap((group) =>
      group.eventIds.map((eventId) => [eventId, solvedGroups.get(group.id)] as const),
    ),
  );
  const groupOfPoint = new Map(
    compiled.points.map((point) => [point.id, groupOfEvent.get(point.eventId)]),
  );

  /** The consistent group of a point; `undefined` for `ORIGIN`, which every group shares. */
  function groupOf(id: string): ConsistentSolveGroup | undefined {
    if (id === ORIGIN) {
      return undefined;
    }
    const group = groupOfPoint.get(id);
    if (group === undefined) {
      throw new RangeError(`${id} is not a point`);
    }
    if (group.status === 'inconsistent') {
      throw new RangeError(`${id} is in the inconsistent group ${group.groupId}`);
    }
    return group;
  }

  /** `d(ORIGIN, id)` going `forward`, `d(id, ORIGIN)` going `backward`. */
  function viaOrigin(id: string, direction: 'forward' | 'backward'): Weight | null {
    return id === ORIGIN
      ? ZERO_WEIGHT
      : (groupOf(id)?.distances(ORIGIN, direction).get(id) ?? null);
  }

  /**
   * The tightest bound from `source` to `point` (`forward`: `point - source`) or from `point` to
   * `source` (`backward`). In one group it is that group's run. Two groups share only `ORIGIN`,
   * so the bound is the two halves through it, and `null` when either is unbounded.
   */
  function reach(source: string, point: string, direction: 'forward' | 'backward'): Weight | null {
    const home = groupOf(source);
    if (home !== undefined && home === groupOf(point)) {
      return home.distances(source, direction).get(point) ?? null;
    }
    const [first, second] = direction === 'forward' ? [source, point] : [point, source];
    const toOrigin = viaOrigin(first, 'backward');
    const fromOrigin = viaOrigin(second, 'forward');
    return toOrigin === null || fromOrigin === null ? null : addWeight(toOrigin, fromOrigin);
  }

  const sideOf = (source: string, offset: Rational): Side => ({
    pointMinusSide: (point) => shift(reach(source, point, 'forward'), negateRational(offset)),
    sideMinusPoint: (point) => shift(reach(source, point, 'backward'), offset),
  });

  const bound = (from: string, to: string): Weight | null => reach(from, to, 'forward');
  const entails = (a: string, b: string, strict: boolean): boolean => entailed(bound(b, a), strict);

  function spanOf(cursor: Cursor): Span {
    switch (cursor.kind) {
      case 'event': {
        const kind = kinds.get(cursor.eventId);
        if (kind === undefined) {
          throw new RangeError(`${cursor.eventId} is not an event`);
        }
        const end = pointId(cursor.eventId, 'end');
        return {
          start: sideOf(pointId(cursor.eventId, 'start'), ZERO),
          // An ongoing lifespan has no end point: it never ends.
          end: groupOfPoint.has(end) ? sideOf(end, ZERO) : null,
          endExclusive: false,
          duration: kind === 'duration',
          eventId: cursor.eventId,
        };
      }
      case 'instant': {
        const at = sideOf(ORIGIN, cursor.at);
        return { start: at, end: at, endExclusive: false, duration: false, eventId: null };
      }
      case 'span':
        if (compareRational(cursor.from, cursor.to) >= 0) {
          throw new RangeError('A span must end after it starts');
        }
        return {
          start: sideOf(ORIGIN, cursor.from),
          end: sideOf(ORIGIN, cursor.to),
          endExclusive: true,
          duration: true,
          eventId: null,
        };
      default:
        return assertNever(cursor);
    }
  }

  /** `point <= side`, or `point < side` when strict. */
  const pointLeq = (point: string, side: Side, strict: boolean): boolean =>
    entailed(side.pointMinusSide(point), strict);
  /** `side <= point`, or `side < point` when strict. */
  const sideLeq = (side: Side, point: string, strict: boolean): boolean =>
    entailed(side.sideMinusPoint(point), strict);

  function crossSectionOf(cursor: Span, entityId: string): CrossSectionEntry {
    const entity = entities.get(entityId);
    if (entity === undefined) {
      throw new RangeError(`${entityId} is not an entity`);
    }
    const birth = pointId(entity.lifespanEventId, 'start');
    // An ongoing entity has no death point: only the birth side applies.
    const death = entity.isOngoing ? null : pointId(entity.lifespanEventId, 'end');
    const { start, end, endExclusive } = cursor;
    // `x <= E.end` holds when E never ends; `E.end < x` never does.
    const beforeEnd = (point: string): boolean =>
      end === null || pointLeq(point, end, endExclusive);
    const bornByStart = pointLeq(birth, start, false);
    const known: CrossSectionKnown = {
      bornByStart,
      bornAfterEnd: end !== null && sideLeq(end, birth, !endExclusive),
      aliveAtStart: death === null ? null : sideLeq(start, death, false),
      diedBeforeStart: death === null ? null : pointLeq(death, start, true),
    };
    const aliveAtStart = bornByStart && (death === null || known.aliveAtStart === true);

    let status: CrossSectionStatus = 'possibly';
    if (cursor.duration && death !== null && aliveAtStart && beforeEnd(death)) {
      status = 'ends_during';
    } else if (aliveAtStart) {
      status = 'alive';
    } else if (cursor.duration && sideLeq(start, birth, false) && beforeEnd(birth)) {
      status = 'begins_during';
    } else if (known.bornAfterEnd) {
      status = 'not_yet_born';
    } else if (known.diedBeforeStart === true) {
      status = 'deceased';
    }

    const ageUp = start.sideMinusPoint(birth);
    const ageDown = start.pointMinusSide(birth);
    return {
      entityId,
      status,
      age: ageUp === null && ageDown === null ? null : pointWindow(ageUp, ageDown),
      roles: input.participations
        .filter((part) => part.entityId === entityId && part.eventId === cursor.eventId)
        .map((part) => part.roleKey),
      known,
    };
  }

  function membership(cursor: Cursor, periodEventId: string): MembershipAnswer {
    if (!kinds.has(periodEventId)) {
      throw new RangeError(`${periodEventId} is not an event`);
    }
    const { start, end, duration } = spanOf(cursor);
    const periodStart = pointId(periodEventId, 'start');
    const periodEnd = pointId(periodEventId, 'end');
    // An ongoing period has no end point: it never ends.
    const periodEnds = groupOfPoint.has(periodEnd);

    const inside =
      pointLeq(periodStart, start, false) &&
      (!periodEnds || (end !== null && sideLeq(end, periodEnd, false)));
    if (inside) {
      return 'definitely';
    }
    // A momentary event on the boundary is inside; a duration that only touches it is not.
    const outside = duration
      ? (end !== null && sideLeq(end, periodStart, false)) ||
        (periodEnds && pointLeq(periodEnd, start, false))
      : sideLeq(start, periodStart, true) || (periodEnds && pointLeq(periodEnd, start, true));
    return outside ? 'not' : 'possibly';
  }

  return {
    difference: (from, to) => pointWindow(bound(from, to), bound(to, from)),
    entails,
    order: (a, b) => {
      if (entails(a, b, true)) {
        return 'before';
      }
      if (entails(b, a, true)) {
        return 'after';
      }
      return entails(a, b, false) && entails(b, a, false) ? 'same_time' : 'unknown';
    },
    crossSection: (cursor, entityIds) => {
      const span = spanOf(cursor);
      return entityIds.map((entityId) => crossSectionOf(span, entityId));
    },
    membership,
  };
}
