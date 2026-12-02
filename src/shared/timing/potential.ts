import type { Edge } from './types';
import { addWeight, compareWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * A feasible potential (plan 8.4 steps 3 and 6): a value `p` per point with `p(u) + w >= p(v)`
 * for every edge `u -> v` of weight `w`. It is the set of distances from a synthetic super-source
 * with a zero-weight edge to every point, so points no date reaches are covered too, and it
 * exists exactly when the graph has no negative cycle (a zero-sum cycle with a strict edge is
 * negative, `isNegativeWeight`).
 *
 * The one implementation is a queue-based Bellman-Ford that starts from any vector. From
 * nothing it is the super-source pass. From the potential of the graph before an edit it only
 * repairs the edges the edit made too tight, which is the incremental update for live checking.
 */

export type PotentialResult =
  | {
      readonly status: 'feasible';
      readonly potential: Map<string, Weight>;
      /** How many times a potential was lowered: the work done, for comparing full and warm. */
      readonly updates: number;
    }
  | {
      readonly status: 'negative_cycle';
      /** A negative cycle, each edge starting where the previous one ends. */
      readonly cycle: readonly Edge[];
    };

/** A cycle of the predecessor edges, or `null`. Every such cycle is negative. */
function predecessorCycle(pred: ReadonlyMap<string, Edge>): Edge[] | null {
  const done = new Set<string>();
  for (const start of pred.keys()) {
    if (done.has(start)) {
      continue;
    }
    const walk = new Map<string, number>();
    const edges: Edge[] = [];
    let node: string | undefined = start;
    while (node !== undefined && !done.has(node)) {
      const seen = walk.get(node);
      if (seen !== undefined) {
        return edges.slice(seen).reverse();
      }
      walk.set(node, edges.length);
      const edge = pred.get(node);
      if (edge !== undefined) {
        edges.push(edge);
      }
      node = edge?.from;
    }
    walk.forEach((_, id) => done.add(id));
  }
  return null;
}

/**
 * Finds a feasible potential of `edges` over `nodes` (and every edge endpoint). `start` holds a
 * potential to begin from, such as the one before an edit; a point it lacks starts at zero. It
 * does not have to be feasible.
 */
export function findPotential(
  nodes: Iterable<string>,
  edges: readonly Edge[],
  start: ReadonlyMap<string, Weight> = new Map(),
): PotentialResult {
  const out = new Map<string, Edge[]>();
  const potential = new Map<string, Weight>();
  const add = (id: string): void => {
    if (!potential.has(id)) {
      potential.set(id, start.get(id) ?? ZERO_WEIGHT);
      out.set(id, []);
    }
  };
  for (const id of nodes) {
    add(id);
  }
  for (const edge of edges) {
    add(edge.from);
    add(edge.to);
    out.get(edge.from)?.push(edge);
  }

  // Every point with an edge that is too tight starts in the queue; nothing else needs a visit.
  const queue: string[] = [];
  const queued = new Set<string>();
  for (const edge of edges) {
    const from = potential.get(edge.from);
    const to = potential.get(edge.to);
    if (
      from !== undefined &&
      to !== undefined &&
      !queued.has(edge.from) &&
      compareWeight(addWeight(from, edge.weight), to) < 0
    ) {
      queue.push(edge.from);
      queued.add(edge.from);
    }
  }

  const pred = new Map<string, Edge>();
  let updates = 0;
  // The predecessor edges are searched for a cycle once per `potential.size` updates. If the
  // graph has a negative cycle, one appears; without it the distances are bounded and the
  // queue empties.
  // (`for ... of` also visits the points pushed while it runs.)
  for (const id of queue) {
    const here = potential.get(id);
    if (here === undefined) {
      continue;
    }
    queued.delete(id);
    for (const edge of out.get(id) ?? []) {
      const candidate = addWeight(here, edge.weight);
      const known = potential.get(edge.to);
      if (known === undefined || compareWeight(candidate, known) >= 0) {
        continue;
      }
      potential.set(edge.to, candidate);
      pred.set(edge.to, edge);
      updates += 1;
      if (!queued.has(edge.to)) {
        queued.add(edge.to);
        queue.push(edge.to);
      }
      if (updates % potential.size === 0) {
        const cycle = predecessorCycle(pred);
        if (cycle !== null) {
          return { status: 'negative_cycle', cycle };
        }
      }
    }
  }
  return { status: 'feasible', potential, updates };
}
