import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compileRules } from './compile';
import { ORIGIN } from './points';
import { solveGroupReference, solveReference } from './reference';
import type { ConsistentGroupResult } from './result';
import { SOLVER_VERSION, groupFromPotential, solve, solveGroup } from './solve';
import type { SolveGroupResult, SolveResult } from './solve';
import { decided } from './testing/decided';
import { fixtures } from './testing/fixtures';
import { compiledOf, edgeSpecs, anyEdge, POINTS } from './testing/graphs';
import type { EdgeSpec } from './testing/graphs';
import { input } from './testing/input';
import { before, endpointDateAt, instant, occurrenceDateAt, ref } from './testing/rules';
import { eventId, syntheticInput } from './testing/synthetic';
import type { CompileInput, CompileOutput, Group, Point } from './types';
import { ZERO_WEIGHT } from './weight';

// Helpers ---------------------------------------------------------------------------------------

const compile = (extra: Partial<CompileInput>): CompileOutput =>
  compileRules(input({ events: [], ...extra }));

function groupOf(compiled: CompileOutput, id: string): Group {
  const group = compiled.groups.find((candidate) => candidate.id === id);
  if (group === undefined) {
    throw new Error(`no group ${id}`);
  }
  return group;
}

/** The reference solver's verdict on only the edges of `ruleIds`, over only the points they use. */
function referenceOnRules(
  compiled: CompileOutput,
  group: Group,
  ruleIds: readonly string[],
): 'consistent' | 'inconsistent' {
  const edges = group.edges.filter((edge) => ruleIds.includes(edge.ruleId));
  const used = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const points: Point[] = compiled.points.filter((point) => used.has(point.id));
  const subset: Group = { id: group.id, eventIds: points.map((point) => point.eventId), edges };
  return solveGroupReference(subset, points).status;
}

/** The conflict is incompatible and irreducible, judged by the reference solver. */
function expectConflict(compiled: CompileOutput, result: SolveGroupResult): void {
  if (result.status !== 'inconsistent') {
    throw new Error('expected an inconsistent group');
  }
  const group = groupOf(compiled, result.groupId);
  const conflict = result.conflictRuleIds;
  expect(conflict).toEqual([...conflict].sort());
  expect(conflict.length).toBeGreaterThan(0);
  expect(referenceOnRules(compiled, group, conflict)).toBe('inconsistent');
  for (const dropped of conflict) {
    const rest = conflict.filter((ruleId) => ruleId !== dropped);
    expect(referenceOnRules(compiled, group, rest)).toBe('consistent');
  }
}

/** Every bound between two nodes of a group, or a spread of them when there are many. */
function pairsOf(nodes: readonly string[]): [string, string][] {
  const step = nodes.length > 24 ? 7 : 1;
  return nodes.flatMap((from, i) =>
    nodes.filter((_, j) => (i + j) % step === 0).map((to): [string, string] => [from, to]),
  );
}

function expectBoundsEqual(actual: ConsistentGroupResult, expected: ConsistentGroupResult): void {
  for (const [from, to] of pairsOf([ORIGIN, ...expected.windows.keys()])) {
    expect(actual.bound(from, to)).toEqual(expected.bound(from, to));
  }
}

/** The production result says what the reference solver says, for every group. */
function expectSameAsReference(compiled: CompileOutput, actual: SolveResult): void {
  const expected = solveReference(compiled);
  expect(actual.publishable).toBe(expected.publishable);
  expect(actual.pendingRuleIds).toEqual(expected.pendingRuleIds);
  expect(actual.groups.map((g) => [g.groupId, g.status, g.pendingRuleIds])).toEqual(
    expected.groups.map((g) => [g.groupId, g.status, g.pendingRuleIds]),
  );
  actual.groups.forEach((group, index) => {
    const reference = expected.groups[index];
    if (group.status === 'inconsistent') {
      expectConflict(compiled, group);
    } else if (reference?.status === 'consistent') {
      expect(group.windows).toEqual(reference.windows);
      expectBoundsEqual(group, reference);
    }
  });
}

describe('SOLVER_VERSION', () => {
  it('is recorded as a string', () => {
    expect(SOLVER_VERSION).toBe('1');
  });
});

