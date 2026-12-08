import fc from 'fast-check';

import type { DateForm } from '@/shared/authoring';
import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { normalizeProductRule } from '@/shared/model';
import type { Endpoint, TimingRule } from '@/shared/model';

import { EVENT_ID, UHUD_ID } from './events';

/**
 * Arbitrary stored rules that name `EVENT_ID` (the event being edited) as their first event, as
 * their second, or as both, for the property tests of the rule drafts. The shapes are written
 * out here from the stored schema, not made by the product rules, so a shape the editor has no
 * product rule for is still tried.
 */

const RELATION = {
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
} as const;

const endpoint = fc.constantFrom<Endpoint>('start', 'end');
const calendar = fc.constantFrom('hijri', 'julian', 'gregorian' as const);

/** The two events a rule names: this one first, this one second, or this one twice. */
const events = fc.constantFrom(
  { a: EVENT_ID, b: UHUD_ID },
  { a: UHUD_ID, b: EVENT_ID },
  { a: EVENT_ID, b: EVENT_ID },
);

const points = fc.record({ events, a: endpoint, b: endpoint }).map(({ events: ids, a, b }) => ({
  eventA: { eventId: ids.a, endpoint: a },
  eventB: { eventId: ids.b, endpoint: b },
}));

const elapsed = fc
  .record({
    unit: fc.constantFrom('seconds', 'minutes', 'hours', 'days' as const),
    min: fc.nat(500),
    more: fc.nat(500),
    shown: fc.constantFrom('both', 'min', 'max' as const),
  })
  .map(({ unit, min, more, shown }) => ({
    unit,
    min: shown === 'max' ? null : String(min),
    max: shown === 'min' ? null : String(min + more),
  }));

const years = fc.nat(300);

const order = points.chain((pair) =>
  fc.boolean().map((strict): TimingRule => ({
    kind: 'endpoint_order',
    ...pair,
    definition: { strict },
    ...RELATION,
  })),
);

const equality = points.map((pair): TimingRule => ({
  kind: 'equality',
  ...pair,
  definition: {},
  ...RELATION,
}));

const containment = events.map(({ a, b }): TimingRule => ({
  kind: 'containment',
  eventA: { eventId: a },
  eventB: { eventId: b },
  definition: {},
  ...RELATION,
}));

const gap = fc.tuple(points, elapsed).map(([pair, definition]): TimingRule => ({
  kind: 'elapsed_gap',
  ...pair,
  definition,
  ...RELATION,
}));

const duration = elapsed.map((definition): TimingRule => ({
  kind: 'duration',
  eventA: { eventId: EVENT_ID },
  definition,
  ...RELATION,
}));

const age = fc.tuple(points, years, calendar).map(([pair, count, sourceCalendar]): TimingRule => ({
  kind: 'age',
  ...pair,
  definition: { years: count },
  ...RELATION,
  sourceCalendar,
  yearCountForm: 'age',
}));

const calendarYears = fc
  .tuple(points, years, calendar, fc.constantFrom('age', 'era' as const))
  .map(([pair, count, sourceCalendar, yearCountForm]): TimingRule => ({
    kind: 'elapsed_calendar_years',
    ...pair,
    // The Nth year of an era counts from 1.
    definition: { years: yearCountForm === 'era' ? count + 1 : count },
    ...RELATION,
    sourceCalendar,
    yearCountForm,
  }));

/** Every stored rule between events: order, same time, containment, gaps, durations, years. */
export const relationRules: fc.Arbitrary<TimingRule> = fc.oneof(
  order,
  equality,
  containment,
  gap,
  duration,
  age,
  calendarYears,
);

// Dates ----------------------------------------------------------------------------------------

const part = (min: number, max: number) => fc.integer({ min, max }).map(String);

/** A date the author can type: one date, a window, an exact time, or only words. */
const dateForm: fc.Arbitrary<DateForm> = fc
  .record({
    calendar: fc.constantFrom('hijri', 'julian', 'gregorian' as const),
    mode: fc.constantFrom('on', 'between', 'pending', 'around' as const),
    precision: fc.constantFrom('year', 'month', 'day', 'instant' as const),
    era: fc.constantFrom('ce', 'bce' as const),
    year: part(1, 1500),
    month: part(1, 12),
    day: part(1, 28),
    time: fc.constantFrom('', '00:00:00', '12:30', '23:59:59'),
    to: part(1501, 1600),
    note: fc.constantFrom('', 'as the sources say'),
    wording: fc.constantFrom('in the spring', 'around the treaty'),
    approximate: fc.boolean(),
  })
  .map(
    ({
      calendar: cal,
      mode,
      precision,
      era,
      year,
      month,
      day,
      time,
      to,
      note,
      wording,
      approximate,
    }) => ({
      ...emptyDateForm(),
      calendar: cal,
      mode,
      from: {
        ...emptyDateParts(),
        precision,
        era: cal === 'hijri' ? 'ce' : era,
        year,
        month,
        day,
        time,
      },
      to: { ...emptyDateParts(), precision: 'year', year: to },
      note,
      wording,
      approximate,
    }),
  );

/**
 * A stored date rule on the event: what the date form writes for a form the author typed. A
 * moment has an occurrence window, and a lasting event a window on the start or the end.
 */
export const dateRules = (momentary: boolean): fc.Arbitrary<TimingRule> =>
  fc
    .tuple(dateForm, endpoint)
    .chain(([form, at]) => {
      const date = dateRuleFields(form);
      return date.ok
        ? fc.constant(
            normalizeProductRule({
              kind: 'endpoint_date',
              x: momentary ? { eventId: EVENT_ID } : { eventId: EVENT_ID, endpoint: at },
              date: date.fields,
            }),
          )
        : // A form the calendar refuses (a Hijri exact time, a month that is not a month) is no rule.
          fc.constant(null);
    })
    .filter((rule): rule is TimingRule => rule !== null);
