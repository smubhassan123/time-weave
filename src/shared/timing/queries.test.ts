import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compileRules } from './compile';
import { ORIGIN, pointId } from './points';
import { createQueries } from './queries';
import type { Cursor } from './queries';
import { negateRational, parseRational } from './rational';
import type { Rational } from './rational';
import { solveReference } from './reference';
import { pointWindow, toNumrangeBounds } from './result';
import type { ConsistentGroupResult, EndpointWindow } from './result';
import { solve } from './solve';
import type { SolveResult } from './solve';
import { compiledOf, edgeSpecs, POINTS } from './testing/graphs';
import { input } from './testing/input';
import { endpointDateAt, endpointOrder, equality, gap, ref } from './testing/rules';
import type { DateBound } from './testing/rules';
import type { CompileEntity, CompileInput, CompileParticipation, CompileRule } from './types';
import { addWeight, compareWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

// Helpers ---------------------------------------------------------------------------------------

const closed = (lower: number, upper: number): DateBound => ({
  lower: String(lower),
  lowerInclusive: true,
  upper: String(upper),
  upperInclusive: true,
});
const at = (value: number): DateBound => closed(value, value);

const duration = (id: string) => ({ id, kind: 'duration' as const });
const momentary = (id: string) => ({ id, kind: 'momentary' as const });
const start = (eventId: string) => pointId(eventId, 'start');
const end = (eventId: string) => pointId(eventId, 'end');

const dated = (id: string, eventId: string, endpoint: 'start' | 'end', bound: DateBound) => ({
  id,
  rule: endpointDateAt(ref(eventId, endpoint), bound),
});

/** A momentary event is dated at a window with `date(...)`, as its start. */
const dateStart = (id: string, eventId: string, bound: DateBound): CompileRule =>
  dated(id, eventId, 'start', bound);

/** An entity whose lifespan event is `l-<id>`. */
const entity = (id: string, isOngoing = false): CompileEntity => ({
  id,
  lifespanEventId: `l-${id}`,
  isOngoing,
});
const lifespan = (id: string) => `l-${id}`;

const taking = (
  entityId: string,
  eventId: string,
  roleKey: 'exists' | 'ends' | 'begins' | 'after',
): CompileParticipation => ({
  id: `${entityId}:${eventId}:${roleKey}`,
  entityId,
  eventId,
  roleKey,
  impliedRulesEnabled: true,
});

function world(extra: Partial<CompileInput>) {
  const compileInput = input({ events: [], ...extra });
  const compiled = compileRules(compileInput);
  const result = solve(compiled);
  return { compileInput, compiled, result, queries: createQueries(compileInput, compiled, result) };
}

const rational = (value: number): Rational => parseRational(String(value));
const event = (eventId: string): Cursor => ({ kind: 'event', eventId });
const instantAt = (value: number): Cursor => ({ kind: 'instant', at: rational(value) });
const spanOf = (from: number, to: number): Cursor => ({
  kind: 'span',
  from: rational(from),
  to: rational(to),
});

/** The window of a point as a bound object, to compare in one line. */
const bounds = (window: EndpointWindow | null) =>
  window === null ? null : toNumrangeBounds(window);

function consistent(result: SolveResult, groupId: string): ConsistentGroupResult {
  const group = result.groups.find((candidate) => candidate.groupId === groupId);
  if (group?.status !== 'consistent') {
    throw new Error(`group ${groupId} is not consistent`);
  }
  return group;
}

// Order and entailment ---------------------------------------------------------------------------

describe('order', () => {
  const { queries } = world({
    events: [momentary('a'), momentary('b'), momentary('c'), momentary('d'), momentary('e')],
    rules: [
      // `a` is strictly before `b`, `b` and `c` are the same time, `d` is at or before `e`.
      { id: 'r1', rule: endpointOrder(ref('a', 'start'), ref('b', 'start'), true) },
      { id: 'r2', rule: equality(ref('b', 'start'), ref('c', 'start')) },
      { id: 'r3', rule: endpointOrder(ref('d', 'start'), ref('e', 'start'), false) },
      dateStart('r4', 'a', closed(0, 10)),
      dateStart('r5', 'd', closed(0, 10)),
    ],
  });

  it('answers before, after, same_time, and unknown', () => {
    expect(queries.order(start('a'), start('b'))).toBe('before');
    expect(queries.order(start('b'), start('a'))).toBe('after');
    expect(queries.order(start('b'), start('c'))).toBe('same_time');
    expect(queries.order(start('a'), start('c'))).toBe('before');
  });

  it('keeps an order that is at-or-before, but neither strict nor equal, unknown', () => {
    expect(queries.entails(start('d'), start('e'), false)).toBe(true);
    expect(queries.entails(start('d'), start('e'), true)).toBe(false);
    expect(queries.entails(start('e'), start('d'), false)).toBe(false);
    expect(queries.order(start('d'), start('e'))).toBe('unknown');
    expect(queries.order(start('e'), start('d'))).toBe('unknown');
  });

  it('says same_time for a point and itself, and unknown for unrelated points', () => {
    expect(queries.order(start('a'), start('a'))).toBe('same_time');
    expect(queries.order(start('a'), start('d'))).toBe('unknown');
  });

  it('orders dated events that no rule links, from their windows through the origin', () => {
    const { queries: unlinked } = world({
      events: [momentary('x'), momentary('y'), momentary('z')],
      rules: [
        dateStart('r1', 'x', closed(0, 10)),
        dateStart('r2', 'y', closed(20, 30)),
        dateStart('r3', 'z', closed(5, 25)),
      ],
    });
    expect(unlinked.order(start('x'), start('y'))).toBe('before');
    expect(unlinked.order(start('y'), start('x'))).toBe('after');
    expect(unlinked.order(start('x'), start('z'))).toBe('unknown');
    expect(bounds(unlinked.difference(start('x'), start('y')))).toEqual({
      lower: '10',
      lowerInclusive: true,
      upper: '30',
      upperInclusive: true,
    });
  });

  it('is strict at a shared boundary: a window ending where the next one starts is not before', () => {
    const { queries: touching } = world({
      events: [momentary('x'), momentary('y')],
      rules: [dateStart('r1', 'x', closed(0, 10)), dateStart('r2', 'y', closed(10, 20))],
    });
    expect(touching.entails(start('x'), start('y'), false)).toBe(true);
    expect(touching.order(start('x'), start('y'))).toBe('unknown');
  });
});

// Difference bounds ------------------------------------------------------------------------------

describe('difference bounds', () => {
  it('are tighter than subtracting the two windows (plan 9.3, ages)', () => {
    // Born in [0, 500], and the battle starts exactly 100 seconds after the birth.
    const { queries, result } = world({
      events: [duration('battle'), duration(lifespan('ali')), momentary('birth')],
      entities: [entity('ali')],
      rules: [
        dateStart('r1', 'birth', closed(0, 500)),
        { id: 'r2', rule: equality(ref('birth', 'start'), ref(lifespan('ali'), 'start')) },
        {
          id: 'r3',
          rule: gap('birth', 'battle', { unit: 'seconds', min: '100', max: '100' }),
        },
      ],
    });
    const age = queries.crossSection(event('battle'), ['ali'])[0]?.age ?? null;
    expect(bounds(age)).toEqual({
      lower: '100',
      lowerInclusive: true,
      upper: '100',
      upperInclusive: true,
    });

    // Subtracting windows gives [100 - 500, 600 - 0] = [-400, 600].
    const group = consistent(result, 'battle');
    const battle = group.windows.get(start('battle'));
    const birth = group.windows.get(start(lifespan('ali')));
    expect(battle?.lower).toEqual(rational(100));
    expect(battle?.upper).toEqual(rational(600));
    expect(birth?.lower).toEqual(rational(0));
    expect(birth?.upper).toEqual(rational(500));
  });

  it('are null on a side with no bound, and mirror when reversed', () => {
    const { queries } = world({
      events: [momentary('x'), momentary('y'), momentary('z')],
      rules: [
        dateStart('r1', 'x', closed(0, 10)),
        { id: 'r2', rule: endpointOrder(ref('x', 'start'), ref('y', 'start'), true) },
        dateStart('r3', 'z', closed(0, 0)),
      ],
    });
    const forward = queries.difference(start('x'), start('y'));
    expect(bounds(forward)).toEqual({
      lower: '0',
      lowerInclusive: false,
      upper: null,
      upperInclusive: false,
    });
    const back = queries.difference(start('y'), start('x'));
    expect(back.upper).toEqual(negateRational(rational(0)));
    expect(back.upperInclusive).toBe(false);
    expect(back.lower).toBeNull();
    // `y` is unbounded above, so `z - y` has no lower bound, but it is below zero.
    const toZ = queries.difference(start('y'), start('z'));
    expect(toZ.lower).toBeNull();
    expect(toZ.upper).toEqual(rational(0));
    expect(toZ.upperInclusive).toBe(false);
  });
});

// Cross-section ---------------------------------------------------------------------------------

describe('cross-section at an event', () => {
  it('reads status from order, not from windows (Uḥud)', () => {
    // The battle starts in [500, 900]. Ali is born in [400, 1000], which overlaps it, but a rule
    // puts the birth before the battle and the death after it. Hamzah has the same windows and
    // no rule that orders him.
    const { queries, result } = world({
      events: [
        duration('battle'),
        duration(lifespan('ali')),
        duration(lifespan('hamzah')),
        duration(lifespan('abu')),
      ],
      entities: [entity('ali'), entity('hamzah'), entity('abu')],
      rules: [
        dated('r1', 'battle', 'start', closed(500, 900)),
        dated('r2', 'battle', 'end', closed(500, 900)),
        dated('r3', lifespan('ali'), 'start', closed(400, 1000)),
        dated('r4', lifespan('ali'), 'end', closed(400, 3000)),
        {
          id: 'r5',
          rule: endpointOrder(ref(lifespan('ali'), 'start'), ref('battle', 'start'), false),
        },
        {
          id: 'r6',
          rule: endpointOrder(ref('battle', 'start'), ref(lifespan('ali'), 'end'), false),
        },
        dated('r7', lifespan('hamzah'), 'start', closed(400, 1000)),
        dated('r8', lifespan('hamzah'), 'end', closed(400, 3000)),
        dated('r9', lifespan('abu'), 'start', closed(0, 10)),
      ],
    });
    const [ali, hamzah, abu] = queries.crossSection(event('battle'), ['ali', 'hamzah', 'abu']);
    // The windows of Ali's birth and the battle overlap: a reading of windows alone is unsure.
    const ownWindows = result.groups.flatMap((group) =>
      group.status === 'consistent' ? [...group.windows] : [],
    );
    const battleWindow = ownWindows.find(([id]) => id === start('battle'))?.[1];
    const birthWindow = ownWindows.find(([id]) => id === start(lifespan('ali')))?.[1];
    expect(battleWindow?.lower).toEqual(rational(500));
    // The rule narrows the birth to [400, 900], which still overlaps the battle's [500, 900].
    expect(birthWindow?.upper).toEqual(rational(900));
    expect(ali?.status).toBe('alive');
    expect(hamzah?.status).toBe('possibly');
    expect(hamzah?.known).toEqual({
      bornByStart: false,
      bornAfterEnd: false,
      aliveAtStart: false,
      diedBeforeStart: false,
    });
    // Abu is born before the battle, and nothing says when he died.
    expect(abu?.status).toBe('possibly');
    expect(abu?.known.bornByStart).toBe(true);
    expect(abu?.known.aliveAtStart).toBe(false);
  });

  it("puts Ḥamzah's death inside the battle by entailment, and the status at ends_during", () => {
    const { queries } = world({
      events: [duration('battle'), duration(lifespan('hamzah'))],
      entities: [entity('hamzah')],
      participations: [taking('hamzah', 'battle', 'ends')],
      rules: [
        dated('r1', lifespan('hamzah'), 'start', closed(0, 10)),
        dated('r2', 'battle', 'start', closed(100, 200)),
      ],
    });
    expect(queries.entails(start('battle'), end(lifespan('hamzah')), false)).toBe(true);
    expect(queries.entails(end(lifespan('hamzah')), end('battle'), false)).toBe(true);
    const [entry] = queries.crossSection(event('battle'), ['hamzah']);
    expect(entry?.status).toBe('ends_during');
    expect(entry?.roles).toEqual(['ends']);
  });

  it('does not mistake a burial after death for a contradiction', () => {
    const { queries, result } = world({
      events: [duration('battle'), duration(lifespan('hamzah')), momentary('burial')],
      entities: [entity('hamzah')],
      participations: [taking('hamzah', 'battle', 'ends'), taking('hamzah', 'burial', 'after')],
    });
    expect(result.publishable).toBe(true);
    expect(queries.entails(end(lifespan('hamzah')), start('burial'), false)).toBe(true);
    // At or after is not strictly after: the order stays unknown.
    expect(queries.order(end(lifespan('hamzah')), start('burial'))).toBe('unknown');
  });

  it('answers not_yet_born, deceased, begins_during, and possibly', () => {
    const { queries } = world({
      events: [
        duration('cursor'),
        duration(lifespan('late')),
        duration(lifespan('gone')),
        duration(lifespan('arrives')),
        duration(lifespan('vague')),
      ],
      entities: [entity('late'), entity('gone'), entity('arrives'), entity('vague')],
      participations: [taking('arrives', 'cursor', 'begins')],
      rules: [
        dated('c1', 'cursor', 'start', closed(100, 100)),
        dated('c2', 'cursor', 'end', closed(200, 200)),
        dated('r1', lifespan('late'), 'start', closed(300, 400)),
        dated('r2', lifespan('gone'), 'start', closed(0, 10)),
        dated('r3', lifespan('gone'), 'end', closed(20, 30)),
        dated('r4', lifespan('vague'), 'start', closed(0, 10)),
        dated('r5', lifespan('vague'), 'end', closed(50, 150)),
      ],
    });
    const entries = queries.crossSection(event('cursor'), ['late', 'gone', 'arrives', 'vague']);
    expect(entries.map((entry) => entry.status)).toEqual([
      'not_yet_born',
      'deceased',
      'begins_during',
      'possibly',
    ]);
    // For `possibly`, what is known: born by the start, and no more.
    expect(entries[3]?.known).toEqual({
      bornByStart: true,
      bornAfterEnd: false,
      aliveAtStart: false,
      diedBeforeStart: false,
    });
    expect(entries[1]?.known.diedBeforeStart).toBe(true);
  });

  it('returns one entry per entity in the order given, with the entity roles in input order', () => {
    const { queries } = world({
      events: [duration('cursor'), duration(lifespan('a')), duration(lifespan('b'))],
      entities: [entity('a'), entity('b')],
      participations: [taking('b', 'cursor', 'exists'), taking('b', 'cursor', 'begins')],
    });
    const entries = queries.crossSection(event('cursor'), ['b', 'a']);
    expect(entries.map((entry) => entry.entityId)).toEqual(['b', 'a']);
    expect(entries.map((entry) => entry.roles)).toEqual([['exists', 'begins'], []]);
    expect(queries.crossSection(event('cursor'), [])).toEqual([]);
  });

  it('uses the birth only for an ongoing entity', () => {
    const { queries } = world({
      events: [duration(lifespan('city')), duration('early'), duration('later'), duration('maybe')],
      entities: [entity('city', true)],
      rules: [
        dated('r1', lifespan('city'), 'start', at(100)),
        dated('r2', 'early', 'start', closed(10, 20)),
        dated('r3', 'early', 'end', closed(30, 40)),
        dated('r4', 'later', 'start', closed(500, 500)),
        dated('r5', 'later', 'end', closed(600, 600)),
        dated('r6', 'maybe', 'start', closed(50, 200)),
        dated('r7', 'maybe', 'end', closed(250, 300)),
      ],
    });
    const [early] = queries.crossSection(event('early'), ['city']);
    const [later] = queries.crossSection(event('later'), ['city']);
    const [maybe] = queries.crossSection(event('maybe'), ['city']);
    expect(early?.status).toBe('not_yet_born');
    expect(later?.status).toBe('alive');
    expect(later?.known).toEqual({
      bornByStart: true,
      bornAfterEnd: false,
      aliveAtStart: null,
      diedBeforeStart: null,
    });
    expect(maybe?.status).toBe('possibly');
    expect(maybe?.known.aliveAtStart).toBeNull();
    // There is no death point to ask about.
    expect(() => queries.entails(end(lifespan('city')), start('later'), false)).toThrow(RangeError);
  });

  it('omits the age when neither side is bounded', () => {
    const { queries } = world({
      events: [duration('cursor'), duration(lifespan('a'))],
      entities: [entity('a')],
    });
    expect(queries.crossSection(event('cursor'), ['a'])[0]?.age).toBeNull();
  });
});

describe('cross-section at an instant or a span', () => {
  const { queries } = world({
    events: [duration(lifespan('a')), duration(lifespan('vague'))],
    entities: [entity('a'), entity('vague')],
    rules: [
      dated('r1', lifespan('a'), 'start', at(50)),
      dated('r2', lifespan('a'), 'end', at(90)),
      dated('r3', lifespan('vague'), 'start', closed(0, 10)),
      dated('r4', lifespan('vague'), 'end', closed(200, 300)),
    ],
  });
  const statusAt = (cursor: Cursor, entityId = 'a') =>
    queries.crossSection(cursor, [entityId])[0]?.status;

  it('reads an instant from the calendar windows', () => {
    expect(statusAt(instantAt(49))).toBe('not_yet_born');
    expect(statusAt(instantAt(50))).toBe('alive');
    expect(statusAt(instantAt(90))).toBe('alive');
    expect(statusAt(instantAt(91))).toBe('deceased');
    // A window is possible until it is entailed.
    expect(statusAt(instantAt(5), 'vague')).toBe('possibly');
    expect(statusAt(instantAt(10), 'vague')).toBe('alive');
  });

  it('measures the age at an instant from the window of the birth', () => {
    const entry = queries.crossSection(instantAt(100), ['vague'])[0];
    expect(bounds(entry?.age ?? null)).toEqual({
      lower: '90',
      lowerInclusive: true,
      upper: '100',
      upperInclusive: true,
    });
    expect(entry?.roles).toEqual([]);
  });

  it('treats a span as half-open: its end is not part of it', () => {
    expect(statusAt(spanOf(0, 50))).toBe('not_yet_born');
    expect(statusAt(spanOf(0, 51))).toBe('begins_during');
    expect(statusAt(spanOf(50, 80))).toBe('alive');
    // The death at 90 is outside `[60, 90)` but inside `[60, 91)`.
    expect(statusAt(spanOf(60, 90))).toBe('alive');
    expect(statusAt(spanOf(60, 91))).toBe('ends_during');
    expect(statusAt(spanOf(91, 100))).toBe('deceased');
  });

  it('refuses an empty or reversed span', () => {
    expect(() => queries.crossSection(spanOf(5, 5), ['a'])).toThrow(RangeError);
    expect(() => queries.crossSection(spanOf(6, 5), ['a'])).toThrow(RangeError);
  });
});

describe('cross-section cost', () => {
  it('uses one forward and one backward run per cursor point, never one per entity', () => {
    const ids = Array.from({ length: 30 }, (_, index) => `p${String(index)}`);
    const base = world({
      events: [duration('cursor'), ...ids.map((id) => duration(lifespan(id)))],
      entities: ids.map((id) => entity(id)),
      participations: ids.map((id) => taking(id, 'cursor', 'exists')),
      rules: [dated('r0', 'cursor', 'start', closed(100, 200))],
    });
    const runs = new Set<string>();
    const counted: SolveResult = {
      ...base.result,
      groups: base.result.groups.map((group) =>
        group.status === 'consistent'
          ? {
              ...group,
              distances: (source, direction) => {
                runs.add(`${direction}:${source}`);
                return group.distances(source, direction);
              },
            }
          : group,
      ),
    };
    const queries = createQueries(base.compileInput, base.compiled, counted);
    expect(queries.crossSection(event('cursor'), ids)).toHaveLength(30);
    expect(runs.size).toBeLessThanOrEqual(6);
    expect([...runs].every((run) => run.includes('cursor') || run.endsWith(ORIGIN))).toBe(true);
  });
});

// Period membership --------------------------------------------------------------------------------

describe('period membership', () => {
  // The Meccan period is [0, 100], the Medinan one starts where it ends and runs to 500.
  const { queries } = world({
    events: [
      duration('meccan'),
      duration('medinan'),
      momentary('early'),
      momentary('late'),
      momentary('straddler'),
      momentary('opening'),
      duration('hijra'),
      duration('inside'),
    ],
    rules: [
      dated('r1', 'meccan', 'start', at(0)),
      dated('r2', 'meccan', 'end', closed(90, 110)),
      { id: 'r3', rule: equality(ref('meccan', 'end'), ref('medinan', 'start')) },
      dated('r4', 'medinan', 'end', at(500)),
      dateStart('r5', 'early', closed(10, 20)),
      dateStart('r6', 'late', closed(300, 400)),
      // 622 in the plan: a window that crosses the boundary.
      dateStart('r7', 'straddler', closed(50, 300)),
      { id: 'r8', rule: equality(ref('opening', 'start'), ref('meccan', 'start')) },
      // A duration that starts where the Meccan period ends.
      { id: 'r9', rule: equality(ref('hijra', 'start'), ref('meccan', 'end')) },
      dated('r10', 'inside', 'start', closed(10, 20)),
      dated('r11', 'inside', 'end', closed(30, 40)),
    ],
  });
  const answer = (eventId: string, period: string) => queries.membership(event(eventId), period);

  it('is definitely or not for an event clear of the boundary', () => {
    expect(answer('early', 'meccan')).toBe('definitely');
    expect(answer('early', 'medinan')).toBe('not');
    expect(answer('late', 'meccan')).toBe('not');
    expect(answer('late', 'medinan')).toBe('definitely');
  });

  it('is possibly in both periods for an event that straddles the boundary', () => {
    expect(answer('straddler', 'meccan')).toBe('possibly');
    expect(answer('straddler', 'medinan')).toBe('possibly');
  });

  it('counts a momentary event exactly at the start of a period as inside', () => {
    expect(answer('opening', 'meccan')).toBe('definitely');
  });

  it('counts a duration that only meets the boundary as outside', () => {
    expect(answer('hijra', 'meccan')).toBe('not');
    // It starts when the Medinan period starts but nothing says when it ends.
    expect(answer('hijra', 'medinan')).toBe('possibly');
  });

  it('is definitely for a duration wholly inside a period', () => {
    expect(answer('inside', 'meccan')).toBe('definitely');
    expect(answer('inside', 'medinan')).toBe('not');
  });

  it('takes an instant and a span from the calendar windows, half-open at the end', () => {
    expect(queries.membership(instantAt(5), 'meccan')).toBe('definitely');
    expect(queries.membership(instantAt(200), 'meccan')).toBe('not');
    expect(queries.membership(instantAt(100), 'meccan')).toBe('possibly');
    expect(queries.membership(spanOf(10, 20), 'meccan')).toBe('definitely');
    expect(queries.membership(spanOf(0, 90), 'meccan')).toBe('definitely');
    expect(queries.membership(spanOf(0, 91), 'meccan')).toBe('possibly');
    expect(queries.membership(spanOf(0, 150), 'meccan')).toBe('possibly');
    // A span that ends where the period starts shares no instant with it.
    expect(queries.membership(spanOf(-10, 0), 'meccan')).toBe('not');
  });

  it('puts an event inside an ongoing period that never ends', () => {
    const { queries: ongoing } = world({
      events: [
        duration(lifespan('city')),
        momentary('after'),
        momentary('before'),
        momentary('maybe'),
      ],
      entities: [entity('city', true)],
      rules: [
        dated('r1', lifespan('city'), 'start', at(100)),
        dateStart('r2', 'after', at(500)),
        dateStart('r3', 'before', at(50)),
        dateStart('r4', 'maybe', closed(50, 200)),
      ],
    });
    const inCity = (eventId: string) => ongoing.membership(event(eventId), lifespan('city'));
    expect(inCity('after')).toBe('definitely');
    expect(inCity('before')).toBe('not');
    expect(inCity('maybe')).toBe('possibly');
  });

  it('is not definite for an event that never ends in a period that does', () => {
    const { queries: forever } = world({
      events: [duration('period'), duration(lifespan('city'))],
      entities: [entity('city', true)],
      rules: [
        dated('r1', 'period', 'start', at(0)),
        dated('r2', 'period', 'end', at(1000)),
        dated('r3', lifespan('city'), 'start', at(100)),
      ],
    });
    expect(forever.membership(event(lifespan('city')), 'period')).toBe('possibly');
  });
});

// Failures are explicit ------------------------------------------------------------------------------

describe('failures', () => {
  const { queries } = world({
    events: [momentary('a'), momentary('x'), momentary('y'), duration(lifespan('e'))],
    entities: [entity('e', true)],
    rules: [
      // `x` is strictly before `y` and `y` is strictly before `x`.
      { id: 'r1', rule: endpointOrder(ref('x', 'start'), ref('y', 'start'), true) },
      { id: 'r2', rule: endpointOrder(ref('y', 'start'), ref('x', 'start'), true) },
    ],
  });

  it('throws a RangeError for an unknown point, event, or entity', () => {
    expect(() => queries.order(start('a'), 'nowhere:start')).toThrow(RangeError);
    expect(() => queries.entails('nowhere:start', start('a'), false)).toThrow(RangeError);
    expect(() => queries.difference(start('a'), end(lifespan('e')))).toThrow(RangeError);
    expect(() => queries.crossSection(event('nowhere'), ['e'])).toThrow(RangeError);
    expect(() => queries.crossSection(event('a'), ['nobody'])).toThrow(RangeError);
    expect(() => queries.membership(event('a'), 'nowhere')).toThrow(RangeError);
  });

  it('throws a RangeError for a point of an inconsistent group, and answers elsewhere', () => {
    expect(() => queries.order(start('x'), start('y'))).toThrow(RangeError);
    expect(() => queries.membership(event('a'), 'x')).toThrow(RangeError);
    expect(queries.order(start('a'), start('a'))).toBe('same_time');
  });
});

// Properties against the reference closure ----------------------------------------------------------------

const EVENTS = [...new Set(POINTS.map((point) => point.eventId))];
const eventInput = input({ events: EVENTS.map(momentary) });

/** The points of the groups that are consistent: the only ones that can be asked about. */
function askable(result: SolveResult, compiled: ReturnType<typeof compiledOf>): string[] {
  const solved = new Set(
    result.groups.flatMap((group) => (group.status === 'consistent' ? [group.groupId] : [])),
  );
  const events = new Set(
    compiled.groups.filter((group) => solved.has(group.id)).flatMap((group) => group.eventIds),
  );
  return compiled.points.filter((point) => events.has(point.eventId)).map((point) => point.id);
}

describe('properties', () => {
  it('order(a, b) is the converse of order(b, a)', () => {
    const converse = {
      before: 'after',
      after: 'before',
      same_time: 'same_time',
      unknown: 'unknown',
    };
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const result = solve(compiled);
        const queries = createQueries(eventInput, compiled, result);
        const ids = askable(result, compiled);
        for (const a of ids) {
          for (const b of ids) {
            expect(queries.order(a, b)).toBe(converse[queries.order(b, a)]);
          }
        }
      }),
    );
  });

  it('difference(a, b) mirrors difference(b, a)', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const result = solve(compiled);
        const queries = createQueries(eventInput, compiled, result);
        const ids = askable(result, compiled);
        for (const a of ids) {
          for (const b of ids) {
            const forward = queries.difference(a, b);
            const back = queries.difference(b, a);
            expect(forward.lower).toEqual(back.upper === null ? null : negateRational(back.upper));
            expect(forward.lowerInclusive).toBe(back.upperInclusive);
            expect(forward.upper).toEqual(back.lower === null ? null : negateRational(back.lower));
            expect(forward.upperInclusive).toBe(back.lowerInclusive);
          }
        }
      }),
    );
  });

  it('entails, order, and difference equal the reference closure, across groups too', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const result = solve(compiled);
        const queries = createQueries(eventInput, compiled, result);
        const reference = solveReference(compiled);
        const referenceGroupOf = new Map<string, ConsistentGroupResult>();
        for (const group of compiled.groups) {
          const solved = reference.groups.find((candidate) => candidate.groupId === group.id);
          if (solved?.status === 'consistent') {
            for (const eventId of group.eventIds) {
              referenceGroupOf.set(eventId, solved);
            }
          }
        }
        const eventOf = new Map(compiled.points.map((point) => [point.id, point.eventId]));
        // The closure's tightest bound on `to - from`: one group's own, or two halves via ORIGIN.
        const closure = (from: string, to: string): Weight | null => {
          const a = referenceGroupOf.get(eventOf.get(from) ?? '');
          const b = referenceGroupOf.get(eventOf.get(to) ?? '');
          if (a !== undefined && a === b) {
            return a.bound(from, to);
          }
          const first = a?.bound(from, ORIGIN) ?? null;
          const second = b?.bound(ORIGIN, to) ?? null;
          return first === null || second === null ? null : addWeight(first, second);
        };
        const holds = (bound: Weight | null, strict: boolean) =>
          bound !== null && compareWeight(bound, ZERO_WEIGHT) < (strict ? 0 : 1);

        const ids = askable(result, compiled);
        for (const a of ids) {
          for (const b of ids) {
            expect(queries.entails(a, b, false)).toBe(holds(closure(b, a), false));
            expect(queries.entails(a, b, true)).toBe(holds(closure(b, a), true));
            expect(queries.difference(a, b)).toEqual(pointWindow(closure(a, b), closure(b, a)));
            const expected = holds(closure(b, a), true)
              ? 'before'
              : holds(closure(a, b), true)
                ? 'after'
                : holds(closure(b, a), false) && holds(closure(a, b), false)
                  ? 'same_time'
                  : 'unknown';
            expect(queries.order(a, b)).toBe(expected);
          }
        }
      }),
    );
  });
});