// Equivalence on the hand fixtures ----------------------------------------------------------------

describe('equivalence with the reference solver on the hand fixtures', () => {
  for (const [name, fixture] of Object.entries(fixtures)) {
    it(name, () => {
      const compiled = compile(fixture);
      expectSameAsReference(compiled, solve(compiled));
    });
  }

  it('keeps the exact group results of the reference solver for its own conflict fixtures', () => {
    const result = solve(compile(fixtures.floatingCycle));
    expect(result.groups).toEqual([
      {
        groupId: 'a',
        status: 'inconsistent',
        conflictRuleIds: ['a-b', 'b-a', 'builtin:momentary:a', 'builtin:momentary:b'],
        pendingRuleIds: [],
      },
    ]);
  });
});

describe('restoring a group from its stored potential', () => {
  for (const [name, fixture] of Object.entries(fixtures)) {
    it(`answers as the solve did, without solving again: ${name}`, () => {
      const compiled = compile(fixture);
      for (const solved of solve(compiled).groups) {
        if (solved.status !== 'consistent') {
          continue;
        }
        const group = groupOf(compiled, solved.groupId);
        const restored = groupFromPotential(group, [...solved.windows.keys()], solved.potential);
        expect(restored.windows).toEqual(solved.windows);
        expectBoundsEqual(restored, solved);
      }
    });
  }
});

// Random graphs ---------------------------------------------------------------------------------

describe('equivalence with the reference solver on random graphs', () => {
  it('gives the same status, windows, bounds, and valid conflicts', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        expectSameAsReference(compiled, solve(compiled));
      }),
      { numRuns: 400 },
    );
  });

  it('is the same for any order of the edges and the points', () => {
    fc.assert(
      fc.property(
        edgeSpecs.chain((specs) =>
          fc.record({
            specs: fc.constant(specs),
            shuffled: fc.shuffledSubarray(specs, { minLength: specs.length }),
            points: fc.shuffledSubarray(POINTS, { minLength: POINTS.length }),
          }),
        ),
        ({ specs, shuffled, points }) => {
          const base = compiledOf(specs);
          const other: CompileOutput = {
            ...base,
            points,
            groups: base.groups.map((group) => ({ ...group, edges: [...group.edges].reverse() })),
            edges: compiledOf(shuffled).edges,
          };
          expect(decided(solve(other))).toEqual(decided(solve(base)));
        },
      ),
    );
  });

  it('returns the potential of each consistent group, with the origin at zero', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const result = solve(compiledOf(specs));
        for (const group of result.groups) {
          if (group.status === 'consistent') {
            expect(group.potential.get(ORIGIN)).toEqual(ZERO_WEIGHT);
            expect([...group.potential.keys()].sort()).toEqual(
              [ORIGIN, ...group.windows.keys()].sort(),
            );
          }
        }
      }),
    );
  });

  it('refuses a point that is not in the group, and answers the same bound twice', () => {
    const compiled = compile(fixtures.oneDatedOfTwo);
    const [first] = solve(compiled).groups;
    if (first?.status !== 'consistent') {
      throw new Error('expected a consistent group');
    }
    expect(() => first.bound('a:start', 'nowhere')).toThrow(RangeError);
    expect(() => first.bound('nowhere', 'a:start')).toThrow(RangeError);
    expect(first.bound(ORIGIN, 'a:start')).toEqual(first.bound(ORIGIN, 'a:start'));
  });

  it('remembers each single-source run, and every run equals the reference closure', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const reference = solveReference(compiled);
        solve(compiled).groups.forEach((group, index) => {
          const closure = reference.groups[index];
          if (group.status !== 'consistent' || closure?.status !== 'consistent') {
            return;
          }
          for (const source of [ORIGIN, ...group.windows.keys()]) {
            const forward = group.distances(source, 'forward');
            const backward = group.distances(source, 'backward');
            expect(group.distances(source, 'forward')).toBe(forward);
            expect(group.distances(source, 'backward')).toBe(backward);
            for (const point of [ORIGIN, ...group.windows.keys()]) {
              expect(forward.get(point) ?? null).toEqual(closure.bound(source, point));
              expect(backward.get(point) ?? null).toEqual(closure.bound(point, source));
            }
          }
          expect(() => group.distances('nowhere', 'forward')).toThrow(RangeError);
        });
      }),
    );
  });

  it('solves one group directly', () => {
    const compiled = compile(fixtures.strictUndatedCycle);
    expect(solveGroup(groupOf(compiled, 'a'), compiled.points).status).toBe('inconsistent');
  });
});

