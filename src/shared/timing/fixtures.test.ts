import { describe, expect, it } from 'vitest';

import { elapsedToYears } from '@/shared/calendar';
import { editedInput, fixtures, roleProperties } from '@/shared/fixtures';
import type { Cause, Expected, PointRef, ScenarioInput } from '@/shared/fixtures';
import { compareText } from '@/shared/helpers';
import type { Derivation, NumrangeBounds } from '@/shared/model';

import { checkAssignment, findArrangement } from './assignment';
import type { Assignment } from './assignment';
import { compileRules } from './compile';
import { createExplanations, explainConflict } from './explain';
import { createOccupancy } from './occupancy';
import { pointId } from './points';
import { createQueries } from './queries';
import { parseRational } from './rational';
import type { Rational } from './rational';
import { solveReference } from './reference';
import { toNumrange, toNumrangeBounds } from './result';
import type { CompileResult, ConsistentGroupResult } from './result';
import { solve } from './solve';
import type { SolveResult } from './solve';
import { onlyRules } from './testing/only-rules';
import type { CompileInput, CompileOutput } from './types';

/**
 * M13's engine fixtures through the compiler and both solvers (FU-24), and again through a warm
 * production solve after the fixture's edit: consistency, windows and bound kinds, absent points,
 * groups, and conflicts. Then through the M18 queries on the production solve: order answers,
 * entailments, difference bounds, cross-sections, and period membership. Then through M19:
 * the explanation behind every bound, entailment (its `because` cause), and conflict, the
 * example arrangement and the rule checker, and the occupancy of durations.
 */

/** A participation has no id of its own, so it is named by what identifies it. */
const participationId = (entityId: string, eventId: string, roleKey: string) =>
  `${entityId}:${eventId}:${roleKey}`;

/** The compiled rules a cause names directly: its author rules and its participations' rules. */
const causeRuleIds = (cause: Pick<Cause, 'authorRuleIds' | 'participations'>): string[] => [
  ...cause.authorRuleIds,
  ...cause.participations.map(
    (part) => `builtin:implied:${participationId(part.entityId, part.eventId, part.roleKey)}`,
  ),
];

function compileInput(input: ScenarioInput): CompileInput {
  return {
    events: input.events.map((event) => ({ id: event.id, kind: event.version.kind })),
    entities: input.entities.map((entity) => ({
      id: entity.id,
      lifespanEventId: entity.lifespanEventId,
      isOngoing: entity.version.isOngoing,
    })),
    roles: roleProperties,
    participations: input.participations.map((part) => ({
      id: participationId(part.entityId, part.eventId, part.roleKey),
      entityId: part.entityId,
      eventId: part.eventId,
      roleKey: part.roleKey,
      impliedRulesEnabled: part.impliedRulesEnabled,
    })),
    rules: input.rules.map(({ id, rule }) => ({ id, rule })),
  };
}

const idOf = (point: PointRef) => pointId(point.eventId, point.endpoint);

type Solver = (compiled: CompileOutput) => CompileResult;

