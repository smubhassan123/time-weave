import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { buildGraph, shortestPaths } from './paths';
import type { Direction } from './paths';
import { ORIGIN } from './points';
import { findPotential } from './potential';
import { rationalFromDecimal } from './rational';
import { solveGroupReference } from './reference';
import { solveGroup } from './solve';
import { anyEdge, compiledOf, edgeSpecs, NODES, POINTS, toEdges } from './testing/graphs';
import type { Edge } from './types';
import {
  addWeight,
  compareWeight,
  isNegativeWeight,
  negateWeight,
  weight,
  ZERO_WEIGHT,
} from './weight';
import type { Weight } from './weight';

// Helpers ---------------------------------------------------------------------------------------

const groupOf = (edges: readonly Edge[]) => ({
  id: 'e0',
  eventIds: [...new Set(POINTS.map((point) => point.eventId))],
  edges,
});

/** Edge by edge, `p(u) + w >= p(v)`. */
function isFeasible(potential: ReadonlyMap<string, Weight>, edges: readonly Edge[]): boolean {
  return edges.every((edge) => {
    const [from, to] = [potential.get(edge.from), potential.get(edge.to)];
    return (
      from !== undefined && to !== undefined && compareWeight(addWeight(from, edge.weight), to) >= 0
    );
  });
}

/** The reduced weight of an edge: `w + p(u) - p(v)`. */
function reduced(potential: ReadonlyMap<string, Weight>, edge: Edge): Weight {
  return addWeight(
    edge.weight,
    addWeight(
      potential.get(edge.from) ?? ZERO_WEIGHT,
      negateWeight(potential.get(edge.to) ?? ZERO_WEIGHT),
    ),
  );
}

/** Plain Bellman-Ford from `source`, with no potentials: the oracle for Dijkstra on reduced weights. */
function bellmanFord(
  edges: readonly Edge[],
  source: string,
  direction: Direction,
): Map<string, Weight> {
  const dist = new Map<string, Weight>([[source, ZERO_WEIGHT]]);
  for (let round = 0; round <= NODES.length; round += 1) {
    for (const edge of edges) {
      const [tail, head] = direction === 'forward' ? [edge.from, edge.to] : [edge.to, edge.from];
      const known = dist.get(tail);
      const current = dist.get(head);
      if (known === undefined) {
        continue;
      }
      const candidate = addWeight(known, edge.weight);
      if (current === undefined || compareWeight(candidate, current) < 0) {
        dist.set(head, candidate);
      }
    }
  }
  return dist;
}

function cycleIsNegative(cycle: readonly Edge[]): boolean {
  const contiguous = cycle.every(
    (edge, index) => edge.to === cycle[(index + 1) % cycle.length]?.from,
  );
  return (
    cycle.length > 0 &&
    contiguous &&
    isNegativeWeight(cycle.reduce((sum, edge) => addWeight(sum, edge.weight), ZERO_WEIGHT))
  );
}

// Potentials --------------------------------------------------------------------------------------

