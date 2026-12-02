import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Derivation } from '@/shared/model';

import { compileRules } from './compile';
import { createExplanations, explainConflict } from './explain';
import { ORIGIN } from './points';
import { compareRational, negateRational, parseRational } from './rational';
import type { Rational } from './rational';
import { solve } from './solve';
import type { SolveResult } from './solve';
import { fixtures } from './testing/fixtures';
import { compiledOf, compileEdgeSpecs as edgeSpecs, NODES } from './testing/graphs';
import { input } from './testing/input';
import { onlyRules } from './testing/only-rules';
import {
  ageAtEvent,
  before,
  endpointDateAt,
  instant,
  occurrenceDateAt,
  ref,
} from './testing/rules';
import type { CompileInput, CompileOutput } from './types';
import { addWeight, compareWeight, isNegativeWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

const compile = (extra: Partial<CompileInput>): CompileOutput =>
  compileRules(input({ events: [], ...extra }));

/** What a chain adds up to: the values, and one strict step for each strict edge. */
function total(derivation: Derivation): Weight {
  return derivation.steps.reduce(
    (sum, step) =>
      addWeight(sum, { value: parseRational(step.value), strict: step.strict ? 1n : 0n }),
    ZERO_WEIGHT,
  );
}

/** Each step starts where the previous one ended. */
function expectChain(derivation: Derivation, from: string, to: string): void {
  expect(derivation.steps[0]?.from ?? from).toBe(from);
  expect(derivation.steps.at(-1)?.to ?? to).toBe(to);
  derivation.steps.forEach((step, index) => {
    if (index > 0) {
      expect(step.from).toBe(derivation.steps[index - 1]?.to);
    }
  });
}

/** The chain adds up to `value`, with a strict step unless the window side is inclusive. */
function expectSide(derivation: Derivation, value: Rational, inclusive: boolean): void {
  const sum = total(derivation);
  expect(compareRational(sum.value, value)).toBe(0);
  expect(sum.strict === 0n).toBe(inclusive);
}

describe('why a life began before an event ended (plan 8.6)', () => {
  // ʿAlī took part in Badr as a combatant, and a combatant exists during the event.
  const compiled = compile({
    events: [
      { id: 'badr', kind: 'duration' },
      { id: 'ali-life', kind: 'duration' },
    ],
    entities: [{ id: 'ali', lifespanEventId: 'ali-life', isOngoing: false }],
    participations: [
      {
        id: 'part-1',
        entityId: 'ali',
        eventId: 'badr',
        roleKey: 'exists',
        impliedRulesEnabled: true,
      },
    ],
  });
  const explanations = createExplanations(compiled, solve(compiled));

  it('cites the participation through the built-in rule, and nothing else', () => {
    const why = explanations.entailment('ali-life:start', 'badr:end', false);
    expect(why).toEqual({
      steps: [
        {
          from: 'badr:end',
          to: 'ali-life:start',
          ruleId: 'builtin:implied:part-1',
          value: '0',
          strict: false,
        },
      ],
      ruleIds: ['builtin:implied:part-1'],
    });
    expect(compiled.rules.find((rule) => rule.id === 'builtin:implied:part-1')).toMatchObject({
      kind: 'implied',
      participationId: 'part-1',
      entityId: 'ali',
    });
  });

  it('has no explanation for what is not entailed', () => {
    // Only existing during the event: not strictly before it ended, nor before it started.
    expect(explanations.entailment('ali-life:start', 'badr:end', true)).toBeNull();
    expect(explanations.entailment('ali-life:start', 'badr:start', false)).toBeNull();
  });
});

describe('rule ids in a chain', () => {
  it('names an author rule by its rule-version id', () => {
    const compiled = compile({
      events: [
        { id: 'x', kind: 'duration' },
        { id: 'y', kind: 'duration' },
      ],
      rules: [{ id: 'rule-version-7', rule: before('x', 'y') }],
    });
    const why = createExplanations(compiled, solve(compiled)).entailment('x:end', 'y:start', true);
    expect(why?.ruleIds).toEqual(['rule-version-7']);
    expect(why?.steps).toEqual([
      { from: 'y:start', to: 'x:end', ruleId: 'rule-version-7', value: '0', strict: true },
    ]);
  });

  it('names a built-in rule by what causes it, and an envelope finds its author rule', () => {
    const compiled = compile({
      events: [
        { id: 'life', kind: 'duration' },
        { id: 'battle', kind: 'momentary' },
      ],
      entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
      rules: [
        { id: 'age-rule', rule: ageAtEvent('life', 'battle', 63, 'hijri') },
        { id: 'battle-at', rule: occurrenceDateAt('battle', instant('0')) },
      ],
    });
    const explanations = createExplanations(compiled, solve(compiled));
    const lower = explanations.bound('life:start', 'lower');
    const envelope = compiled.rules.find(
      (rule) => rule.kind === 'envelope' && lower?.ruleIds.includes(rule.id) === true,
    );
    expect(envelope).toMatchObject({ authorRuleId: 'age-rule', id: 'builtin:envelope:age-rule' });
    expect(lower?.ruleIds).toEqual(['battle-at', 'builtin:envelope:age-rule']);
  });
});

describe('bound explanations', () => {
  const compiled = compile({
    events: [
      { id: 'a', kind: 'momentary' },
      { id: 'b', kind: 'momentary' },
      { id: 'c', kind: 'momentary' },
    ],
    rules: [
      { id: 'a-in', rule: occurrenceDateAt('a', { ...instant('0'), upper: '10' }) },
      { id: 'b-in', rule: occurrenceDateAt('b', { ...instant('20'), upper: '30' }) },
      { id: 'a-b', rule: before('a', 'b') },
    ],
  });
  const result = solve(compiled);
  const explanations = createExplanations(compiled, result);

  it('is the path that gives each finite side, adding up to the bound', () => {
    const upper = explanations.bound('a:start', 'upper');
    expect(upper?.steps).toEqual([
      { from: ORIGIN, to: 'a:start', ruleId: 'a-in', value: '10', strict: false },
    ]);
    expect(upper && total(upper)).toEqual({ value: parseRational('10'), strict: 0n });
    const lower = explanations.bound('b:start', 'lower');
    expect(lower?.steps.map((step) => step.ruleId)).toEqual(['b-in']);
    expect(lower && total(lower)).toEqual({ value: parseRational('-20'), strict: 0n });
  });

  it('goes through other rules when they give the tighter bound', () => {
    // `b` is at most 30 and strictly after `a`, so `a` is below 30 too, but its own bound wins.
    const why = explanations.bound('a:start', 'upper');
    expect(why?.ruleIds).toEqual(['a-in']);
    // `c` has no date: no explanation for either side.
    expect(explanations.bound('c:start', 'upper')).toBeNull();
    expect(explanations.bound('c:start', 'lower')).toBeNull();
  });

  it('chains through the origin when two dated groups are not linked by any rule', () => {
    const apart = compile({
      events: [
        { id: 'a', kind: 'momentary' },
        { id: 'b', kind: 'momentary' },
      ],
      rules: [
        { id: 'a-at', rule: occurrenceDateAt('a', instant('5')) },
        { id: 'b-at', rule: occurrenceDateAt('b', instant('9')) },
      ],
    });
    expect(apart.groups).toHaveLength(2);
    const why = createExplanations(apart, solve(apart)).entailment('a:start', 'b:start', true);
    expect(why?.ruleIds).toEqual(['a-at', 'b-at']);
    expectChain(why ?? { steps: [], ruleIds: [] }, 'b:start', 'a:start');
    expect(why?.steps.map((step) => [step.from, step.to])).toEqual([
      ['b:start', ORIGIN],
      [ORIGIN, 'a:start'],
    ]);
  });

  it('refuses a point of an inconsistent group', () => {
    const broken = compile(fixtures.floatingCycle);
    expect(() => createExplanations(broken, solve(broken)).bound('a:start', 'upper')).toThrow(
      RangeError,
    );
  });
});

describe('conflict explanations', () => {
  const inconsistent = Object.entries(fixtures).filter(([name]) =>
    [
      'strictContradiction',
      'floatingCycle',
      'gapContradiction',
      'strictUndatedCycle',
      'inconsistentBesideConsistent',
    ].includes(name),
  );

  for (const [name, fixture] of inconsistent) {
    it(`${name}: is an incompatible cycle of exactly the conflict's rules, solved alone`, () => {
      const compiled = compile(fixture);
      const result = solve(compiled);
      const group = result.groups.find((candidate) => candidate.status === 'inconsistent');
      expect(group?.status).toBe('inconsistent');
      if (group?.status !== 'inconsistent') {
        return;
      }
      const chain = explainConflict(compiled, group);
      expect(chain.ruleIds).toEqual(group.conflictRuleIds);
      const first = chain.steps[0];
      expectChain(chain, first?.from ?? '', first?.from ?? '');
      expect(isNegativeWeight(total(chain))).toBe(true);
      // The conflict rules and nothing else already have no solution (plan 8.6).
      const alone = solve(onlyRules(compiled, group.conflictRuleIds));
      expect(alone.groups.some((candidate) => candidate.status === 'inconsistent')).toBe(true);
    });
  }

  it('is refused for a group that is not in conflict', () => {
    const compiled = compile(fixtures.sameDayOrder);
    expect(() =>
      explainConflict(compiled, {
        groupId: 'a',
        status: 'inconsistent',
        conflictRuleIds: ['order'],
      }),
    ).toThrow(RangeError);
    expect(() =>
      explainConflict(compiled, {
        groupId: 'nowhere',
        status: 'inconsistent',
        conflictRuleIds: [],
      }),
    ).toThrow(RangeError);
  });

  it('shows a conflict for a date rule and a gap rule that cannot both hold', () => {
    const compiled = compile({
      events: [
        { id: 'a', kind: 'duration' },
        { id: 'b', kind: 'duration' },
      ],
      rules: [
        { id: 'a-end', rule: endpointDateAt(ref('a', 'end'), instant('100')) },
        { id: 'b-start', rule: endpointDateAt(ref('b', 'start'), instant('50')) },
        { id: 'a-b', rule: before('a', 'b') },
      ],
    });
    const group = solve(compiled).groups.find((candidate) => candidate.status === 'inconsistent');
    if (group?.status !== 'inconsistent') {
      throw new Error('expected a conflict');
    }
    expect(explainConflict(compiled, group).ruleIds).toEqual(['a-b', 'a-end', 'b-start']);
  });
});

describe('random graphs', () => {
  const find = (result: SolveResult, id: string) =>
    result.groups.find((group) => group.status === 'consistent' && group.windows.has(id));

  it('has bound chains that add up to the window sides they explain', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const result = solve(compiled);
        const explanations = createExplanations(compiled, result);
        for (const point of compiled.points) {
          const group = find(result, point.id);
          const window = group?.status === 'consistent' ? group.windows.get(point.id) : undefined;
          if (window === undefined) {
            continue;
          }
          const upper = explanations.bound(point.id, 'upper');
          expect(upper === null).toBe(window.upper === null);
          if (upper !== null && window.upper !== null) {
            expectChain(upper, ORIGIN, point.id);
            expectSide(upper, window.upper, window.upperInclusive);
          }
          const lower = explanations.bound(point.id, 'lower');
          expect(lower === null).toBe(window.lower === null);
          if (lower !== null && window.lower !== null) {
            expectChain(lower, point.id, ORIGIN);
            expectSide(lower, negateRational(window.lower), window.lowerInclusive);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('has entailment chains that run from b to a and prove a <= b (or a < b)', () => {
    fc.assert(
      fc.property(
        edgeSpecs,
        fc.constantFrom(...NODES.filter((id) => id !== ORIGIN)),
        fc.constantFrom(...NODES.filter((id) => id !== ORIGIN)),
        fc.boolean(),
        (specs, a, b, strict) => {
          const compiled = compiledOf(specs);
          const result = solve(compiled);
          if (!result.publishable) {
            return;
          }
          const why = createExplanations(compiled, result).entailment(a, b, strict);
          if (why !== null) {
            expectChain(why, b, a);
            const sum = total(why);
            expect(compareWeight(sum, ZERO_WEIGHT) <= (strict ? -1 : 0)).toBe(true);
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  it('has a conflict chain that is a negative cycle of the conflict rules, in every inconsistent graph', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        for (const group of solve(compiled).groups) {
          if (group.status !== 'inconsistent') {
            continue;
          }
          const chain = explainConflict(compiled, group);
          expect(chain.ruleIds).toEqual(group.conflictRuleIds);
          const first = chain.steps[0];
          expectChain(chain, first?.from ?? '', first?.from ?? '');
          expect(isNegativeWeight(total(chain))).toBe(true);
          const alone = solve(onlyRules(compiled, group.conflictRuleIds));
          expect(alone.groups.some((candidate) => candidate.status === 'inconsistent')).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
