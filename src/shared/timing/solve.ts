import { buildGraph, shortestPaths } from './paths';
import type { Direction, ShortestPaths } from './paths';
import { ORIGIN } from './points';
import { findPotential } from './potential';
import { findConflict, groupPointIds, pointWindow, solveCompile } from './result';
import type { CompileResult, ConsistentGroupResult, InconsistentGroupResult } from './result';
import type { CompileOutput, Edge, Group, Point } from './types';
import { addWeight, negateWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * The production solver (plan 8.4 steps 3 to 6). It gives the same answers as the reference
 * solver (`solveReference`), but never builds an all-pairs closure:
 *
 * 1. A feasible potential comes from a Bellman-Ford pass from a synthetic super-source that
 *    reaches every point of the group (`findPotential`). A negative cycle makes the group
 *    inconsistent, and its rules shrink to an irreducible conflict with the shared deletion filter.
 * 2. Windows come from two Dijkstra runs from `ORIGIN` over reduced weights, forward for the
 *    upper bounds and backward for the lower bounds (`shortestPaths`).
 * 3. `distances(source, direction)` runs one Dijkstra from `source` on demand, and remembers it
 *    (the two runs from `ORIGIN` are already known). `bound(from, to)` reads the forward run.
 */

/** A consistent group, with the feasible potential its answers were computed from. */
export interface ConsistentSolveGroup extends ConsistentGroupResult {
  /**
   * `p(u) + w >= p(v)` for every edge `u -> v` of weight `w`, for every point of the group and
   * `ORIGIN`, which is always zero.
   */
  readonly potential: ReadonlyMap<string, Weight>;
  /**
   * The tightest bound from `source` to every point it reaches (`forward`: `t - source`), or from
   * every point to `source` (`backward`: `source - t`), as one memoized single-source run. A point
   * that is not reached is absent (unbounded). Throws a `RangeError` for a `source` that is not a
   * point of the group or `ORIGIN`. The queries of M18 read every entity from these runs.
   */
  readonly distances: (source: string, direction: Direction) => ReadonlyMap<string, Weight>;
  /** The same memoized run with its tree of edges, for the explanations of M19. */
  readonly run: (source: string, direction: Direction) => ShortestPaths;
}

export type SolveGroupResult = ConsistentSolveGroup | InconsistentGroupResult;

export interface SolveResult extends CompileResult<SolveGroupResult> {
  /** The potentials of every consistent group, to warm-start the next `solve`. */
  readonly potential: ReadonlyMap<string, Weight>;
}

/** Stored with a solved result (ADR 0002). Bump it when this file's or `potential.ts`'s answers change. */
export const SOLVER_VERSION = '1';

function nodesOf(edges: readonly Edge[]): Set<string> {
  return new Set(edges.flatMap((edge) => [edge.from, edge.to]));
}

function isInconsistent(edges: readonly Edge[]): boolean {
  return findPotential(nodesOf(edges), edges).status === 'negative_cycle';
}

/**
 * The answers of a consistent group from its feasible potential (`ORIGIN` pinned to zero): the
 * windows and the memoized single-source runs. `solveGroup` finds the potential, and a reader
 * that stored it with the group's graph (M21) restores the same answers here, without solving.
 * `pointIds` are the points of the group, not counting `ORIGIN`.
 */
export function groupFromPotential(
  group: Group,
  pointIds: readonly string[],
  potential: ReadonlyMap<string, Weight>,
): ConsistentSolveGroup {
  const graph = buildGraph(group.edges);
  const up = shortestPaths(graph, potential, ORIGIN, 'forward');
  const down = shortestPaths(graph, potential, ORIGIN, 'backward');
  const runs: Record<Direction, Map<string, ShortestPaths>> = {
    forward: new Map([[ORIGIN, up]]),
    backward: new Map([[ORIGIN, down]]),
  };
  const run = (source: string, direction: Direction): ShortestPaths => {
    if (!potential.has(source)) {
      throw new RangeError(`${source} is not a point of group ${group.id}`);
    }
    const known = runs[direction].get(source);
    if (known !== undefined) {
      return known;
    }
    const reached = shortestPaths(graph, potential, source, direction);
    runs[direction].set(source, reached);
    return reached;
  };
  const distances = (source: string, direction: Direction): ReadonlyMap<string, Weight> =>
    run(source, direction).distances;
  return {
    groupId: group.id,
    status: 'consistent',
    windows: new Map(
      pointIds.map((id) => [
        id,
        pointWindow(up.distances.get(id) ?? null, down.distances.get(id) ?? null),
      ]),
    ),
    bound: (from, to) => {
      if (!potential.has(to)) {
        throw new RangeError(`${to} is not a point of group ${group.id}`);
      }
      return distances(from, 'forward').get(to) ?? null;
    },
    potential,
    distances,
    run,
  };
}

/**
 * Solves one group. `points` is every point of the compile; only this group's events are used.
 * `warm` is a potential from before an edit: a point it lacks starts at zero, and it need not be
 * feasible any more, so the repair only touches the edges the edit made too tight.
 */
export function solveGroup(
  group: Group,
  points: readonly Point[],
  warm?: ReadonlyMap<string, Weight>,
): SolveGroupResult {
  const pointIds = groupPointIds(group, points);
  // Every point takes part, even one with no edge, and the origin is part of every group.
  const ids = [ORIGIN, ...pointIds];
  const found = findPotential(ids, group.edges, warm);
  if (found.status === 'negative_cycle') {
    return {
      groupId: group.id,
      status: 'inconsistent',
      conflictRuleIds: findConflict(
        group.edges,
        found.cycle.map((edge) => edge.ruleId),
        isInconsistent,
      ),
    };
  }

  // Shifting every potential by the same amount keeps it feasible: pin the origin to zero.
  const origin = negateWeight(found.potential.get(ORIGIN) ?? ZERO_WEIGHT);
  const potential = new Map<string, Weight>();
  for (const id of ids) {
    potential.set(id, addWeight(found.potential.get(id) ?? ZERO_WEIGHT, origin));
  }

  return groupFromPotential(group, pointIds, potential);
}

/**
 * Solves every group of a compile, with the same `pendingRuleIds` and `publishable` as the
 * reference solver.
 *
 * Live checking: pass the result of the previous solve as `previous` after any edit, however
 * large, and each group starts from the potentials of its points before the edit. Removing a
 * rule keeps the potential feasible, and adding one lowers only the points it makes too tight, so
 * a single edit costs one pass over the edges plus the repair, not a Bellman-Ford over the
 * graph. Groups that merged or split are handled the same way, because the potentials are kept per
 * point (each group's own `ORIGIN` pinned to zero). An inconsistent group has no potential, so
 * its points start from zero again on the next solve.
 */
export function solve(compiled: CompileOutput, previous?: SolveResult): SolveResult {
  const result = solveCompile(compiled, (group) =>
    solveGroup(group, compiled.points, previous?.potential),
  );
  const potential = new Map<string, Weight>();
  for (const group of result.groups) {
    if (group.status === 'consistent') {
      group.potential.forEach((value, id) => potential.set(id, value));
    }
  }
  return { ...result, potential };
}
