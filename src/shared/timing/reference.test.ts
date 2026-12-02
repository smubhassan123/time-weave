import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { TimingRule } from '@/shared/model';

import { compileRules } from './compile';
import { ORIGIN } from './points';
import { addRational, compareRational, parseRational, rationalFromDecimal } from './rational';
import { solveGroupReference, solveReference, toNumrangeBounds } from './reference';
import type {
  ConsistentGroupResult,
  EndpointWindow,
  GroupResult,
  ReferenceResult,
} from './reference';
import { input } from './testing/input';
import {
  before,
  containment,
  endpointDateAt,
  endpointOrder,
  equality,
  gap,
  instant,
  occurrenceDateAt,
  pendingDate,
  ref,
} from './testing/rules';
import type { CompileInput, CompileOutput, Edge, Group, Point } from './types';
import { compareWeight, weight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

// Helpers ---------------------------------------------------------------------------------------

const momentary = (...ids: string[]) => ids.map((id) => ({ id, kind: 'momentary' as const }));
const durations = (...ids: string[]) => ids.map((id) => ({ id, kind: 'duration' as const }));
const named = (rules: Record<string, TimingRule>) =>
  Object.entries(rules).map(([id, rule]) => ({ id, rule }));

const closed = (lower: string, upper: string) => ({
  lower,
  lowerInclusive: true,
  upper,
  upperInclusive: true,
});
const dayOne = { lower: '0', lowerInclusive: true, upper: '86400', upperInclusive: false };

function compile(extra: Partial<CompileInput>): CompileOutput {
  return compileRules(input({ events: [], ...extra }));
}

function consistent(result: GroupResult | undefined): ConsistentGroupResult {
  if (result?.status !== 'consistent') {
    throw new Error('expected a consistent group');
  }
  return result;
}

/** A window in PostgreSQL range text (ADR 0003): `[0,86400)`, `(,100)`, `(,)`. */
function text(window: EndpointWindow | undefined): string {
  if (window === undefined) {
    return 'missing';
  }
  const bounds = toNumrangeBounds(window);
  return `${bounds.lowerInclusive ? '[' : '('}${bounds.lower ?? ''},${bounds.upper ?? ''}${bounds.upperInclusive ? ']' : ')'}`;
}

/** Every point's window of the one group of a compile, as range text. */
function windowsOf(result: ReferenceResult): Record<string, string> {
  const [group, ...rest] = result.groups;
  expect(rest).toEqual([]);
  return Object.fromEntries(
    [...consistent(group).windows].map(([id, window]) => [id, text(window)]),
  );
}

function conflictOf(result: ReferenceResult): readonly string[] {
  const [group, ...rest] = result.groups;
  expect(rest).toEqual([]);
  if (group?.status !== 'inconsistent') {
    throw new Error('expected an inconsistent group');
  }
  return group.conflictRuleIds;
}

const solve = (extra: Partial<CompileInput>) => solveReference(compile(extra));

// Hand-proven fixtures: plan 14.1 engine rows -----------------------------------------------------

describe('plan 14.1 engine rows', () => {
  it('same-day order: two unknown instants within one day and A < B are consistent', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({
        'a-day': occurrenceDateAt('a', dayOne),
        'b-day': occurrenceDateAt('b', dayOne),
        order: before('a', 'b'),
      }),
    });
    expect(result.publishable).toBe(true);
    // Exact instants stay unknown, and the order shows as an exclusive side on each.
    expect(windowsOf(result)).toEqual({
      'a:start': '[0,86400)',
      'a:end': '[0,86400)',
      'b:start': '(0,86400)',
      'b:end': '(0,86400)',
    });
    const [group] = result.groups;
    expect(consistent(group).bound('a:end', 'b:start')).toEqual(
      weight(parseRational('86400'), true),
    );
  });

  it('strict contradiction: the same exact instant and A < B', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({
        'a-at': occurrenceDateAt('a', instant('0')),
        'b-at': occurrenceDateAt('b', instant('0')),
        order: before('a', 'b'),
      }),
    });
    expect(result.publishable).toBe(false);
    expect(conflictOf(result)).toEqual(['a-at', 'b-at', 'order']);
  });

  it('floating cycle: undated A < B < A is found with no date anchor', () => {
    const compiled = compile({
      events: momentary('a', 'b'),
      rules: named({ 'a-b': before('a', 'b'), 'b-a': before('b', 'a') }),
    });
    expect(compiled.edges.some((edge) => edge.from === ORIGIN || edge.to === ORIGIN)).toBe(false);
    expect(conflictOf(solveReference(compiled))).toEqual([
      'a-b',
      'b-a',
      'builtin:momentary:a',
      'builtin:momentary:b',
    ]);
  });

  it('non-strict cycle: A equals B is allowed', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({ same: equality(ref('a', 'start'), ref('b', 'start')) }),
    });
    expect(result.publishable).toBe(true);
    const [group] = result.groups;
    expect(consistent(group).bound('a:start', 'b:start')).toEqual(ZERO_WEIGHT);
    expect(consistent(group).bound('b:start', 'a:start')).toEqual(ZERO_WEIGHT);
  });

  it('gap contradiction: A at 0, B at 10, and a gap of at least 20', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({
        'a-at': occurrenceDateAt('a', instant('0')),
        'b-at': occurrenceDateAt('b', instant('10')),
        far: gap('a', 'b', { unit: 'seconds', min: '20', max: null }),
      }),
    });
    expect(conflictOf(result)).toEqual(['a-at', 'b-at', 'far']);
  });

  it('open bounds: X strictly before a known instant keeps an exclusive upper bound', () => {
    const result = solve({
      events: momentary('x', 'known'),
      rules: named({
        'known-at': occurrenceDateAt('known', instant('100')),
        order: before('x', 'known'),
      }),
    });
    expect(windowsOf(result)).toMatchObject({
      'x:start': '(,100)',
      'x:end': '(,100)',
      'known:start': '[100,100]',
    });
  });

  it('partial anchoring: an anchor in a branching group gives only the implied bounds', () => {
    const rules = { 'r-b1': before('root', 'b1'), 'r-b2': before('root', 'b2') };
    const unanchored = solve({ events: momentary('root', 'b1', 'b2'), rules: named(rules) });
    expect(Object.values(windowsOf(unanchored))).toEqual(Array(6).fill('(,)'));

    const anchored = solve({
      events: momentary('root', 'b1', 'b2'),
      rules: named({ ...rules, 'b1-at': occurrenceDateAt('b1', instant('100')) }),
    });
    expect(windowsOf(anchored)).toEqual({
      'b1:start': '[100,100]',
      'b1:end': '[100,100]',
      'b2:start': '(,)',
      'b2:end': '(,)',
      'root:start': '(,100)',
      'root:end': '(,100)',
    });
  });

  it('containment alone connects the two events into one group solved together', () => {
    const result = solve({
      events: durations('inner', 'outer'),
      rules: named({
        within: containment('inner', 'outer'),
        'outer-start': endpointDateAt(ref('outer', 'start'), closed('0', '10')),
        'outer-end': endpointDateAt(ref('outer', 'end'), closed('90', '100')),
      }),
    });
    expect(result.groups).toHaveLength(1);
    expect(windowsOf(result)).toEqual({
      'inner:start': '[0,100)',
      'inner:end': '(0,100]',
      'outer:start': '[0,10]',
      'outer:end': '[90,100]',
    });
  });

  it('ongoing entity: the lifespan has no end point, so no end window', () => {
    const result = solve({
      events: durations('life'),
      entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
      rules: named({ born: endpointDateAt(ref('life', 'start'), closed('0', '10')) }),
    });
    expect(windowsOf(result)).toEqual({ 'life:start': '[0,10]' });
  });

  it('implied existence: a participant is born before the end of the event', () => {
    const badr = {
      events: durations('badr', 'life'),
      entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
      rules: named({ 'badr-end': endpointDateAt(ref('badr', 'end'), closed('0', '10')) }),
    };
    const participation = (impliedRulesEnabled: boolean) => ({
      participations: [
        { id: 'pt', entityId: 'p', eventId: 'badr', roleKey: 'exists', impliedRulesEnabled },
      ],
    });

    const on = solve({ ...badr, ...participation(true) });
    expect(windowsOf(on)).toMatchObject({ 'life:start': '(,10]', 'life:end': '(,)' });
    expect(compile({ ...badr, ...participation(true) }).rules).toContainEqual(
      expect.objectContaining({ id: 'builtin:implied:pt' }),
    );

    // Implied rules off: no constraint, and the two events are not even in one group.
    const off = solve({ ...badr, ...participation(false) });
    expect(off.groups.map((group) => group.groupId)).toEqual(['badr', 'life']);
    const [, life] = off.groups;
    expect(text(consistent(life).windows.get('life:start'))).toBe('(,)');
  });

  it('a pending date rule adds no bound and is listed, never an empty window', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({
        pending: pendingDate(ref('a', 'start')),
        order: before('a', 'b'),
      }),
    });
    expect(result.pendingRuleIds).toEqual(['pending']);
    expect(result.groups.map((group) => group.pendingRuleIds)).toEqual([['pending']]);
    expect(windowsOf(result)['a:start']).toBe('(,)');
    expect(result.publishable).toBe(true);
  });

  it('lists a pending rule with its own group only', () => {
    const result = solve({
      events: momentary('a', 'z'),
      rules: named({ pending: pendingDate(ref('z', 'start')) }),
    });
    expect(result.pendingRuleIds).toEqual(['pending']);
    expect(result.groups.map((group) => [group.groupId, group.pendingRuleIds])).toEqual([
      ['a', []],
      ['z', ['pending']],
    ]);
  });

  it('a compile with issues is not publishable, but consistent windows are still returned', () => {
    const result = solve({
      events: momentary('a'),
      rules: named({ ghost: before('ghost', 'a'), 'a-at': occurrenceDateAt('a', instant('5')) }),
    });
    expect(result.publishable).toBe(false);
    expect(windowsOf(result)['a:start']).toBe('[5,5]');
  });

  it('plan 8.7: 0 <= X < Y <= 1 gives X [0,1) and Y (0,1]', () => {
    const result = solve({
      events: momentary('x', 'y'),
      rules: named({
        'x-in': occurrenceDateAt('x', closed('0', '1')),
        'y-in': occurrenceDateAt('y', closed('0', '1')),
        order: before('x', 'y'),
      }),
    });
    expect(windowsOf(result)).toMatchObject({ 'x:start': '[0,1)', 'y:start': '(0,1]' });
  });
});

