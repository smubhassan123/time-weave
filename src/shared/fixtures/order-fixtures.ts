import {
  causeOf,
  durationEvent,
  end,
  momentaryEvent,
  range,
  rule,
  start,
  UNBOUNDED,
  windowOf,
} from './build';
import { betweenDays1970, datedRule, dayOf1970, days, instantAt, seconds } from './dates';
import type { DateSpec } from './dates';
import { fixtureIds } from './ids';
import type { Fixture, FixtureEvent, FixtureRule } from './types';

/**
 * The abstract rows of plan 14.1: small events A, B, C, with numbers a person can check by hand.
 * Times are seconds from 1970-01-01 (ADR 0003); an exact instant is a second of 1 January 1970
 * and a "day" is a day of early 1970. Momentary events have `start = end`.
 */

function scenario(events: FixtureEvent[], rules: FixtureRule[]): Fixture['input'] {
  return { entities: [], events, participations: [], rules };
}

const dated = (ruleId: string, eventId: string, spec: DateSpec): FixtureRule =>
  datedRule(ruleId, { eventId }, spec);

const before = (ruleId: string, x: string, y: string) => rule(ruleId, { kind: 'before', x, y });

const exactly = (n: number) => range(seconds(n), seconds(n), '[]');

// Exact instant ---------------------------------------------------------------------------------

const exact = fixtureIds(1);
export const exactInstant: Fixture = {
  id: 'exact-instant',
  title: 'A singleton instant is exact',
  plan: '5.4, 5.11',
  input: scenario([momentaryEvent(exact(1), 'A')], [dated(exact(11), exact(1), instantAt(10))]),
  expected: {
    consistent: true,
    windows: [windowOf(start(exact(1)), exactly(10)), windowOf(end(exact(1)), exactly(10))],
  },
};

// Same-day order ---------------------------------------------------------------------------------

const sameDay = fixtureIds(2);
/** Both in 2 January 1970 `[86,400, 172,800)`, A before B: neither is exact (plan 5.10). */
export const sameDayOrder: Fixture = {
  id: 'same-day-order',
  title: 'A and B inside one day, A before B: consistent, exact instants unknown',
  plan: '5.10',
  input: scenario(
    [momentaryEvent(sameDay(1), 'A'), momentaryEvent(sameDay(2), 'B')],
    [
      dated(sameDay(11), sameDay(1), dayOf1970(1)),
      dated(sameDay(12), sameDay(2), dayOf1970(1)),
      before(sameDay(13), sameDay(1), sameDay(2)),
    ],
  ),
  expected: {
    consistent: true,
    groups: [[sameDay(1), sameDay(2)]],
    windows: [
      windowOf(start(sameDay(1)), range(days(1), days(2))),
      windowOf(end(sameDay(1)), range(days(1), days(2))),
      // B is strictly after A, which is at least 86,400, so 86,400 is not attained.
      windowOf(start(sameDay(2)), range(days(1), days(2), '()')),
      windowOf(end(sameDay(2)), range(days(1), days(2), '()')),
    ],
    order: [
      { a: end(sameDay(1)), b: start(sameDay(2)), answer: 'before' },
      { a: start(sameDay(2)), b: end(sameDay(1)), answer: 'after' },
    ],
  },
};

// Contradictions -------------------------------------------------------------------------------

const strict = fixtureIds(3);
export const strictContradiction: Fixture = {
  id: 'strict-contradiction',
  title: 'A and B at the same exact instant, A before B: contradiction',
  plan: '5.10',
  input: scenario(
    [momentaryEvent(strict(1), 'A'), momentaryEvent(strict(2), 'B')],
    [
      dated(strict(11), strict(1), instantAt(5)),
      dated(strict(12), strict(2), instantAt(5)),
      before(strict(13), strict(1), strict(2)),
    ],
  ),
  expected: {
    consistent: false,
    contradiction: causeOf({ authorRuleIds: [strict(11), strict(12), strict(13)] }),
  },
};

const cycle = fixtureIds(4);
export const floatingCycle: Fixture = {
  id: 'floating-cycle',
  title: 'Undated A before B before A is a contradiction with no date anchor',
  plan: '5.10',
  input: scenario(
    [momentaryEvent(cycle(1), 'A'), momentaryEvent(cycle(2), 'B')],
    [before(cycle(11), cycle(1), cycle(2)), before(cycle(12), cycle(2), cycle(1))],
  ),
  expected: {
    consistent: false,
    // Each event is momentary, so the cycle runs through `start = end` of A or of B.
    contradiction: causeOf({
      authorRuleIds: [cycle(11), cycle(12)],
      builtIn: ['momentary'],
    }),
  },
};