function check(input: ScenarioInput, expected: Expected, run: Solver): void {
  const compiled = compileRules(compileInput(input));
  // (a) Every rule and participation of a fixture is usable.
  expect(compiled.issues).toEqual([]);
  const result = run(compiled);

  // (b) Consistency.
  expect(result.groups.every((group) => group.status === 'consistent')).toBe(expected.consistent);
  expect(result.publishable).toBe(expected.consistent);

  if (!expected.consistent) {
    const conflicts = result.groups.flatMap((group) =>
      group.status === 'inconsistent' ? [group.conflictRuleIds] : [],
    );
    const { builtIn } = expected.contradiction;
    const needed = causeRuleIds(expected.contradiction);
    // (g) One reported conflict holds every rule and participation the fixture names.
    const conflict = conflicts.find((ids) => needed.every((id) => ids.includes(id)));
    expect(conflict).toBeDefined();
    for (const name of builtIn) {
      expect(conflict?.some((id) => id.startsWith(`builtin:${name}:`))).toBe(true);
    }
    return;
  }

  const solved = new Map<string, ConsistentGroupResult>();
  for (const group of result.groups) {
    if (group.status === 'consistent') {
      for (const eventId of compiled.groups.find((g) => g.id === group.groupId)?.eventIds ?? []) {
        solved.set(eventId, group);
      }
    }
  }
  const groupOf = (point: PointRef): ConsistentGroupResult => {
    const group = solved.get(point.eventId);
    if (group === undefined) {
      throw new Error(`No solved group for event ${point.eventId}`);
    }
    return group;
  };

  // (c) Windows and bound kinds.
  for (const { point, window } of expected.windows ?? []) {
    const found = groupOf(point).windows.get(idOf(point));
    expect(found).toBeDefined();
    if (found !== undefined) {
      // The fixture derived `kind` from `window` with the model's `boundKind`, so equal windows
      // have the expected kind (timing may not import the model's runtime code).
      expect(toNumrangeBounds(found)).toEqual(window);
    }
  }
  // (d) A point that does not exist has no window.
  for (const point of expected.absentPoints ?? []) {
    expect(compiled.points.some((p) => p.id === idOf(point))).toBe(false);
    expect(groupOf(point).windows.has(idOf(point))).toBe(false);
  }
  // (e) Groups are the expected partition of the events.
  if (expected.groups !== undefined) {
    const partition = (sets: readonly (readonly string[])[]) =>
      sets.map((ids) => [...ids].sort(compareText).join(',')).sort(compareText);
    expect(partition(compiled.groups.map((g) => g.eventIds))).toEqual(partition(expected.groups));
  }
}

const solvers: [string, Solver][] = [
  ['reference', solveReference],
  ['production', (compiled) => solve(compiled)],
];

describe.each(solvers)('the M13 fixtures through the %s solver', (_name, run) => {
  for (const fixture of fixtures) {
    it(`${fixture.id}: compiles and solves as expected`, () => {
      check(fixture.input, fixture.expected, run);
    });
    const edited = editedInput(fixture);
    if (edited !== null && fixture.afterEdit !== undefined) {
      const { expected } = fixture.afterEdit;
      it(`${fixture.id}: ${fixture.afterEdit.title}`, () => {
        check(edited, expected, run);
      });
    }
  }
});

describe('the M13 fixtures after an edit, solved warm from the solve before it', () => {
  for (const fixture of fixtures) {
    const edited = editedInput(fixture);
    if (edited !== null && fixture.afterEdit !== undefined) {
      const { expected } = fixture.afterEdit;
      it(`${fixture.id}: ${fixture.afterEdit.title}`, () => {
        const before = solve(compileRules(compileInput(fixture.input)));
        check(edited, expected, (compiled) => solve(compiled, before));
      });
    }
  }
});

/** The queries on one production solve of `input`, checked against what the fixture expects. */
function checkQueries(
  input: ScenarioInput,
  expected: Expected,
  run: (c: CompileOutput) => SolveResult,
) {
  if (!expected.consistent) {
    return;
  }
  const compileIn = compileInput(input);
  const compiled = compileRules(compileIn);
  const queries = createQueries(compileIn, compiled, run(compiled));

  for (const { a, b, answer } of expected.order ?? []) {
    expect(queries.order(idOf(a), idOf(b))).toBe(answer);
  }
  for (const { a, b, strict, entailed } of expected.entailments ?? []) {
    expect(queries.entails(idOf(a), idOf(b), strict)).toBe(entailed);
    // Both entailments agree with the order answer.
    const order = queries.order(idOf(a), idOf(b));
    expect(order === 'before').toBe(queries.entails(idOf(a), idOf(b), true));
    expect(order === 'same_time').toBe(
      queries.entails(idOf(a), idOf(b), false) && queries.entails(idOf(b), idOf(a), false),
    );
  }
  for (const { from, to, window } of expected.differences ?? []) {
    expect(toNumrangeBounds(queries.difference(idOf(from), idOf(to)))).toEqual(window);
  }
  if (expected.crossSection !== undefined) {
    const { cursorEventId, entries } = expected.crossSection;
    const found = queries.crossSection(
      { kind: 'event', eventId: cursorEventId },
      entries.map((entry) => entry.entityId),
    );
    expect(found.map((entry) => entry.entityId)).toEqual(entries.map((entry) => entry.entityId));
    entries.forEach((entry, index) => {
      const got = found[index];
      expect(got?.status).toBe(entry.status);
      expect([...(got?.roles ?? [])].sort()).toEqual([...entry.roles].sort());
      const age = got?.age === undefined || got.age === null ? null : toNumrangeBounds(got.age);
      expect(age).toEqual(entry.age);
      if (entry.ageSolarYears !== undefined && age !== null) {
        const years = elapsedToYears('gregorian', age);
        expect(years.minYears).toBe(entry.ageSolarYears.min);
        expect(years.maxYears).toBe(entry.ageSolarYears.max);
      }
      if (entry.naiveStatus !== undefined) {
        expect(got?.status).not.toBe(entry.naiveStatus);
      }
    });
  }
  for (const { eventId, periodEventId, answer } of expected.periodMembership ?? []) {
    expect(queries.membership({ kind: 'event', eventId }, periodEventId)).toBe(answer);
  }
}