describe('acceptance: undated cycles and same-day order pass; no windows after an inconsistency', () => {
  it('passes a non-strict undated cycle and rejects the same cycle made strict', () => {
    const cycle = (strict: boolean) =>
      solve({
        events: momentary('a', 'b', 'c'),
        rules: named({
          ab: endpointOrder(ref('a', 'end'), ref('b', 'start'), strict),
          bc: endpointOrder(ref('b', 'end'), ref('c', 'start'), strict),
          ca: endpointOrder(ref('c', 'end'), ref('a', 'start'), strict),
        }),
      });
    expect(cycle(false).publishable).toBe(true);
    expect(conflictOf(cycle(true))).toEqual([
      'ab',
      'bc',
      'builtin:momentary:a',
      'builtin:momentary:b',
      'builtin:momentary:c',
      'ca',
    ]);
  });

  it('returns no windows field at all for an inconsistent group', () => {
    const result = solve({
      events: momentary('a', 'b'),
      rules: named({ 'a-b': before('a', 'b'), 'b-a': before('b', 'a') }),
    });
    const [group] = result.groups;
    expect(group).toEqual({
      groupId: 'a',
      status: 'inconsistent',
      conflictRuleIds: ['a-b', 'b-a', 'builtin:momentary:a', 'builtin:momentary:b'],
      pendingRuleIds: [],
    });
    expect(group !== undefined && 'windows' in group).toBe(false);
  });

  it('keeps the windows of a consistent group beside an inconsistent one, but is not publishable', () => {
    const result = solve({
      events: momentary('a', 'b', 'c'),
      rules: named({
        'a-b': before('a', 'b'),
        'b-a': before('b', 'a'),
        'c-at': occurrenceDateAt('c', instant('1')),
      }),
    });
    expect(result.groups.map((group) => group.status)).toEqual(['inconsistent', 'consistent']);
    expect(result.publishable).toBe(false);
  });
});

