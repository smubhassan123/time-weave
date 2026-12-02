import { describe, expect, it } from 'vitest';

import { editedInput, fixtures, roleProperties } from '@/shared/fixtures';
import type { Expected, PointRef, ScenarioInput } from '@/shared/fixtures';
import { compareText } from '@/shared/helpers';

import { compileRules } from './compile';
import { pointId } from './points';
import { solveReference } from './reference';
import { pointWindow, toNumrangeBounds } from './result';
import type { CompileResult, ConsistentGroupResult } from './result';
import { solve } from './solve';
import type { CompileInput, CompileOutput } from './types';

/**
 * M13's engine fixtures through the compiler and both solvers (FU-24), and again through a warm
 * production solve after the fixture's edit: consistency,
 * windows and bound kinds, absent points, groups, difference bounds, and conflicts. Order
 * answers, entailments, cross-sections, membership, arrangements, and occupancy wait for the
 * queries of M18 and M19.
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
  // (f) Difference bounds: the closure's tightest bounds on `to - from`.
  for (const { from, to, window } of expected.differences ?? []) {
    const group = groupOf(from);
    const up = group.bound(idOf(from), idOf(to));
    const down = group.bound(idOf(to), idOf(from));
    expect(toNumrangeBounds(pointWindow(up, down))).toEqual(window);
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
