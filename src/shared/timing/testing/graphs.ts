import fc from 'fast-check';

import { groupEvents } from '../groups';
import { ORIGIN } from '../points';
import { rationalFromDecimal } from '../rational';
import type { CompileOutput, Edge, Point } from '../types';
import { weight } from '../weight';

/**
 * Random point graphs for the solver tests: six events with a start and an end each, plus the
 * origin, and edges that carry rule ids shared between a few edges.
 */

const EVENT_IDS = ['e0', 'e1', 'e2', 'e3', 'e4', 'e5'];

export const POINTS: Point[] = EVENT_IDS.flatMap((eventId) =>
  (['start', 'end'] as const).map((endpoint) => ({
    id: `${eventId}:${endpoint}`,
    eventId,
    endpoint,
  })),
);

export const NODES = [ORIGIN, ...POINTS.map((point) => point.id)];

export interface EdgeSpec {
  readonly from: string;
  readonly to: string;
  readonly weight: ReturnType<typeof weight>;
  /** Edges with the same rule number belong to one rule, as the two edges of a bound do. */
  readonly rule: number;
}

const ruleNumber = fc.integer({ min: 0, max: 9 });
const node = fc.constantFrom(...NODES);

/** Any edge at all, so most graphs with a few of them are inconsistent. */
export const anyEdge: fc.Arbitrary<EdgeSpec> = fc
  .record({
    from: node,
    to: node,
    unscaled: fc.integer({ min: -12, max: 12 }),
    scale: fc.constantFrom(0, 1, 2),
    strict: fc.boolean(),
    rule: ruleNumber,
  })
  .map(({ from, to, unscaled, scale, strict, rule }) => ({
    from,
    to,
    weight: weight(rationalFromDecimal({ unscaled: BigInt(unscaled), scale }), strict),
    rule,
  }));

/**
 * Edges that a hidden assignment of the nodes satisfies, many of them tight (and open ones just
 * short of tight), so every graph of them is consistent and has real windows.
 */
export const feasibleEdges: fc.Arbitrary<EdgeSpec[]> = fc
  .tuple(
    fc.array(fc.integer({ min: -20, max: 20 }), {
      minLength: NODES.length,
      maxLength: NODES.length,
    }),
    fc.array(
      fc.record({
        from: fc.integer({ min: 0, max: NODES.length - 1 }),
        to: fc.integer({ min: 0, max: NODES.length - 1 }),
        slack: fc.constantFrom(0, 0, 1, 5, 15),
        strict: fc.boolean(),
        rule: ruleNumber,
      }),
      { maxLength: 24 },
    ),
  )
  .map(([hidden, edges]) =>
    edges.map(({ from, to, slack, strict, rule }) => ({
      from: NODES[from] ?? ORIGIN,
      to: NODES[to] ?? ORIGIN,
      weight: weight(
        rationalFromDecimal({
          unscaled: BigInt(10 * ((hidden[to] ?? 0) - (hidden[from] ?? 0)) + slack),
          scale: 1,
        }),
        // A strict bound needs room: tight ones would leave no assignment.
        strict && slack > 0,
      ),
      rule,
    })),
  );

/** A mix of both, so about half the graphs are consistent. */
export const edgeSpecs: fc.Arbitrary<EdgeSpec[]> = fc.oneof(
  feasibleEdges,
  fc.array(anyEdge, { maxLength: 10 }),
);

/**
 * The graphs a compile can make: `edgeSpecs` without an edge from the origin to itself, which
 * no rule produces and which belongs to no group, so no solver sees it.
 */
export const compileEdgeSpecs: fc.Arbitrary<EdgeSpec[]> = edgeSpecs.map((specs) =>
  specs.filter((spec) => spec.from !== ORIGIN || spec.to !== ORIGIN),
);

export const ruleIdOf = (spec: EdgeSpec): string => `r${String(spec.rule)}`;

export const toEdges = (specs: readonly EdgeSpec[]): Edge[] =>
  specs.map((spec) => ({
    from: spec.from,
    to: spec.to,
    weight: spec.weight,
    ruleId: ruleIdOf(spec),
  }));

/** The compile of these edges: the points above grouped by the edges between their events. */
export function compiledOf(specs: readonly EdgeSpec[]): CompileOutput {
  const edges = toEdges(specs);
  return {
    points: POINTS,
    edges,
    rules: [],
    groups: groupEvents(POINTS, edges),
    pendingRuleIds: [],
    issues: [],
  };
}