describe('result shape', () => {
  const dated = solve({
    events: momentary('a'),
    rules: named({ 'a-at': occurrenceDateAt('a', instant('7')) }),
  });
  const [group] = dated.groups;

  it('gives each bound kind its model shape (ADR 0003)', () => {
    const point = (
      lower: string | null,
      upper: string | null,
      inclusive = true,
    ): EndpointWindow => ({
      lower: lower === null ? null : parseRational(lower),
      lowerInclusive: lower !== null && inclusive,
      upper: upper === null ? null : parseRational(upper),
      upperInclusive: upper !== null && inclusive,
    });
    expect(toNumrangeBounds(point('7', '7'))).toEqual({
      lower: '7',
      lowerInclusive: true,
      upper: '7',
      upperInclusive: true,
    });
    expect(toNumrangeBounds(point('7', null))).toEqual({
      lower: '7',
      lowerInclusive: true,
      upper: null,
      upperInclusive: false,
    });
    expect(toNumrangeBounds(point(null, '7', false))).toEqual({
      lower: null,
      lowerInclusive: false,
      upper: '7',
      upperInclusive: false,
    });
    expect(toNumrangeBounds(point(null, null))).toEqual({
      lower: null,
      lowerInclusive: false,
      upper: null,
      upperInclusive: false,
    });
    expect(toNumrangeBounds(point('-1.5', '2.25', false))).toEqual({
      lower: '-1.5',
      lowerInclusive: false,
      upper: '2.25',
      upperInclusive: false,
    });
  });

  it('turns a solved singleton into an exact window', () => {
    expect(text(consistent(group).windows.get('a:start'))).toBe('[7,7]');
  });

  it('answers the closure bound between two points, and null when it is unbounded', () => {
    const two = solve({
      events: momentary('a', 'b'),
      rules: named({ 'a-at': occurrenceDateAt('a', instant('7')) }),
    });
    const [first, second] = two.groups;
    expect(consistent(first).bound(ORIGIN, 'a:start')).toEqual(weight(parseRational('7'), false));
    expect(consistent(second).bound(ORIGIN, 'b:start')).toBeNull();
  });

  it('refuses a point that is not in the group', () => {
    expect(() => consistent(group).bound('a:start', 'nowhere')).toThrow(RangeError);
  });

  it('is the same for any input order', () => {
    const compiled = compile({
      events: momentary('a', 'b', 'c'),
      rules: named({
        'a-b': before('a', 'b'),
        'b-c': before('b', 'c'),
        'c-at': occurrenceDateAt('c', instant('9')),
      }),
    });
    const reversed: CompileOutput = {
      ...compiled,
      points: [...compiled.points].reverse(),
      groups: [...compiled.groups].reverse().map((g) => ({ ...g, edges: [...g.edges].reverse() })),
      pendingRuleIds: [...compiled.pendingRuleIds].reverse(),
    };
    const everything = (result: ReferenceResult) => ({
      publishable: result.publishable,
      pendingRuleIds: result.pendingRuleIds,
      groups: result.groups.map((group) =>
        summary(group, group.status === 'consistent' ? [ORIGIN, ...group.windows.keys()] : []),
      ),
    });
    expect(everything(solveReference(reversed))).toEqual(everything(solveReference(compiled)));
  });
});