describe('findPotential', () => {
  it('is feasible exactly when the reference solver finds the graph consistent', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const edges = toEdges(specs);
        const found = findPotential(NODES, edges);
        const reference = solveGroupReference(groupOf(edges), POINTS).status;
        if (found.status === 'feasible') {
          expect(reference).toBe('consistent');
          expect(isFeasible(found.potential, edges)).toBe(true);
          expect([...found.potential.keys()].sort()).toEqual([...NODES].sort());
        } else {
          expect(reference).toBe('inconsistent');
          expect(cycleIsNegative(found.cycle)).toBe(true);
          expect(found.cycle.every((edge) => edges.includes(edge))).toBe(true);
        }
      }),
      { numRuns: 400 },
    );
  });

  it('reaches points that no date reaches: a floating strict cycle is found', () => {
    const strict = weight(rationalFromDecimal({ unscaled: 0n, scale: 0 }), true);
    const edges: Edge[] = [
      { from: 'a', to: 'b', weight: strict, ruleId: 'r1' },
      {
        from: 'b',
        to: 'a',
        weight: weight(rationalFromDecimal({ unscaled: 0n, scale: 0 }), false),
        ruleId: 'r2',
      },
    ];
    const found = findPotential([], edges);
    expect(found.status).toBe('negative_cycle');
    expect(
      found.status === 'negative_cycle' && found.cycle.map((edge) => edge.ruleId).sort(),
    ).toEqual(['r1', 'r2']);
  });

  it('finds a negative self-loop', () => {
    const loop: Edge = {
      from: 'a',
      to: 'a',
      weight: weight(rationalFromDecimal({ unscaled: 0n, scale: 0 }), true),
      ruleId: 'r',
    };
    expect(findPotential(['a'], [loop])).toEqual({ status: 'negative_cycle', cycle: [loop] });
  });

  it('gives the same verdict from any starting vector, feasible or not', () => {
    const start = fc.array(fc.integer({ min: -30, max: 30 }), {
      minLength: NODES.length,
      maxLength: NODES.length,
    });
    fc.assert(
      fc.property(edgeSpecs, start, (specs, values) => {
        const edges = toEdges(specs);
        const from = new Map(
          NODES.map((id, index) => [
            id,
            weight(rationalFromDecimal({ unscaled: BigInt(values[index] ?? 0), scale: 0 }), false),
          ]),
        );
        const cold = findPotential(NODES, edges);
        const warm = findPotential(NODES, edges, from);
        expect(warm.status).toBe(cold.status);
        if (warm.status === 'feasible') {
          expect(isFeasible(warm.potential, edges)).toBe(true);
        } else {
          expect(cycleIsNegative(warm.cycle)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('repairs a long chain after one more edge by lowering only the points it touches', () => {
    const size = 300;
    const bound = (value: number) =>
      weight(rationalFromDecimal({ unscaled: BigInt(value), scale: 0 }), false);
    const ids = Array.from({ length: size }, (_, i) => `n${String(i).padStart(4, '0')}`);
    const nodes = [ORIGIN, ...ids];
    // Each point is at least one below the one before it, so a pass from nothing lowers all.
    const chain: Edge[] = ids.slice(1).map((to, i) => ({
      from: ids[i] ?? '',
      to,
      weight: bound(-1),
      ruleId: `c${String(i)}`,
    }));
    const full = findPotential(nodes, chain);
    if (full.status !== 'feasible') {
      throw new Error('expected a feasible chain');
    }
    expect(full.updates).toBeGreaterThanOrEqual(size - 1);

    // The edit makes the last point lower still: only that point changes.
    const last = ids[size - 1] ?? '';
    const tighter: Edge = {
      from: ids[size - 2] ?? '',
      to: last,
      weight: bound(-5),
      ruleId: 'tight',
    };
    const edited = [...chain, tighter];
    const warm = findPotential(nodes, edited, full.potential);
    if (warm.status !== 'feasible') {
      throw new Error('expected a feasible graph');
    }
    expect(warm.updates).toBe(1);
    expect(isFeasible(warm.potential, edited)).toBe(true);

    // Removing a rule changes nothing, because the old potential is still feasible.
    const removed = findPotential(nodes, chain.slice(1), full.potential);
    expect(removed.status === 'feasible' && removed.updates).toBe(0);
  });
});

// Reweighting with strict weights -------------------------------------------------------------------

describe('reweighting with strict weights', () => {
  it('keeps every reduced weight at or above zero, and Dijkstra equals Bellman-Ford', () => {
    fc.assert(
      fc.property(edgeSpecs, fc.constantFrom(...NODES), (specs, source) => {
        const compiled = compiledOf(specs);
        for (const group of compiled.groups) {
          const result = solveGroup(group, compiled.points);
          if (result.status !== 'consistent') {
            continue;
          }
          const { potential } = result;
          expect(isFeasible(potential, group.edges)).toBe(true);
          for (const edge of group.edges) {
            expect(compareWeight(reduced(potential, edge), ZERO_WEIGHT)).toBeGreaterThanOrEqual(0);
          }
          const graph = buildGraph(group.edges);
          for (const [start, direction] of [
            [ORIGIN, 'forward'],
            [ORIGIN, 'backward'],
            [source, 'forward'],
            [source, 'backward'],
          ] as const) {
            if (!potential.has(start)) {
              continue;
            }
            expect(shortestPaths(graph, potential, start, direction).distances).toEqual(
              bellmanFord(group.edges, start, direction),
            );
          }
        }
      }),
      { numRuns: 400 },
    );
  });

  it('keeps a strict step: 0 <= X < Y <= 1 reduces to non-negative weights with a strict count', () => {
    const one = rationalFromDecimal({ unscaled: 1n, scale: 0 });
    const zero = rationalFromDecimal({ unscaled: 0n, scale: 0 });
    const edges: Edge[] = [
      { from: ORIGIN, to: 'y', weight: weight(one, false), ruleId: 'y-hi' },
      { from: 'y', to: 'x', weight: weight(zero, true), ruleId: 'order' },
      { from: 'x', to: ORIGIN, weight: weight(zero, false), ruleId: 'x-lo' },
    ];
    const found = findPotential([ORIGIN, 'x', 'y'], edges);
    if (found.status !== 'feasible') {
      throw new Error('expected a feasible graph');
    }
    const graph = buildGraph(edges);
    expect(shortestPaths(graph, found.potential, ORIGIN, 'forward').distances.get('x')).toEqual(
      weight(one, true),
    );
  });
});

describe('random edges, one at a time', () => {
  it('a single edge added to a feasible graph keeps agreeing with the reference solver', () => {
    fc.assert(
      fc.property(edgeSpecs, anyEdge, (specs, extra) => {
        const before = findPotential(NODES, toEdges(specs));
        if (before.status !== 'feasible') {
          return;
        }
        const edges = toEdges([...specs, extra]);
        const warm = findPotential(NODES, edges, before.potential);
        expect(warm.status).toBe(findPotential(NODES, edges).status);
      }),
    );
  });
});
