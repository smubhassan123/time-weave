import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { branchingOrder } from './branching-order';
import type { OrderEdge } from './branching-order';

const [A, B, C, D, E] = ['a', 'b', 'c', 'd', 'e'];
const before = (a: string, b: string): OrderEdge => ({ before: a, after: b });

describe('the branching order of undated events', () => {
  it('draws A before B and A before C as two branches, with no order between B and C', () => {
    const layout = branchingOrder([A, B, C], [before(A, B), before(A, C)]);
    expect(layout.branches).toEqual([
      { ranks: [[A], [B, C]], edges: [before(A, B), before(A, C)] },
    ]);
    expect(layout.alone).toEqual([]);
    // B and C are on one rank and no edge joins them: neither is said to come first.
    const [only] = layout.branches;
    expect(
      only?.edges.some((edge) => [edge.before, edge.after].every((id) => [B, C].includes(id))),
    ).toBe(false);
  });

  it('keeps a branching graph and not a chain, and drops the edge a longer path implies', () => {
    const layout = branchingOrder(
      [A, B, C, D],
      [before(A, B), before(A, C), before(B, D), before(A, D)],
    );
    expect(layout.branches).toEqual([
      { ranks: [[A], [B, C], [D]], edges: [before(A, B), before(A, C), before(B, D)] },
    ]);
  });

  it('puts an event after the longest chain before it', () => {
    const layout = branchingOrder([A, B, C], [before(A, B), before(B, C), before(A, C)]);
    expect(layout.branches[0]?.ranks).toEqual([[A], [B], [C]]);
  });

  it('draws events that no order connects apart, and keeps separate groups separate', () => {
    const layout = branchingOrder([A, B, C, D, E], [before(A, B), before(D, E)]);
    expect(layout.branches.map((group) => group.ranks)).toEqual([
      [[A], [B]],
      [[D], [E]],
    ]);
    expect(layout.alone).toEqual([C]);
  });

  it('keeps what an event outside the list implies', () => {
    // A before X before B: with X left out, A is still before B.
    const layout = branchingOrder([A, B], [before(A, 'x'), before('x', B)]);
    expect(layout.branches).toEqual([{ ranks: [[A], [B]], edges: [before(A, B)] }]);
  });

  it('is empty for no events', () => {
    expect(branchingOrder([], [])).toEqual({ branches: [], alone: [] });
  });
});

describe('the ranks of a branching order (property)', () => {
  /** Edges from a lower to a higher index are always acyclic. */
  const graph = fc
    .integer({ min: 1, max: 8 })
    .chain((size) =>
      fc.record({
        size: fc.constant(size),
        pairs: fc.array(fc.tuple(fc.nat(size - 1), fc.nat(size - 1)), { maxLength: 20 }),
      }),
    )
    .map(({ size, pairs }) => ({
      ids: Array.from({ length: size }, (_, index) => `e${String(index)}`),
      edges: pairs
        .filter(([from, to]) => from < to)
        .map(([from, to]) => before(`e${String(from)}`, `e${String(to)}`)),
    }));

  const reaches = (edges: readonly OrderEdge[], from: string, to: string): boolean =>
    edges.some(
      (edge) => edge.before === from && (edge.after === to || reaches(edges, edge.after, to)),
    );

  it('puts every ordered pair on different ranks, and never orders two events of one rank', () => {
    fc.assert(
      fc.property(graph, ({ ids, edges }) => {
        const { branches, alone } = branchingOrder(ids, edges);
        const rankOf = new Map(
          branches.flatMap((group) =>
            group.ranks.flatMap((rank, index) => rank.map((id) => [id, index] as const)),
          ),
        );
        // Every event is drawn once, in a branch or alone.
        expect([...rankOf.keys(), ...alone].sort()).toEqual([...ids].sort());
        for (const first of rankOf.keys()) {
          for (const second of rankOf.keys()) {
            if (first !== second && reaches(edges, first, second)) {
              expect(rankOf.get(first)).toBeLessThan(rankOf.get(second) ?? -1);
            }
            if (first !== second && rankOf.get(first) === rankOf.get(second)) {
              // The same rank means no known order, in either direction.
              expect(reaches(edges, first, second) || reaches(edges, second, first)).toBe(false);
            }
          }
        }
      }),
    );
  });
});
