import type { ParticipationVersion } from '@/shared/model';

import {
  causeOf,
  end,
  entityWithLifespan,
  momentaryEvent,
  participation,
  range,
  rule,
  start,
  windowOf,
} from './build';
import {
  datedRule,
  dayOf1970,
  days,
  GREGORIAN_MARCH_625,
  GREGORIAN_YEAR_1000,
  GREGORIAN_YEAR_625,
  HIJRI_17_RAMADAN_2,
  instantAt,
  JULIAN_YEAR_450,
  JULIAN_YEAR_570,
} from './dates';
import { fixtureIds } from './ids';
import type { Fixture, FixtureEvent, FixtureRule } from './types';

/**
 * Fixtures about roles, lifespans, and ages (plan 2.2, 2.4, 5.9, 9.3). Where a number is a day of
 * early 1970 it is a day of January, counted from 0 (see `dates.ts`).
 */

const person = (id: string, lifespanId: string, name: string) =>
  entityWithLifespan(id, lifespanId, name);

function input(
  people: ReturnType<typeof person>[],
  events: FixtureEvent[],
  participations: ParticipationVersion[],
  rules: FixtureRule[],
): Fixture['input'] {
  return {
    entities: people.map((p) => p.entity),
    events: [...people.map((p) => p.lifespan), ...events],
    participations,
    rules,
  };
}

// After-end role ---------------------------------------------------------------------------------

const burial = fixtureIds(20);
const burialPerson = person(burial(1), burial(2), 'P');
/**
 * P died on day 9 and was buried on day 10. A burial has the role `after_end`, so P's death is at
 * or before it. Read as `exists_during`, the burial would have to start before the death ends,
 * and these dates would contradict: there is no such contradiction here.
 */
export const afterEndRole: Fixture = {
  id: 'after-end-role',
  title: 'A burial after the death: after_end raises no false contradiction',
  plan: '2.4',
  input: input(
    [burialPerson],
    [momentaryEvent(burial(10), 'Burial of P')],
    [participation(burial(1), burial(10), 'buried')],
    [
      datedRule(burial(21), end(burial(2)), dayOf1970(9)),
      datedRule(burial(22), { eventId: burial(10) }, dayOf1970(10)),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(end(burial(2)), range(days(9), days(10))),
      windowOf(start(burial(10)), range(days(10), days(11))),
      // Born before the death, which is before day 10.
      windowOf(start(burial(2)), range(null, days(10), '()')),
    ],
    order: [{ a: end(burial(2)), b: start(burial(10)), answer: 'before' }],
  },
};

// Implied rules, on and off ----------------------------------------------------------------------

const impliedOn = fixtureIds(21);
const impliedOnPerson = person(impliedOn(1), impliedOn(2), 'P');
/** P's death is on day 0 and the event is on day 9, but P is a combatant in it: `exists_during` cannot hold. */
export const impliedRulesOn: Fixture = {
  id: 'implied-rules-on',
  title: 'A combatant who died before the event: the implied rule makes a contradiction',
  plan: '2.4',
  input: input(
    [impliedOnPerson],
    [momentaryEvent(impliedOn(10), 'E')],
    [participation(impliedOn(1), impliedOn(10), 'combatant')],
    [
      datedRule(impliedOn(21), end(impliedOn(2)), dayOf1970(0)),
      datedRule(impliedOn(22), { eventId: impliedOn(10) }, dayOf1970(9)),
    ],
  ),
  expected: {
    consistent: false,
    contradiction: causeOf({
      authorRuleIds: [impliedOn(21), impliedOn(22)],
      participations: [{ entityId: impliedOn(1), eventId: impliedOn(10), roleKey: 'combatant' }],
      builtIn: ['implied_participation'],
    }),
  },
};

const impliedOff = fixtureIds(22);
const impliedOffPerson = person(impliedOff(1), impliedOff(2), 'P');
/** The same data with the author's switch on that one participation: no implied rule, no conflict. */
export const impliedRulesOff: Fixture = {
  id: 'implied-rules-off',
  title: 'The author disables the implied rules on one participation: no implied constraint',
  plan: '2.4',
  input: input(
    [impliedOffPerson],
    [momentaryEvent(impliedOff(10), 'E')],
    [participation(impliedOff(1), impliedOff(10), 'combatant', { impliedRulesEnabled: false })],
    [
      datedRule(impliedOff(21), end(impliedOff(2)), dayOf1970(0)),
      datedRule(impliedOff(22), { eventId: impliedOff(10) }, dayOf1970(9)),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(end(impliedOff(2)), range(days(0), days(1))),
      windowOf(start(impliedOff(10)), range(days(9), days(10))),
      windowOf(start(impliedOff(2)), range(null, days(1), '()')),
    ],
    entailments: [
      // The event starts after the death ends, which the implied rule would have forbidden.
      { a: start(impliedOff(10)), b: end(impliedOff(2)), strict: false, entailed: false },
    ],
  },
};