describe('the M13 fixtures through the engine queries', () => {
  for (const fixture of fixtures) {
    it(`${fixture.id}: answers order, difference, cross-section, and membership as expected`, () => {
      checkQueries(fixture.input, fixture.expected, (compiled) => solve(compiled));
    });
    const edited = editedInput(fixture);
    if (edited !== null && fixture.afterEdit !== undefined) {
      const { expected } = fixture.afterEdit;
      it(`${fixture.id}: ${fixture.afterEdit.title}, queried`, () => {
        checkQueries(edited, expected, (compiled) => solve(compiled));
      });
      it(`${fixture.id}: ${fixture.afterEdit.title}, queried after a warm solve`, () => {
        const before = solve(compileRules(compileInput(fixture.input)));
        checkQueries(edited, expected, (compiled) => solve(compiled, before));
      });
    }
  }
});

// M19: explanations, the rule checker, and occupancy (FU-26) ------------------------------------

/** A half-open `[lower, upper)` window of a query, as exact values. */
function spanOf(window: NumrangeBounds): { from: Rational; to: Rational } {
  if (
    window.lower === null ||
    window.upper === null ||
    !window.lowerInclusive ||
    window.upperInclusive
  ) {
    throw new Error('A window query is a half-open [from, to) with both sides');
  }
  return { from: parseRational(window.lower), to: parseRational(window.upper) };
}

/** An assignment of a fixture's momentary events: the two points of an event are one value. */
function assignmentOf(values: readonly { eventId: string; value: string }[]): Assignment {
  return new Map(
    values.flatMap(({ eventId, value }) =>
      (['start', 'end'] as const).map((endpoint) => [
        pointId(eventId, endpoint),
        parseRational(value),
      ]),
    ),
  );
}

/** What a chain of rules must name: the rules, participations, and built-ins of a `Cause`. */
function expectCause(ruleIds: readonly string[], cause: Cause): void {
  for (const id of causeRuleIds(cause)) {
    expect(ruleIds).toContain(id);
  }
  for (const name of cause.builtIn) {
    expect(ruleIds.some((id) => id.startsWith(`builtin:${name}:`))).toBe(true);
  }
}

/** Every rule a derivation cites is a compiled rule, and each step cites exactly one of them. */
function expectKnownRules(compiled: CompileOutput, derivation: Derivation): void {
  const known = new Set(compiled.rules.map((rule) => rule.id));
  expect(derivation.ruleIds).toEqual(
    [...new Set(derivation.steps.map((step) => step.ruleId))].sort(compareText),
  );
  for (const id of derivation.ruleIds) {
    expect(known.has(id)).toBe(true);
  }
}

