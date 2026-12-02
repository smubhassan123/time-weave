import { describe, expect, it } from 'vitest';

import { elapsedToYears } from '@/shared/calendar';
import {
  entityNamesV1Schema,
  honorificKeySchema,
  imageryPolicyIssue,
  imageryPolicySchema,
  starterRoles,
} from '@/shared/conventions';
import {
  boundKind,
  entityVersionSchema,
  eventVersionSchema,
  numrangeBoundsSchema,
  numrangeSchema,
  participationVersionSchema,
  timingRuleSchema,
} from '@/shared/model';
import type { NumrangeBounds } from '@/shared/model';

import { fixtures } from './all-fixtures';
import { editedInput, rulesOf } from './scenario';
import type { Expected, Fixture, PointRef, ScenarioInput } from './types';

/** Every scenario a fixture asserts something about, with the answer expected for it. */
function stages(fixture: Fixture): { input: ScenarioInput; expected: Expected }[] {
  const edited = editedInput(fixture);
  return [
    { input: fixture.input, expected: fixture.expected },
    ...(edited === null || fixture.afterEdit === undefined
      ? []
      : [{ input: edited, expected: fixture.afterEdit.expected }]),
  ];
}

describe('fixture records', () => {
  it('have unique readable ids', () => {
    const ids = fixtures.map((fixture) => fixture.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const fixture of fixtures) {
    describe(fixture.id, () => {
      const { entities, events, participations } = fixture.input;

      it('has valid entities, events, and participations', () => {
        for (const { entity, version } of entities.map((e) => ({
          entity: e,
          version: e.version,
        }))) {
          expect(entityVersionSchema.safeParse(version).success).toBe(true);
          expect(entityNamesV1Schema.safeParse(version.names).success).toBe(true);
          expect(version.entityId).toBe(entity.id);
          if (version.honorificKey !== null) {
            expect(honorificKeySchema.safeParse(version.honorificKey).success).toBe(true);
          }
          const policy = imageryPolicySchema.parse(version.imageryPolicy);
          const honorific =
            version.honorificKey === null ? null : honorificKeySchema.parse(version.honorificKey);
          expect(imageryPolicyIssue(honorific, policy)).toBeNull();
        }
        for (const event of events) {
          expect(eventVersionSchema.safeParse(event.version).success).toBe(true);
          expect(event.version.eventId).toBe(event.id);
        }
        for (const part of participations) {
          expect(participationVersionSchema.safeParse(part).success).toBe(true);
          // Roles come from the conventions' vocabulary (plan 2.4).
          expect(starterRoles.map((role) => role.key)).toContain(part.roleKey);
        }
      });

      it('gives every entity one lifespan event and every lifespan event an entity', () => {
        const lifespanIds = events
          .filter((event) => event.version.displayClass === 'lifespan')
          .map((event) => event.id);
        expect(entities.map((entity) => entity.lifespanEventId).sort()).toEqual(lifespanIds.sort());
        for (const event of events.filter((e) => lifespanIds.includes(e.id))) {
          expect(event.version.kind).toBe('duration');
        }
      });

      it('has valid rules that point at events of the scenario', () => {
        const eventIds = new Set(events.map((event) => event.id));
        const rules = rulesOf(fixture);
        for (const { rule } of rules) {
          expect(timingRuleSchema.safeParse(rule).success).toBe(true);
          const targets = [rule.eventA, 'eventB' in rule ? rule.eventB : undefined];
          for (const target of targets) {
            if (target !== undefined) {
              expect(eventIds.has(target.eventId)).toBe(true);
            }
          }
        }
        for (const part of participations) {
          expect(eventIds.has(part.eventId)).toBe(true);
          expect(entities.map((entity) => entity.id)).toContain(part.entityId);
        }
      });

      it('has distinct ids inside the scenario, and edits that name real rules', () => {
        const ids = [
          ...entities.map((e) => e.id),
          ...events.map((e) => e.id),
          ...fixture.input.rules.map((r) => r.id),
          ...(fixture.afterEdit?.addRules ?? []).map((r) => r.id),
        ];
        expect(new Set(ids).size).toBe(ids.length);
        const ruleIds = new Set(fixture.input.rules.map((r) => r.id));
        for (const rule of fixture.afterEdit?.replaceRules ?? []) {
          expect(ruleIds.has(rule.id)).toBe(true);
        }
        for (const id of fixture.afterEdit?.removeRuleIds ?? []) {
          expect(ruleIds.has(id)).toBe(true);
        }
      });

      for (const [index, stage] of stages(fixture).entries()) {
        const label = index === 0 ? 'its expected result' : 'its expected result after the edit';
        it(`${label} is consistent with the scenario`, () => {
          checkExpected(stage.input, stage.expected);
        });
      }
    });
  }
});

function checkExpected(input: ScenarioInput, expected: Expected): void {
  const eventById = new Map(input.events.map((event) => [event.id, event]));
  const ruleIds = new Set(input.rules.map((rule) => rule.id));
  const pointExists = (point: PointRef) => eventById.has(point.eventId);

  const checkCause = (cause: {
    authorRuleIds: string[];
    participations: { entityId: string; eventId: string; roleKey: string }[];
  }) => {
    for (const id of cause.authorRuleIds) {
      expect(ruleIds.has(id)).toBe(true);
    }
    for (const part of cause.participations) {
      expect(
        input.participations.some(
          (p) =>
            p.entityId === part.entityId &&
            p.eventId === part.eventId &&
            p.roleKey === part.roleKey,
        ),
      ).toBe(true);
    }
  };

  if (!expected.consistent) {
    checkCause(expected.contradiction);
    expect(expected.contradiction.authorRuleIds.length).toBeGreaterThan(0);
    return;
  }

  if (expected.groups !== undefined) {
    // A complete partition of the scenario's events.
    expect(expected.groups.flat().sort()).toEqual(input.events.map((event) => event.id).sort());
  }
  const seen = new Set<string>();
  for (const { point, window, kind } of expected.windows ?? []) {
    expect(pointExists(point)).toBe(true);
    expect(numrangeBoundsSchema.safeParse(window).success).toBe(true);
    expect(kind).toBe(boundKind(window));
    const key = `${point.eventId}/${point.endpoint}`;
    expect(seen.has(key)).toBe(false);
    seen.add(key);
  }
  // A momentary event's two points are one, so the windows given for both are the same.
  for (const event of input.events.filter((e) => e.version.kind === 'momentary')) {
    const windows = (expected.windows ?? []).filter((w) => w.point.eventId === event.id);
    if (windows.length === 2) {
      expect(windows[1]?.window).toEqual(windows[0]?.window);
    }
  }
  for (const point of expected.absentPoints ?? []) {
    const entity = input.entities.find((e) => e.lifespanEventId === point.eventId);
    expect(point.endpoint).toBe('end');
    expect(entity?.version.isOngoing).toBe(true);
  }
  const answers = new Map<string, string>();
  for (const { a, b, answer } of expected.order ?? []) {
    expect(pointExists(a) && pointExists(b)).toBe(true);
    answers.set(`${a.eventId}/${a.endpoint}>${b.eventId}/${b.endpoint}`, answer);
  }
  const converse = { before: 'after', after: 'before', same_time: 'same_time', unknown: 'unknown' };
  for (const { a, b, answer } of expected.order ?? []) {
    const back = answers.get(`${b.eventId}/${b.endpoint}>${a.eventId}/${a.endpoint}`);
    if (back !== undefined) {
      expect(back).toBe(converse[answer]);
    }
  }
  for (const entailment of expected.entailments ?? []) {
    expect(pointExists(entailment.a) && pointExists(entailment.b)).toBe(true);
    if (entailment.because !== undefined) {
      checkCause(entailment.because);
    }
  }
  for (const difference of expected.differences ?? []) {
    expect(pointExists(difference.from) && pointExists(difference.to)).toBe(true);
    expect(numrangeBoundsSchema.safeParse(difference.window).success).toBe(true);
  }
  for (const membership of expected.periodMembership ?? []) {
    expect(eventById.has(membership.eventId)).toBe(true);
    expect(eventById.get(membership.periodEventId)?.version.displayClass).toBe('period');
  }
  if (expected.crossSection !== undefined) {
    const { cursorEventId, entries } = expected.crossSection;
    expect(eventById.has(cursorEventId)).toBe(true);
    for (const entry of entries) {
      const roles = input.participations
        .filter((p) => p.entityId === entry.entityId && p.eventId === cursorEventId)
        .map((p) => p.roleKey);
      expect(entry.roles.sort()).toEqual(roles.sort());
      if (entry.age !== null) {
        expect(numrangeBoundsSchema.safeParse(entry.age).success).toBe(true);
      }
      if (entry.ageSolarYears !== undefined && entry.age !== null) {
        const years = elapsedToYears('gregorian', entry.age);
        expect(years.minYears).toBe(entry.ageSolarYears.min);
        expect(years.maxYears).toBe(entry.ageSolarYears.max);
      }
      if (entry.naiveAge !== undefined && entry.age !== null) {
        expect(isTighter(entry.age, entry.naiveAge)).toBe(true);
      }
      if (entry.naiveStatus !== undefined) {
        expect(entry.naiveStatus).not.toBe(entry.status);
      }
    }
  }
  if (expected.arrangement !== undefined) {
    checkArrangement(input, expected.arrangement);
  }
  for (const occupancy of expected.occupancy ?? []) {
    checkOccupancy(expected, occupancy);
  }
}

/** True when `inner` lies inside `outer` and is not the same window. */
function isTighter(inner: NumrangeBounds, outer: NumrangeBounds): boolean {
  if (inner.lower === null || inner.upper === null) {
    return false;
  }
  const lowerOk = outer.lower === null || BigInt(outer.lower) <= BigInt(inner.lower);
  const upperOk = outer.upper === null || BigInt(inner.upper) <= BigInt(outer.upper);
  return lowerOk && upperOk && JSON.stringify(inner) !== JSON.stringify(outer);
}

/**
 * Plan 8.7: the witness satisfies every date and order rule of a scenario of momentary events,
 * and the rejected assignment (the midpoint) breaks at least one. Only these rule kinds occur.
 */
function checkArrangement(
  input: ScenarioInput,
  arrangement: {
    witness: { eventId: string; value: string }[];
    rejected: { eventId: string; value: string }[];
  },
): void {
  const holds = (assignment: { eventId: string; value: string }[]): boolean => {
    const value = (eventId: string): bigint => {
      const found = assignment.find((entry) => entry.eventId === eventId);
      expect(found).toBeDefined();
      return BigInt(found?.value ?? '0');
    };
    return input.rules.every(({ rule }) => {
      if (rule.kind === 'occurrence_window' || rule.kind === 'endpoint_window') {
        const bound = rule.definition.bound;
        if (bound === null) {
          return false;
        }
        const { lower, upper } = bound;
        if (lower === null || upper === null) {
          return false;
        }
        const x = value(rule.eventA.eventId);
        const lowerOk = bound.lowerInclusive ? x >= BigInt(lower) : x > BigInt(lower);
        const upperOk = bound.upperInclusive ? x <= BigInt(upper) : x < BigInt(upper);
        return lowerOk && upperOk;
      }
      if (rule.kind === 'endpoint_order') {
        const a = value(rule.eventA.eventId);
        const b = value(rule.eventB.eventId);
        return rule.definition.strict ? a < b : a <= b;
      }
      throw new Error(`The arrangement check does not know rule kind ${rule.kind}`);
    });
  };
  expect(holds(arrangement.witness)).toBe(true);
  expect(holds(arrangement.rejected)).toBe(false);
}

/**
 * Plan 10.4 applied to the start and end windows given for the same scenario: the possible extent
 * runs from the earliest start (included only if attainable) to the latest end, excluded, and the
 * definite core from the latest start to the earliest end, empty when they cross.
 */
function checkOccupancy(
  expected: Extract<Expected, { consistent: true }>,
  occupancy: NonNullable<Extract<Expected, { consistent: true }>['occupancy']>[number],
): void {
  const windowOf = (endpoint: 'start' | 'end') =>
    expected.windows?.find(
      (w) => w.point.eventId === occupancy.eventId && w.point.endpoint === endpoint,
    )?.window;
  const startWindow = windowOf('start');
  const endWindow = windowOf('end');
  if (startWindow === undefined || endWindow === undefined) {
    throw new Error('An occupancy fixture gives the start and end windows');
  }
  expect(occupancy.possibleExtent).toEqual({
    lower: startWindow.lower,
    lowerInclusive: startWindow.lowerInclusive,
    upper: endWindow.upper,
    upperInclusive: false,
  });
  expect(numrangeBoundsSchema.safeParse(occupancy.possibleExtent).success).toBe(true);
  expect(numrangeSchema.safeParse(occupancy.definiteCore).success).toBe(true);
  if (startWindow.upper !== null && endWindow.lower !== null) {
    const crosses = BigInt(startWindow.upper) > BigInt(endWindow.lower);
    expect('empty' in occupancy.definiteCore).toBe(crosses);
    if (!crosses && !('empty' in occupancy.definiteCore)) {
      // From the latest start (included) to the earliest end, included only when no end attains it.
      expect(occupancy.definiteCore).toEqual({
        lower: startWindow.upper,
        lowerInclusive: true,
        upper: endWindow.lower,
        upperInclusive: !endWindow.lowerInclusive,
      });
    }
  }
  for (const query of occupancy.queries) {
    const extent = occupancy.possibleExtent;
    const overlaps =
      query.window.lower !== null &&
      query.window.upper !== null &&
      extent.lower !== null &&
      extent.upper !== null &&
      BigInt(query.window.lower) < BigInt(extent.upper) &&
      BigInt(extent.lower) < BigInt(query.window.upper);
    expect(query.possiblyActive).toBe(overlaps);
    // Definitely overlapping implies possibly active.
    if (query.definitelyOverlaps) {
      expect(query.possiblyActive).toBe(true);
    }
  }
}

describe('ids across fixtures', () => {
  it('never name two different records, and a person is the same record everywhere', () => {
    const seen = new Map<string, { kind: string; value: unknown }>();
    const note = (id: string, kind: string, value: unknown) => {
      const earlier = seen.get(id);
      if (earlier === undefined) {
        seen.set(id, { kind, value });
      } else {
        expect(earlier.kind).toBe(kind);
        expect(earlier.value).toEqual(value);
      }
    };
    for (const fixture of fixtures) {
      for (const entity of fixture.input.entities) {
        note(entity.id, 'entity', entity);
      }
      for (const event of fixture.input.events) {
        note(event.id, 'event', event);
      }
      for (const rule of [...fixture.input.rules, ...(fixture.afterEdit?.addRules ?? [])]) {
        note(rule.id, 'rule', rule);
      }
    }
    expect(seen.size).toBeGreaterThan(100);
  });
});