// Status from order -------------------------------------------------------------------------------

const order = fixtureIds(23);
const orderPerson = person(order(1), order(2), 'P');
/**
 * E is in March 625 and P was born in 625, so the two windows overlap. E is momentary and P took
 * part, so P existed at E: the status is `alive` from order, where the windows alone give
 * `possibly`. P is born between 1 January and the end of E's window, and E is at or after the birth.
 */
export const crossSectionByOrder: Fixture = {
  id: 'cross-section-order-not-windows',
  title: 'Overlapping windows but participation: alive from order, not from windows',
  plan: '3.3, 9.3',
  input: input(
    [orderPerson],
    [momentaryEvent(order(10), 'E')],
    [participation(order(1), order(10), 'combatant')],
    [
      datedRule(order(21), { eventId: order(10) }, GREGORIAN_MARCH_625),
      datedRule(order(22), start(order(2)), GREGORIAN_YEAR_625),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(start(order(10)), GREGORIAN_MARCH_625.window),
      // Born before E, which is before 1 April: the birth window shrinks at the top.
      windowOf(start(order(2)), range('-42444086400', '-42436310400')),
    ],
    entailments: [
      {
        a: start(order(2)),
        b: start(order(10)),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [{ entityId: order(1), eventId: order(10), roleKey: 'combatant' }],
          builtIn: ['implied_participation', 'momentary_equality'],
        }),
      },
    ],
    crossSection: {
      cursorEventId: order(10),
      entries: [
        {
          entityId: order(1),
          status: 'alive',
          // 0 is attained (born at E) and 90 days (1 January to 1 April) is not.
          age: range('0', '7776000'),
          roles: ['combatant'],
          naiveStatus: 'possibly',
          naiveAge: range('-26438400', '7776000', '()'),
        },
      ],
    },
  },
};

// Ongoing entity ----------------------------------------------------------------------------------

const ongoing = fixtureIds(24);
const ongoingGroup = entityWithLifespan(ongoing(1), ongoing(2), 'A group that still exists', {
  type: 'group',
  ongoing: true,
});
export const ongoingEntity: Fixture = {
  id: 'ongoing-entity',
  title: 'A group with no end has no death point; its status uses its birth only',
  plan: '2.2, 9.3',
  input: input(
    [ongoingGroup],
    [momentaryEvent(ongoing(10), 'E')],
    [participation(ongoing(1), ongoing(10), 'participant')],
    [
      datedRule(ongoing(21), start(ongoing(2)), JULIAN_YEAR_450),
      datedRule(ongoing(22), { eventId: ongoing(10) }, HIJRI_17_RAMADAN_2),
    ],
  ),
  expected: {
    consistent: true,
    absentPoints: [end(ongoing(2))],
    windows: [windowOf(start(ongoing(2)), JULIAN_YEAR_450.window)],
    crossSection: {
      cursorEventId: ongoing(10),
      entries: [
        {
          entityId: ongoing(1),
          status: 'alive',
          age: range('5465491200', '5497459200', '()'),
          roles: ['participant'],
        },
      ],
    },
  },
};

// Ages -------------------------------------------------------------------------------------------

const age = fixtureIds(25);
const agePerson = person(age(1), age(2), 'P');
/**
 * X is dated within 1000 CE (365 days). P is born two full Gregorian years after X, which is
 * between 729 and 1096 days (open). E is exactly 1100 days after X. Both P's birth and E move with
 * X, so `E - birth = 1100 days - (birth - X)` is in `(4, 371)` days whatever X is, while the two
 * calendar windows are each 365 or more days wide and subtract to `(-361, 736)` days.
 */