// Random small networks ---------------------------------------------------------------------------

const NAMES = ['p0', 'p1', 'p2', 'p3'];
const POINT_IDS = NAMES.map((name) => `${name}:start`);
const NODES = [ORIGIN, ...POINT_IDS];

const POINTS: Point[] = NAMES.map((name) => ({
  id: `${name}:start`,
  eventId: name,
  endpoint: 'start',
}));

interface Spec {
  readonly from: string;
  readonly to: string;
  readonly weight: Weight;
}

const specArbitrary: fc.Arbitrary<Spec> = fc
  .record({
    from: fc.constantFrom(...NODES),
    to: fc.constantFrom(...NODES),
    unscaled: fc.integer({ min: -12, max: 12 }),
    scale: fc.constantFrom(0, 1),
    strict: fc.boolean(),
  })
  .map(({ from, to, unscaled, scale, strict }) => ({
    from,
    to,
    weight: weight(rationalFromDecimal({ unscaled: BigInt(unscaled), scale }), strict),
  }));

const networkArbitrary = fc.array(specArbitrary, { maxLength: 8 });

/** One group over `p0..p3`, each edge its own rule `r<index>`. */
function groupOf(specs: readonly Spec[]): Group {
  const edges: Edge[] = specs.map((spec, index) => ({ ...spec, ruleId: `r${String(index)}` }));
  return { id: 'p0', eventIds: NAMES, edges };
}

const solveGroup = (specs: readonly Spec[], points: readonly Point[] = POINTS): GroupResult =>
  solveGroupReference(groupOf(specs), points);