// One dominant large group ------------------------------------------------------------------------

describe('one dominant large group', () => {
  const dataset = syntheticInput({ events: 46, entities: 6 });

  it('joins most events into one group, and matches the reference solver', () => {
    const compiled = compileRules(dataset);
    const [largest] = [...compiled.groups].sort((a, b) => b.eventIds.length - a.eventIds.length);
    expect(largest?.eventIds.length).toBeGreaterThan(dataset.events.length * 0.9);
    expectSameAsReference(compiled, solve(compiled));
  });

  it('names a valid conflict inside the large group', () => {
    const contradiction: CompileInput = {
      ...dataset,
      rules: [
        ...dataset.rules,
        { id: 'pin-10', rule: endpointDateAt(ref(eventId(10), 'start'), instant('8640000')) },
        { id: 'pin-20', rule: endpointDateAt(ref(eventId(20), 'start'), instant('17280000')) },
        { id: 'swap', rule: before(eventId(20), eventId(10)) },
      ],
    };
    const compiled = compileRules(contradiction);
    const result = solve(compiled);
    expect(result.publishable).toBe(false);
    const inconsistent = result.groups.filter((group) => group.status === 'inconsistent');
    expect(inconsistent).toHaveLength(1);
    for (const group of inconsistent) {
      expectConflict(compiled, group);
      expect(group.conflictRuleIds).toContain('swap');
    }
  });
});

// Incremental updates -----------------------------------------------------------------------------

describe('incremental solving equals a full re-solve', () => {
  type Edit =
    | { readonly kind: 'add'; readonly spec: EdgeSpec }
    | { readonly kind: 'remove'; readonly rule: number };

  const edit: fc.Arbitrary<Edit> = fc.oneof(
    anyEdge.map((spec): Edit => ({ kind: 'add', spec })),
    fc.integer({ min: 0, max: 9 }).map((rule): Edit => ({ kind: 'remove', rule })),
  );

  it('after every edit of a random sequence', () => {
    fc.assert(
      fc.property(edgeSpecs, fc.array(edit, { maxLength: 10 }), (initial, edits) => {
        let specs = initial;
        let live = solve(compiledOf(specs));
        for (const step of edits) {
          specs =
            step.kind === 'add'
              ? [...specs, step.spec]
              : specs.filter((spec) => spec.rule !== step.rule);
          const compiled = compiledOf(specs);
          live = solve(compiled, live);
          expectSameAsReference(compiled, live);
          expect(decided(live)).toEqual(decided(solve(compiled)));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('when rules join and split groups, and a contradiction is added and removed', () => {
    const apart = compile(fixtures.pendingInOwnGroup);
    const base = solve(apart);
    expect(base.groups.map((group) => group.groupId)).toEqual(['a', 'z']);

    const rules = (...extra: ReturnType<typeof entry>[]) => [
      { id: 'a-at', rule: occurrenceDateAt('a', instant('5')) },
      ...extra,
    ];
    const entry = (id: string, rule: CompileInput['rules'][number]['rule']) => ({ id, rule });
    const steps: Partial<CompileInput>[] = [
      { events: fixtures.pendingInOwnGroup.events, rules: rules(entry('join', before('a', 'z'))) },
      {
        events: fixtures.pendingInOwnGroup.events,
        rules: rules(entry('join', before('a', 'z')), entry('back', before('z', 'a'))),
      },
      { events: fixtures.pendingInOwnGroup.events, rules: rules() },
    ];
    let live = base;
    const statuses: string[][] = [];
    for (const step of steps) {
      const compiled = compile(step);
      live = solve(compiled, live);
      expectSameAsReference(compiled, live);
      statuses.push(live.groups.map((group) => `${group.groupId}:${group.status}`));
    }
    expect(statuses).toEqual([
      ['a:consistent'],
      ['a:inconsistent'],
      ['a:consistent', 'z:consistent'],
    ]);
  });
});