export const ageFromDifferenceBounds: Fixture = {
  id: 'age-from-difference-bounds',
  title: 'Born 2 years after X, E 1100 days after X: the age is tighter than subtracting windows',
  plan: '3.3, 5.9, 8.5',
  input: input(
    [agePerson],
    [momentaryEvent(age(10), 'X'), momentaryEvent(age(11), 'E')],
    [participation(age(1), age(11), 'combatant')],
    [
      datedRule(age(21), { eventId: age(10) }, GREGORIAN_YEAR_1000),
      rule(age(22), {
        kind: 'calendar_years_after',
        from: start(age(10)),
        to: start(age(2)),
        years: 2,
        calendar: 'gregorian',
        form: 'age',
      }),
      rule(age(23), {
        kind: 'gap',
        x: age(10),
        y: age(11),
        elapsed: { unit: 'days', min: '1100', max: '1100' },
      }),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(start(age(10)), GREGORIAN_YEAR_1000.window),
      // From 729 days after 1 January 1000 to 1096 days after 1 January 1001, both open.
      windowOf(start(age(2)), range('-30547238400', '-30483993600', '()')),
      windowOf(start(age(11)), range('-30515184000', '-30483648000')),
    ],
    differences: [
      { from: start(age(2)), to: start(age(11)), window: range('345600', '32054400', '()') },
    ],
    crossSection: {
      cursorEventId: age(11),
      entries: [
        {
          entityId: age(1),
          status: 'alive',
          age: range('345600', '32054400', '()'),
          roles: ['combatant'],
          naiveAge: range('-31190400', '63590400', '()'),
        },
      ],
    },
  },
};

const lunar = fixtureIds(26);
const lunarPerson = person(lunar(1), lunar(2), 'P');
/**
 * P is born within 570 CE and "died at 63 lunar years". The Hijri envelope of 63 years as an age is
 * 22,321 to 22,683 days between two days, and between 22,320 and 22,684 days (open) between two
 * instants. The death window is the birth window moved by that, never narrower than exact arithmetic.
 */
export const lunarAge: Fixture = {
  id: 'lunar-age',
  title: 'Died at 63 lunar years: the death window is widened conservatively',
  plan: '5.9',
  input: input(
    [lunarPerson],
    [momentaryEvent(lunar(10), 'Death of P')],
    [],
    [
      datedRule(lunar(21), start(lunar(2)), JULIAN_YEAR_570),
      rule(lunar(22), {
        kind: 'age_at_event',
        lifespanEventId: lunar(2),
        eventId: lunar(10),
        years: 63,
        calendar: 'hijri',
      }),
      rule(lunar(23), { kind: 'meets', x: lunar(2), y: lunar(10) }),
    ],
  ),
  expected: {
    consistent: true,
    windows: [
      windowOf(start(lunar(2)), JULIAN_YEAR_570.window),
      // Birth lower bound + 22,320 days, and birth upper bound + 22,684 days, both open.
      windowOf(start(lunar(10)), range('-42251068800', '-42188083200', '()')),
      windowOf(end(lunar(2)), range('-42251068800', '-42188083200', '()')),
    ],
    differences: [
      {
        from: start(lunar(2)),
        to: start(lunar(10)),
        window: range(days(22320), days(22684), '()'),
      },
    ],
  },
};

// Year-count forms -------------------------------------------------------------------------------

function yearCountFixture(
  block: number,
  form: 'age' | 'era',
  title: string,
  lower: number,
  upper: number,
): Fixture {
  const id = fixtureIds(block);
  return {
    id: `year-count-${form}-form`,
    title,
    plan: '5.9',
    input: {
      entities: [],
      events: [momentaryEvent(id(1), 'X'), momentaryEvent(id(2), 'Y')],
      participations: [],
      rules: [
        datedRule(id(11), { eventId: id(1) }, instantAt(0)),
        rule(id(12), {
          kind: 'calendar_years_after',
          from: start(id(1)),
          to: start(id(2)),
          years: 3,
          calendar: 'gregorian',
          form,
        }),
      ],
    },
    expected: {
      consistent: true,
      windows: [windowOf(start(id(2)), range(days(lower), days(upper), '()'))],
      differences: [
        { from: start(id(1)), to: start(id(2)), window: range(days(lower), days(upper), '()') },
      ],
    },
  };
}

/** Gregorian, N = 3: 3 full years is 1095 to 1460 days between days; "the 3rd year" is 730 to 1095. */
export const yearCountAgeForm = yearCountFixture(
  27,
  'age',
  '"3 full years after": between 1094 and 1461 days (open)',
  1094,
  1461,
);
export const yearCountEraForm = yearCountFixture(
  28,
  'era',
  '"in the 3rd year after": between 729 and 1096 days (open)',
  729,
  1096,
);

export const roleFixtures: Fixture[] = [
  afterEndRole,
  impliedRulesOn,
  impliedRulesOff,
  crossSectionByOrder,
  ongoingEntity,
  ageFromDifferenceBounds,
  lunarAge,
  yearCountAgeForm,
  yearCountEraForm,
];