/** What a group solve decided, written so two solves can be compared with `toEqual`. */
function summary(result: GroupResult, nodes: readonly string[] = NODES): unknown {
  if (result.status === 'inconsistent') {
    return result;
  }
  const bounds = nodes.flatMap((from) => nodes.map((to) => result.bound(from, to)));
  return { groupId: result.groupId, windows: [...result.windows], bounds };
}

/** True when `inner` is contained in `outer`, side by side. */
function within(inner: EndpointWindow, outer: EndpointWindow): boolean {
  const lowerOk =
    outer.lower === null ||
    (inner.lower !== null &&
      (compareRational(inner.lower, outer.lower) > 0 ||
        (compareRational(inner.lower, outer.lower) === 0 &&
          (inner.lowerInclusive ? outer.lowerInclusive : true))));
  const upperOk =
    outer.upper === null ||
    (inner.upper !== null &&
      (compareRational(inner.upper, outer.upper) < 0 ||
        (compareRational(inner.upper, outer.upper) === 0 &&
          (inner.upperInclusive ? outer.upperInclusive : true))));
  return lowerOk && upperOk;
}

/** `a` is at least as tight as `b`; a missing bound is infinity. */
const tighter = (a: Weight | null, b: Weight | null): boolean =>
  b === null || (a !== null && compareWeight(a, b) <= 0);

describe('property tests on random networks', () => {
  it('does not depend on the order of edges or points', () => {
    fc.assert(
      fc.property(
        networkArbitrary.chain((specs) =>
          fc.record({
            specs: fc.constant(specs),
            shuffledEdges: fc.shuffledSubarray(specs, {
              minLength: specs.length,
              maxLength: specs.length,
            }),
            shuffledPoints: fc.shuffledSubarray(POINTS, {
              minLength: POINTS.length,
              maxLength: POINTS.length,
            }),
          }),
        ),
        ({ specs, shuffledEdges, shuffledPoints }) => {
          const base = groupOf(specs);
          // The rule ids follow each edge, so shuffling keeps every edge's identity.
          const shuffled: Group = {
            ...base,
            edges: shuffledEdges.map((spec) => {
              const index = specs.indexOf(spec);
              return { ...spec, ruleId: `r${String(index)}` };
            }),
          };
          expect(summary(solveGroupReference(shuffled, shuffledPoints))).toEqual(
            summary(solveGroupReference(base, POINTS)),
          );
        },
      ),
    );
  });

  it('only narrows when an edge is added, and stays inconsistent once inconsistent', () => {
    fc.assert(
      fc.property(networkArbitrary, specArbitrary, (specs, extra) => {
        const narrow = solveGroup(specs);
        const wide = solveGroup([...specs, extra]);
        if (narrow.status === 'inconsistent') {
          expect(wide.status).toBe('inconsistent');
          return;
        }
        if (wide.status === 'inconsistent') {
          return;
        }
        for (const [id, window] of wide.windows) {
          const old = narrow.windows.get(id);
          expect(old !== undefined && within(window, old)).toBe(true);
        }
        for (const from of NODES) {
          for (const to of NODES) {
            expect(tighter(wide.bound(from, to), narrow.bound(from, to))).toBe(true);
          }
        }
      }),
    );
  });

  it('is unchanged by an edge no tighter than the closure already says', () => {
    fc.assert(
      fc.property(
        networkArbitrary,
        fc.constantFrom(...NODES),
        fc.constantFrom(...NODES),
        fc.integer({ min: 0, max: 3 }),
        (specs, from, to, slack) => {
          const base = solveGroup(specs);
          if (base.status === 'inconsistent') {
            return;
          }
          const known = base.bound(from, to);
          if (known === null) {
            return;
          }
          // Looser by `slack` seconds, or when slack is 0 by one strict step at most.
          const loose: Weight = {
            value: addRational(known.value, { num: BigInt(slack), den: 1n }),
            strict: slack === 0 && known.strict > 0n ? known.strict - 1n : known.strict,
          };
          expect(summary(solveGroup([...specs, { from, to, weight: loose }]))).toEqual(
            summary(base),
          );
        },
      ),
    );
  });

  it('names a conflict that is incompatible and irreducible', () => {
    fc.assert(
      fc.property(networkArbitrary, (specs) => {
        const result = solveGroup(specs);
        if (result.status === 'consistent') {
          return;
        }
        const keep = (ruleIds: readonly string[]) =>
          specs.filter((_, index) => ruleIds.includes(`r${String(index)}`));
        const conflict = result.conflictRuleIds;
        expect(conflict).toEqual([...conflict].sort());
        expect(solveGroup(keep(conflict)).status).toBe('inconsistent');
        for (const dropped of conflict) {
          const rest = conflict.filter((ruleId) => ruleId !== dropped);
          expect(solveGroup(keep(rest)).status).toBe('consistent');
        }
      }),
    );
  });

  it('includes a point that has no edge, so an isolated point is still solved', () => {
    const result = consistent(solveGroup([]));
    expect([...result.windows.keys()]).toEqual(POINT_IDS);
    expect(result.bound('p0:start', 'p0:start')).toEqual(ZERO_WEIGHT);
  });
});

