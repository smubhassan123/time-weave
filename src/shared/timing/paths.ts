import { createMinHeap } from '@/shared/helpers';

import type { Edge } from './types';
import { addWeight, compareWeight, negateWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * Single-source shortest paths over a potential (plan 8.4 steps 3 to 5). With a feasible
 * potential `p`, the reduced weight `w + p(u) - p(v)` of every edge is never below zero, so
 * Dijkstra applies. Strict weights stay exact: a weight is an ordered pair (value, strict
 * steps), that ordered group is closed under the subtraction, and "never below zero" means
 * lexicographically.
 */

export interface Graph {
  readonly out: ReadonlyMap<string, readonly Edge[]>;
  readonly into: ReadonlyMap<string, readonly Edge[]>;
}

/** `forward` finds `d(source, t)` for each `t`, `backward` finds `d(t, source)`. */
export type Direction = 'forward' | 'backward';

function append(index: Map<string, Edge[]>, key: string, edge: Edge): void {
  const edges = index.get(key);
  if (edges === undefined) {
    index.set(key, [edge]);
  } else {
    edges.push(edge);
  }
}

export function buildGraph(edges: readonly Edge[]): Graph {
  const out = new Map<string, Edge[]>();
  const into = new Map<string, Edge[]>();
  for (const edge of edges) {
    append(out, edge.from, edge);
    append(into, edge.to, edge);
  }
  return { out, into };
}

function potentialOf(potential: ReadonlyMap<string, Weight>, id: string): Weight {
  const value = potential.get(id);
  if (value === undefined) {
    throw new RangeError(`${id} has no potential`);
  }
  return value;
}

/** One single-source run: the distances, and the edge each reached point was reached by. */
export interface ShortestPaths {
  /** Every point the source reaches, in the original weights. The source itself is at zero. */
  readonly distances: ReadonlyMap<string, Weight>;
  /**
   * The last edge of the shortest path to each reached point other than the source (the edge
   * leaving it, going `backward`). Following them back to the source gives the path.
   */
  readonly via: ReadonlyMap<string, Edge>;
}

/**
 * The shortest distance between `source` and every point it reaches, in the original weights,
 * and the tree of edges that gives them. A point that is not reached is absent (unbounded).
 * `potential` must be feasible for every edge of `graph`, and cover every point on them.
 */
export function shortestPaths(
  graph: Graph,
  potential: ReadonlyMap<string, Weight>,
  source: string,
  direction: Direction,
): ShortestPaths {
  const edgesOf = direction === 'forward' ? graph.out : graph.into;
  const reduced = new Map<string, Weight>([[source, ZERO_WEIGHT]]);
  const via = new Map<string, Edge>();
  const settled = new Set<string>();
  const heap = createMinHeap<{ id: string; dist: Weight }>((a, b) => compareWeight(a.dist, b.dist));
  heap.push({ id: source, dist: ZERO_WEIGHT });
  for (let next = heap.pop(); next !== undefined; next = heap.pop()) {
    if (settled.has(next.id)) {
      continue;
    }
    settled.add(next.id);
    for (const edge of edgesOf.get(next.id) ?? []) {
      const other = direction === 'forward' ? edge.to : edge.from;
      const step = addWeight(
        edge.weight,
        addWeight(potentialOf(potential, edge.from), negateWeight(potentialOf(potential, edge.to))),
      );
      const dist = addWeight(next.dist, step);
      const known = reduced.get(other);
      if (known === undefined || compareWeight(dist, known) < 0) {
        reduced.set(other, dist);
        via.set(other, edge);
        heap.push({ id: other, dist });
      }
    }
  }

  // A reduced path from `a` to `b` is the real one plus `p(a) - p(b)`; take that back out.
  const sourcePotential = potentialOf(potential, source);
  const distances = new Map<string, Weight>();
  for (const [id, dist] of reduced) {
    const here = potentialOf(potential, id);
    distances.set(
      id,
      direction === 'forward'
        ? addWeight(dist, addWeight(here, negateWeight(sourcePotential)))
        : addWeight(dist, addWeight(sourcePotential, negateWeight(here))),
    );
  }
  return { distances, via };
}

/**
 * The edges of the shortest path between `source` and `target`, in the order a walk along the
 * edges takes them: from `source` to `target` going `forward`, from `target` to `source` going
 * `backward`. Empty when `target` is the source. `target` must be a point the run reached.
 */
export function pathEdges(run: ShortestPaths, direction: Direction, target: string): Edge[] {
  const edges: Edge[] = [];
  let edge = run.via.get(target);
  while (edge !== undefined) {
    edges.push(edge);
    edge = run.via.get(direction === 'forward' ? edge.from : edge.to);
  }
  return direction === 'forward' ? edges.reverse() : edges;
}
