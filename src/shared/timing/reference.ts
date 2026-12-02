import { ORIGIN } from './points';
import { findConflict, groupPointIds, pointWindow, solveCompile } from './result';
import type { CompileResult, GroupResult } from './result';
import type { CompileOutput, Edge, Group, Point } from './types';
import { addWeight, compareWeight, isNegativeWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * The reference solver (plan 8.4 steps 1 and 2): the simple, trusted oracle that every faster
 * solver is checked against. It closes each group with plain Floyd-Warshall over exact strict
 * weights, so clarity matters here and speed does not.
 */

export type ReferenceResult = CompileResult;

/** Shortest known weight from one point to another; a missing entry is +infinity. */
type Distances = Map<string, Map<string, Weight>>;

function distanceOf(dist: Distances, from: string, to: string): Weight | null {
  return dist.get(from)?.get(to) ?? null;
}

function keepTighter(dist: Distances, from: string, to: string, candidate: Weight): void {
  const known = distanceOf(dist, from, to);
  if (known !== null && compareWeight(candidate, known) >= 0) {
    return;
  }
  const row = dist.get(from) ?? new Map<string, Weight>();
  row.set(to, candidate);
  dist.set(from, row);
}

/** All-pairs shortest paths over `ids` and `edges`. The diagonal starts at zero. */
function close(ids: readonly string[], edges: readonly Edge[]): Distances {
  const dist: Distances = new Map();
  for (const id of ids) {
    keepTighter(dist, id, id, ZERO_WEIGHT);
  }
  for (const edge of edges) {
    keepTighter(dist, edge.from, edge.to, edge.weight);
  }
  for (const via of ids) {
    for (const from of ids) {
      const first = distanceOf(dist, from, via);
      if (first === null) {
        continue;
      }
      for (const to of ids) {
        const second = distanceOf(dist, via, to);
        if (second !== null) {
          keepTighter(dist, from, to, addWeight(first, second));
        }
      }
    }
  }
  return dist;
}

/** A negative diagonal entry is a negative cycle, or a zero-sum cycle with a strict edge. */
function isInconsistent(dist: Distances, ids: readonly string[]): boolean {
  return ids.some((id) => {
    const cycle = distanceOf(dist, id, id);
    return cycle !== null && isNegativeWeight(cycle);
  });
}

/** Solves one group. `points` is every point of the compile; only this group's events are used. */
export function solveGroupReference(group: Group, points: readonly Point[]): GroupResult {
  const pointIds = groupPointIds(group, points);
  // Every point takes part, even one with no edge, and the origin is part of every group.
  const ids = [ORIGIN, ...pointIds];
  const dist = close(ids, group.edges);

  if (isInconsistent(dist, ids)) {
    return {
      groupId: group.id,
      status: 'inconsistent',
      conflictRuleIds: findConflict(
        group.edges,
        group.edges.map((edge) => edge.ruleId),
        (subset) => isInconsistent(close(ids, subset), ids),
      ),
    };
  }
  return {
    groupId: group.id,
    status: 'consistent',
    windows: new Map(
      pointIds.map((id) => [
        id,
        pointWindow(distanceOf(dist, ORIGIN, id), distanceOf(dist, id, ORIGIN)),
      ]),
    ),
    bound: (from, to) => {
      for (const id of [from, to]) {
        if (!ids.includes(id)) {
          throw new RangeError(`${id} is not a point of group ${group.id}`);
        }
      }
      return distanceOf(dist, from, to);
    },
  };
}

/** Solves every group of a compile with the reference closure. */
export function solveReference(compiled: CompileOutput): ReferenceResult {
  return solveCompile(compiled, (group) => solveGroupReference(group, compiled.points));
}