// Exhaustive oracle -------------------------------------------------------------------------------

describe('exhaustive enumeration of small closed integer networks', () => {
  const BOX = 4;

  const networks = fc.integer({ min: 2, max: 4 }).chain((size) =>
    fc.record({
      size: fc.constant(size),
      edges: fc.array(
        fc.record({
          from: fc.integer({ min: 0, max: size - 1 }),
          to: fc.integer({ min: 0, max: size - 1 }),
          bound: fc.integer({ min: -BOX, max: BOX }),
        }),
        { maxLength: 7 },
      ),
      // Each point is boxed to [lo, hi] inside [-BOX, BOX] by edges to the origin.
      boxes: fc.array(
        fc
          .tuple(fc.integer({ min: -BOX, max: BOX }), fc.integer({ min: -BOX, max: BOX }))
          .map(([a, b]) => (a <= b ? { lo: a, hi: b } : { lo: b, hi: a })),
        { minLength: size, maxLength: size },
      ),
    }),
  );

  it('matches brute force: consistent iff some assignment fits, windows are min and max', () => {
    fc.assert(
      fc.property(networks, ({ size, edges, boxes }) => {
        const names = Array.from({ length: size }, (_, index) => `n${String(index)}`);
        const points: Point[] = names.map((name) => ({
          id: `${name}:start`,
          eventId: name,
          endpoint: 'start',
        }));
        const at = (index: number) => `n${String(index)}:start`;
        const closedWeight = (value: number): Weight =>
          weight(rationalFromDecimal({ unscaled: BigInt(value), scale: 0 }), false);
        const all: Edge[] = [
          ...edges.map((edge, index) => ({
            from: at(edge.from),
            to: at(edge.to),
            weight: closedWeight(edge.bound),
            ruleId: `e${String(index)}`,
          })),
          ...boxes.flatMap((box, index) => [
            {
              from: ORIGIN,
              to: at(index),
              weight: closedWeight(box.hi),
              ruleId: `hi${String(index)}`,
            },
            {
              from: at(index),
              to: ORIGIN,
              weight: closedWeight(-box.lo),
              ruleId: `lo${String(index)}`,
            },
          ]),
        ];
        const group: Group = { id: 'n0', eventIds: names, edges: all };

        // Every integer assignment of the points, checked against every edge.
        const feasible: number[][] = [];
        const values = Array.from({ length: 2 * BOX + 1 }, (_, index) => index - BOX);
        const assign = (prefix: number[]): void => {
          if (prefix.length === size) {
            const holds = edges.every(
              (edge) => (prefix[edge.to] ?? 0) - (prefix[edge.from] ?? 0) <= edge.bound,
            );
            const boxed = boxes.every((box, index) => {
              const value = prefix[index] ?? 0;
              return value >= box.lo && value <= box.hi;
            });
            if (holds && boxed) {
              feasible.push(prefix);
            }
            return;
          }
          for (const value of values) {
            assign([...prefix, value]);
          }
        };
        assign([]);

        const result = solveGroupReference(group, points);
        if (feasible.length === 0) {
          expect(result.status).toBe('inconsistent');
          return;
        }
        const solved = consistent(result);
        names.forEach((_, index) => {
          const column = feasible.map((assignment) => assignment[index] ?? 0);
          const lowest = column.reduce((a, b) => (a < b ? a : b));
          const highest = column.reduce((a, b) => (a > b ? a : b));
          expect(solved.windows.get(at(index))).toEqual({
            lower: { num: BigInt(lowest), den: 1n },
            lowerInclusive: true,
            upper: { num: BigInt(highest), den: 1n },
            upperInclusive: true,
          });
        });
      }),
      { numRuns: 150 },
    );
  });
});