const nonStrict = fixtureIds(5);
export const nonStrictCycle: Fixture = {
  id: 'non-strict-cycle',
  title: 'A at or before B and B at or before A: A equals B, allowed',
  plan: '5.10',
  input: scenario(
    [momentaryEvent(nonStrict(1), 'A'), momentaryEvent(nonStrict(2), 'B')],
    [
      rule(nonStrict(11), { kind: 'at_or_before', x: start(nonStrict(1)), y: start(nonStrict(2)) }),
      rule(nonStrict(12), { kind: 'at_or_before', x: start(nonStrict(2)), y: start(nonStrict(1)) }),
    ],
  ),
  expected: {
    consistent: true,
    groups: [[nonStrict(1), nonStrict(2)]],
    windows: [
      // No date anywhere: the windows stay unbounded, never an invented date.
      windowOf(start(nonStrict(1)), UNBOUNDED),
      windowOf(start(nonStrict(2)), UNBOUNDED),
    ],
    order: [{ a: start(nonStrict(1)), b: start(nonStrict(2)), answer: 'same_time' }],
    entailments: [
      { a: start(nonStrict(1)), b: start(nonStrict(2)), strict: false, entailed: true },
      { a: start(nonStrict(1)), b: start(nonStrict(2)), strict: true, entailed: false },
    ],
  },
};

const gap = fixtureIds(6);
/** B is 10 seconds after A, and the author asks for at least 20: no before-cycle, still a contradiction. */
export const gapContradiction: Fixture = {
  id: 'gap-contradiction',
  title: 'A at 0, B at 10, a gap of at least 20 seconds: contradiction',
  plan: '5.8, 8.2',
  input: scenario(
    [momentaryEvent(gap(1), 'A'), momentaryEvent(gap(2), 'B')],
    [
      dated(gap(11), gap(1), instantAt(0)),
      dated(gap(12), gap(2), instantAt(10)),
      rule(gap(13), {
        kind: 'gap',
        x: gap(1),
        y: gap(2),
        elapsed: { unit: 'seconds', min: '20', max: null },
      }),
    ],
  ),
  expected: {
    consistent: false,
    contradiction: causeOf({ authorRuleIds: [gap(11), gap(12), gap(13)] }),
  },
};

// Groups and bounds ----------------------------------------------------------------------------

const containment = fixtureIds(7);
export const containmentGroup: Fixture = {
  id: 'containment-group',
  title: 'Inner and outer connected only by containment are one group',
  plan: '5.8, 8.3',
  input: scenario(
    [
      durationEvent(containment(1), 'Outer'),
      durationEvent(containment(2), 'Inner'),
      momentaryEvent(containment(3), 'C, dated and unrelated'),
    ],
    [
      rule(containment(11), { kind: 'contained_in', x: containment(2), y: containment(1) }),
      dated(containment(12), containment(3), dayOf1970(3)),
    ],
  ),
  expected: {
    consistent: true,
    // Two dated events are not one group because both have dates (plan 8.3).
    groups: [[containment(1), containment(2)], [containment(3)]],
    windows: [
      windowOf(start(containment(1)), UNBOUNDED),
      windowOf(end(containment(2)), UNBOUNDED),
      windowOf(start(containment(3)), range(days(3), days(4))),
    ],
    order: [{ a: start(containment(1)), b: start(containment(2)), answer: 'unknown' }],
    entailments: [
      { a: start(containment(1)), b: start(containment(2)), strict: false, entailed: true },
      { a: end(containment(2)), b: end(containment(1)), strict: false, entailed: true },
      { a: start(containment(2)), b: start(containment(1)), strict: false, entailed: false },
    ],
  },
};

const open = fixtureIds(8);
export const openBounds: Fixture = {
  id: 'open-bounds',
  title: 'X strictly before a known instant keeps an exclusive upper bound',
  plan: '5.10, 5.11',
  input: scenario(
    [momentaryEvent(open(1), 'X'), momentaryEvent(open(2), 'B')],
    [dated(open(11), open(2), instantAt(100)), before(open(12), open(1), open(2))],
  ),
  expected: {
    consistent: true,
    windows: [
      // The infimum is missing and the supremum, 100, is not attained.
      windowOf(start(open(1)), range(null, seconds(100), '()')),
      windowOf(end(open(1)), range(null, seconds(100), '()')),
      windowOf(start(open(2)), exactly(100)),
    ],
    order: [{ a: end(open(1)), b: start(open(2)), answer: 'before' }],
  },
};

