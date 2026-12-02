import { pathEdges } from './paths';
import type { Direction } from './paths';
import { ORIGIN } from './points';
import type { ConsistentSolveGroup, SolveGroupResult, SolveResult } from './solve';
import type { CompileOutput, Edge } from './types';
import { addWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * The tightest bound between any two points of a compile, and the path that gives it. The
 * queries (M18) read the weight, the explanations (M19) read the path, so both see one answer.
 *
 * In one group the bound is that group's single-source run. Two groups share only `ORIGIN`, so
 * the bound is the two halves through it, and unbounded when either half is.
 *
 * A point that is unknown, or in an inconsistent group, throws a `RangeError`: an inconsistent
 * group publishes nothing (plan 8.1).
 */
export interface Reach {
  /** `forward`: the bound on `point - source`. `backward`: the bound on `source - point`. */
  readonly weight: (source: string, point: string, direction: Direction) => Weight | null;
  /**
   * The edges of a path whose weights add up to `weight(...)`, in the order a walk along them
   * takes (from `source` going `forward`, from `point` going `backward`), or `null` when the
   * bound is unbounded.
   */
  readonly path: (source: string, point: string, direction: Direction) => Edge[] | null;
  /** The consistent group of a point; `undefined` for `ORIGIN`, which every group shares. */
  readonly groupOf: (id: string) => ConsistentSolveGroup | undefined;
}

/** One single-source run of a group, read at `point`. */
interface Leg {
  readonly group: ConsistentSolveGroup;
  readonly source: string;
  readonly point: string;
  readonly direction: Direction;
}

export function createReach(compiled: CompileOutput, result: SolveResult): Reach {
  const solvedGroups = new Map(result.groups.map((group) => [group.groupId, group]));
  const groupOfEvent = new Map<string, SolveGroupResult | undefined>(
    compiled.groups.flatMap((group) =>
      group.eventIds.map((eventId) => [eventId, solvedGroups.get(group.id)] as const),
    ),
  );
  const groupOfPoint = new Map(
    compiled.points.map((point) => [point.id, groupOfEvent.get(point.eventId)]),
  );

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

  /** The run from `ORIGIN` to `id` going `forward`, from `id` to `ORIGIN` going `backward`. */
  function viaOrigin(id: string, direction: Direction): Leg[] {
    const group = groupOf(id);
    return group === undefined ? [] : [{ group, source: ORIGIN, point: id, direction }];
  }

  function legs(source: string, point: string, direction: Direction): Leg[] {
    const home = groupOf(source);
    if (home !== undefined && home === groupOf(point)) {
      return [{ group: home, source, point, direction }];
    }
    const [first, second] = direction === 'forward' ? [source, point] : [point, source];
    return [...viaOrigin(first, 'backward'), ...viaOrigin(second, 'forward')];
  }

  return {
    groupOf,
    weight: (source, point, direction) => {
      let total = ZERO_WEIGHT;
      for (const leg of legs(source, point, direction)) {
        const reached = leg.group.distances(leg.source, leg.direction).get(leg.point);
        if (reached === undefined) {
          return null;
        }
        total = addWeight(total, reached);
      }
      return total;
    },
    path: (source, point, direction) => {
      const edges: Edge[] = [];
      for (const leg of legs(source, point, direction)) {
        const run = leg.group.run(leg.source, leg.direction);
        if (!run.distances.has(leg.point)) {
          return null;
        }
        edges.push(...pathEdges(run, leg.direction, leg.point));
      }
      return edges;
    },
  };
}
