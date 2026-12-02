import { describe, expect, it } from 'vitest';

import { elapsedToYears } from '@/shared/calendar';
import { editedInput, fixtures, roleProperties } from '@/shared/fixtures';
import type { Expected, PointRef, ScenarioInput } from '@/shared/fixtures';
import { compareText } from '@/shared/helpers';

import { compileRules } from './compile';
import { pointId } from './points';
import { createQueries } from './queries';
import { solveReference } from './reference';
import { toNumrangeBounds } from './result';
import type { CompileResult, ConsistentGroupResult } from './result';
import { solve } from './solve';
import type { SolveResult } from './solve';
import type { CompileInput, CompileOutput } from './types';

/**
 * M13's engine fixtures through the compiler and both solvers (FU-24), and again through a warm
 * production solve after the fixture's edit: consistency, windows and bound kinds, absent points,
 * groups, and conflicts. Then through the M18 queries on the production solve: order answers,
 * entailments, difference bounds, cross-sections, and period membership. Arrangements,
 * occupancy, and the `because` causes wait for M19 (FU-26).
 */

/** A participation has no id of its own, so it is named by what identifies it. */
const participationId = (entityId: string, eventId: string, roleKey: string) =>
  `${entityId}:${eventId}:${roleKey}`;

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
    const { authorRuleIds, participations, builtIn } = expected.contradiction;
    const needed = [
      ...authorRuleIds,
      ...participations.map(
        (part) => `builtin:implied:${participationId(part.entityId, part.eventId, part.roleKey)}`,
      ),
    ];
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