const anchoring = fixtureIds(9);
export const partialAnchoring: Fixture = {
  id: 'partial-anchoring',
  title: 'Anchoring one branch of a group bounds only what that anchor implies',
  plan: '8.3',
  input: scenario(
    [
      momentaryEvent(anchoring(1), 'A'),
      momentaryEvent(anchoring(2), 'B'),
      momentaryEvent(anchoring(3), 'C'),
    ],
    [
      before(anchoring(11), anchoring(1), anchoring(2)),
      before(anchoring(12), anchoring(1), anchoring(3)),
    ],
  ),
  expected: {
    consistent: true,
    groups: [[anchoring(1), anchoring(2), anchoring(3)]],
    windows: [
      windowOf(start(anchoring(1)), UNBOUNDED),
      windowOf(start(anchoring(2)), UNBOUNDED),
      windowOf(start(anchoring(3)), UNBOUNDED),
    ],
    order: [
      { a: end(anchoring(1)), b: start(anchoring(2)), answer: 'before' },
      { a: start(anchoring(2)), b: start(anchoring(3)), answer: 'unknown' },
    ],
  },
  afterEdit: {
    title: 'Anchor B at 100 seconds',
    addRules: [dated(anchoring(13), anchoring(2), instantAt(100))],
    expected: {
      consistent: true,
      windows: [
        // A is before B, so it is bounded above. C is after A only, so nothing bounds it.
        windowOf(start(anchoring(1)), range(null, seconds(100), '()')),
        windowOf(start(anchoring(2)), exactly(100)),
        windowOf(start(anchoring(3)), UNBOUNDED),
      ],
      order: [{ a: start(anchoring(2)), b: start(anchoring(3)), answer: 'unknown' }],
    },
  },
};

// Edits ----------------------------------------------------------------------------------------

const replacement = fixtureIds(10);
export const editReplacement: Fixture = {
  id: 'edit-replacement',
  title: 'Changing an exact date from 0 to 10 leaves one active rule',
  plan: '7.3',
  input: scenario(
    [momentaryEvent(replacement(1), 'A')],
    [dated(replacement(11), replacement(1), instantAt(0))],
  ),
  expected: {
    consistent: true,
    windows: [windowOf(start(replacement(1)), exactly(0))],
  },
  afterEdit: {
    title: 'The rule is replaced by a new version of itself, at 10 seconds',
    replaceRules: [dated(replacement(11), replacement(1), instantAt(10))],
    expected: {
      // If the old version were still active, 0 and 10 would contradict.
      consistent: true,
      windows: [windowOf(start(replacement(1)), exactly(10))],
    },
  },
};

const removal = fixtureIds(11);
export const ruleRemoval: Fixture = {
  id: 'rule-removal',
  title: 'Deleting the bridge between two groups splits them and recomputes bounds',
  plan: '8.3',
  input: scenario(
    [
      momentaryEvent(removal(1), 'A'),
      momentaryEvent(removal(2), 'B'),
      momentaryEvent(removal(3), 'C'),
      momentaryEvent(removal(4), 'D'),
    ],
    [
      dated(removal(11), removal(1), instantAt(0)),
      dated(removal(12), removal(4), instantAt(100)),
      before(removal(13), removal(1), removal(2)),
      before(removal(14), removal(3), removal(4)),
      // The bridge: B before C.
      before(removal(15), removal(2), removal(3)),
    ],
  ),
  expected: {
    consistent: true,
    groups: [[removal(1), removal(2), removal(3), removal(4)]],
    windows: [
      windowOf(start(removal(1)), exactly(0)),
      windowOf(start(removal(2)), range(seconds(0), seconds(100), '()')),
      windowOf(start(removal(3)), range(seconds(0), seconds(100), '()')),
      windowOf(start(removal(4)), exactly(100)),
    ],
    order: [{ a: end(removal(2)), b: start(removal(3)), answer: 'before' }],
  },
  afterEdit: {
    title: 'The bridge rule B before C is removed',
    removeRuleIds: [removal(15)],
    expected: {
      consistent: true,
      groups: [
        [removal(1), removal(2)],
        [removal(3), removal(4)],
      ],
      windows: [
        windowOf(start(removal(1)), exactly(0)),
        windowOf(start(removal(2)), range(seconds(0), null, '()')),
        windowOf(start(removal(3)), range(null, seconds(100), '()')),
        windowOf(start(removal(4)), exactly(100)),
      ],
      order: [{ a: end(removal(2)), b: start(removal(3)), answer: 'unknown' }],
    },
  },
};

const hidden = fixtureIds(12);
/** B may be unselected in a view; the engine still relates A and C through it (plan 1.5, rule 9). */
export const hiddenDependency: Fixture = {
  id: 'hidden-dependency',
  title: 'An unselected B links A and C: the inferred relation is kept',
  plan: '1.5, 9.2',
  input: scenario(
    [
      momentaryEvent(hidden(1), 'A'),
      momentaryEvent(hidden(2), 'B, not selected'),
      momentaryEvent(hidden(3), 'C'),
    ],
    [before(hidden(11), hidden(1), hidden(2)), before(hidden(12), hidden(2), hidden(3))],
  ),
  expected: {
    consistent: true,
    groups: [[hidden(1), hidden(2), hidden(3)]],
    order: [
      { a: end(hidden(1)), b: start(hidden(3)), answer: 'before' },
      { a: start(hidden(3)), b: end(hidden(1)), answer: 'after' },
    ],
  },
};

