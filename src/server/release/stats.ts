import 'server-only';

import type { CompileOutput } from '@/shared/timing';

/** How big a build was (plan 13.3, observability), and the numbers the group-size limit checks. */
export interface BuildStats {
  readonly groups: number;
  readonly totalPoints: number;
  readonly totalEdges: number;
  readonly largestGroupPoints: number;
  /** The edges of the group with the most points. */
  readonly largestGroupEdges: number;
  /** How long the solver ran, in milliseconds (the solver is synchronous, so this is its latency). */
  readonly solveMs: number;
}

/** The sizes of a build, known before the solver runs. */
export type BuildSize = Omit<BuildStats, 'solveMs'>;

/** Counts points as `groupPoints` does (an event's start and end), in one pass over the points. */
export function buildStats(compiled: CompileOutput): BuildSize {
  const groupOfEvent = new Map<string, number>();
  for (const [index, group] of compiled.groups.entries()) {
    for (const eventId of group.eventIds) {
      groupOfEvent.set(eventId, index);
    }
  }
  const points = compiled.groups.map(() => 0);
  for (const point of compiled.points) {
    const index = groupOfEvent.get(point.eventId);
    if (index !== undefined) {
      points[index] = (points[index] ?? 0) + 1;
    }
  }
  let largest = { points: 0, edges: 0 };
  for (const [index, group] of compiled.groups.entries()) {
    const count = points[index] ?? 0;
    if (count > largest.points) {
      largest = { points: count, edges: group.edges.length };
    }
  }
  return {
    groups: compiled.groups.length,
    totalPoints: points.reduce((sum, count) => sum + count, 0),
    totalEdges: compiled.groups.reduce((sum, group) => sum + group.edges.length, 0),
    largestGroupPoints: largest.points,
    largestGroupEdges: largest.edges,
  };
}