function checkExplained(input: ScenarioInput, expected: Expected): void {
  const compileIn = compileInput(input);
  const compiled = compileRules(compileIn);
  const result = solve(compiled);

  if (!expected.consistent) {
    // The conflict is an actual cycle of exactly the reported rules, and they fail alone.
    const cause = expected.contradiction;
    const named = result.groups.find(
      (group) =>
        group.status === 'inconsistent' &&
        causeRuleIds(cause).every((id) => group.conflictRuleIds.includes(id)),
    );
    if (named?.status !== 'inconsistent') {
      throw new Error('No inconsistent group holds every rule the fixture names');
    }
    const chain = explainConflict(compiled, named);
    expectKnownRules(compiled, chain);
    expect(chain.ruleIds).toEqual(named.conflictRuleIds);
    expectCause(chain.ruleIds, cause);
    expect(solve(onlyRules(compiled, named.conflictRuleIds)).publishable).toBe(false);
    expect(findArrangement(compiled, result)).toBeNull();
    return;
  }

  const explanations = createExplanations(compiled, result);
  for (const { point, window } of expected.windows ?? []) {
    // A finite side of a window has a chain, and an unbounded side has none.
    const id = idOf(point);
    expect(explanations.bound(id, 'upper') === null).toBe(window.upper === null);
    expect(explanations.bound(id, 'lower') === null).toBe(window.lower === null);
    for (const side of ['upper', 'lower'] as const) {
      const chain = explanations.bound(id, side);
      if (chain !== null) {
        expectKnownRules(compiled, chain);
      }
    }
  }
  for (const { a, b, strict, entailed, because } of expected.entailments ?? []) {
    const chain = explanations.entailment(idOf(a), idOf(b), strict);
    // Only what holds in every solution has a proof, and it names its cause (plan 8.6).
    expect(chain === null).toBe(!entailed);
    if (chain !== null) {
      expectKnownRules(compiled, chain);
      if (because !== undefined) {
        expectCause(chain.ruleIds, because);
      }
    }
  }

  if (expected.arrangement !== undefined) {
    const { witness, rejected } = expected.arrangement;
    // The fixture's own witness passes the checker and its midpoint does not (plan 8.7).
    expect(checkAssignment(compiled, assignmentOf(witness))).toEqual([]);
    expect(checkAssignment(compiled, assignmentOf(rejected)).length).toBeGreaterThan(0);
    // The engine's witness passes it too.
    const found = findArrangement(compiled, result);
    expect(found).not.toBeNull();
    if (found !== null) {
      expect(checkAssignment(compiled, found)).toEqual([]);
    }
  } else if (result.publishable) {
    const found = findArrangement(compiled, result);
    expect(found !== null && checkAssignment(compiled, found)).toEqual([]);
  }

  const occupancy = createOccupancy(compiled, result);
  for (const expectedOccupancy of expected.occupancy ?? []) {
    const { possibleExtent, definiteCore } = occupancy.occupancy(expectedOccupancy.eventId);
    expect(toNumrangeBounds(possibleExtent)).toEqual(expectedOccupancy.possibleExtent);
    expect(toNumrange(definiteCore)).toEqual(expectedOccupancy.definiteCore);
    for (const query of expectedOccupancy.queries) {
      const { from, to } = spanOf(query.window);
      expect(occupancy.possiblyActive(expectedOccupancy.eventId, from, to)).toBe(
        query.possiblyActive,
      );
      expect(occupancy.definitelyOverlaps(expectedOccupancy.eventId, from, to)).toBe(
        query.definitelyOverlaps,
      );
    }
  }
}

describe('the M13 fixtures through explanations, the rule checker, and occupancy', () => {
  for (const fixture of fixtures) {
    it(`${fixture.id}: explains its bounds, entailments, and conflicts, and checks its arrangement`, () => {
      checkExplained(fixture.input, fixture.expected);
    });
    const edited = editedInput(fixture);
    if (edited !== null && fixture.afterEdit !== undefined) {
      it(`${fixture.id}: ${fixture.afterEdit.title}, explained`, () => {
        checkExplained(edited, fixture.afterEdit?.expected ?? fixture.expected);
      });
    }
  }
});