// Witness and occupancy ---------------------------------------------------------------------------

const arrangement = fixtureIds(13);
/**
 * X and Y both lie in 1 January 1970 and X is before Y. Their windows are `[0, 86,400)` and
 * `(0, 86,400)`, which have the same midpoint, so the midpoint arrangement breaks `X < Y`
 * (plan 8.7). The witness has X at six hours and Y at eighteen.
 */
export const exampleArrangement: Fixture = {
  id: 'example-arrangement',
  title:
    'Strict rules with overlapping windows: a witness satisfies every rule, the midpoint does not',
  plan: '8.7',
  input: scenario(
    [momentaryEvent(arrangement(1), 'X'), momentaryEvent(arrangement(2), 'Y')],
    [
      dated(arrangement(11), arrangement(1), dayOf1970(0)),
      dated(arrangement(12), arrangement(2), dayOf1970(0)),
      before(arrangement(13), arrangement(1), arrangement(2)),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(start(arrangement(1)), range(days(0), days(1))),
      windowOf(start(arrangement(2)), range(days(0), days(1), '()')),
    ],
    arrangement: {
      witness: [
        { eventId: arrangement(1), value: '21600' },
        { eventId: arrangement(2), value: '64800' },
      ],
      rejected: [
        { eventId: arrangement(1), value: '43200' },
        { eventId: arrangement(2), value: '43200' },
      ],
    },
  },
};

const occupancy = fixtureIds(14);
/**
 * D starts somewhere in the first 30 days of 1970 and ends somewhere from day 10 to day 39. The
 * latest possible start (day 30) is after the earliest possible end (day 10), so no instant is
 * in every feasible duration: the definite core is empty (plan 10.4).
 *
 * E starts in days 0 to 9 and ends in days 20 to 29, so every feasible E is occupied from day 10
 * (the latest start) up to, but not including, day 20 (the earliest end, which an end can be):
 * the definite core is `[day 10, day 20)`.
 */
export const queryOccupancy: Fixture = {
  id: 'query-occupancy',
  title:
    'An uncertain duration with an empty definite core keeps the possible and definite filters apart',
  plan: '9.4, 10.4',
  input: scenario(
    [durationEvent(occupancy(1), 'D'), durationEvent(occupancy(2), 'E')],
    [
      datedRule(occupancy(11), start(occupancy(1)), betweenDays1970(0, 29)),
      datedRule(occupancy(12), end(occupancy(1)), betweenDays1970(10, 39)),
      datedRule(occupancy(13), start(occupancy(2)), betweenDays1970(0, 9)),
      datedRule(occupancy(14), end(occupancy(2)), betweenDays1970(20, 29)),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(start(occupancy(1)), range(days(0), days(30))),
      windowOf(end(occupancy(1)), range(days(10), days(40))),
      windowOf(start(occupancy(2)), range(days(0), days(10))),
      windowOf(end(occupancy(2)), range(days(20), days(30))),
    ],
    occupancy: [
      {
        eventId: occupancy(1),
        // The earliest start (day 0) is attainable; the end is exclusive.
        possibleExtent: range(days(0), days(40)),
        definiteCore: { empty: true },
        queries: [
          // Every feasible duration overlaps days 5 to 35 although none contains a common instant.
          { window: range(days(5), days(35)), possiblyActive: true, definitelyOverlaps: true },
          // Some feasible durations overlap days 12 to 18 and some do not.
          { window: range(days(12), days(18)), possiblyActive: true, definitelyOverlaps: false },
          { window: range(days(50), days(60)), possiblyActive: false, definitelyOverlaps: false },
        ],
      },
      {
        eventId: occupancy(2),
        possibleExtent: range(days(0), days(30)),
        definiteCore: range(days(10), days(20)),
        queries: [
          { window: range(days(12), days(18)), possiblyActive: true, definitelyOverlaps: true },
          // Some feasible E start after day 5, so some are not yet running in days 0 to 5.
          { window: range(days(0), days(5)), possiblyActive: true, definitelyOverlaps: false },
          // No E ends after day 30, and an end is excluded: days 30 to 35 are never occupied.
          { window: range(days(30), days(35)), possiblyActive: false, definitelyOverlaps: false },
        ],
      },
    ],
  },
};

export const orderFixtures: Fixture[] = [
  exactInstant,
  sameDayOrder,
  strictContradiction,
  floatingCycle,
  nonStrictCycle,
  gapContradiction,
  containmentGroup,
  openBounds,
  partialAnchoring,
  editReplacement,
  ruleRemoval,
  hiddenDependency,
  exampleArrangement,
  queryOccupancy,
];
