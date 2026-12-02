import { describe, expect, it } from 'vitest';

import {
  comparisonResponseSchema,
  currentReleaseResponseSchema,
  eventTimingSchema,
} from './public-api';
import { uuid } from './testing/ids';

const HIJRA = uuid(10);
const ALI = uuid(1);
const ABU_BAKR = uuid(2);

const timing = {
  start: { lower: '1728000', upper: '4320000', lowerInclusive: true, upperInclusive: false },
  end: { lower: '1814400', upper: '4406400', lowerInclusive: true, upperInclusive: false },
  status: 'bounded',
  basis: 'source',
  explanationId: 'explanation-hijra-42',
};

/** The comparison example of plan 9.5, with uuids for the illustrative ids. */
const comparison = {
  release: uuid(42),
  axis: { unit: 'second', policyVersion: 'civil-axis-v1', displayCalendars: ['hijri', 'ce'] },
  lanes: [
    { entityId: ALI, type: 'person', lifespanEventId: uuid(11) },
    { entityId: ABU_BAKR, type: 'person', lifespanEventId: uuid(12) },
  ],
  events: [{ id: HIJRA, title: 'Hijra', kind: 'duration', displayClass: 'event', timing }],
  participations: [
    {
      entityId: ABU_BAKR,
      eventId: HIJRA,
      role: 'companion',
      roleLabel: 'Companion on the journey',
      headline: 'Accompanied the Prophet on the journey',
    },
    {
      entityId: ALI,
      eventId: HIJRA,
      role: 'stayed-behind',
      roleLabel: 'Stayed behind in Mecca',
      headline: null,
    },
  ],
  periods: [{ id: uuid(20), eventId: uuid(20) }],
  orderSummary: { [`${uuid(21)},${HIJRA}.start`]: 'after' },
  nextCursor: null,
};

describe('comparison response', () => {
  it('accepts the plan 9.5 example', () => {
    expect(comparisonResponseSchema.parse(comparison)).toEqual(comparison);
  });

  it('accepts only the engine order words in the order summary', () => {
    for (const answer of ['before', 'after', 'same_time', 'unknown']) {
      const orderSummary = { [`${uuid(21)},${HIJRA}.start`]: answer };
      expect(comparisonResponseSchema.safeParse({ ...comparison, orderSummary }).success).toBe(
        true,
      );
    }
    const orderSummary = { [`${uuid(21)},${HIJRA}.start`]: 'later' };
    expect(comparisonResponseSchema.safeParse({ ...comparison, orderSummary }).success).toBe(false);
  });

  it('accepts an empty selection and a next cursor', () => {
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        lanes: [],
        events: [],
        participations: [],
        periods: [],
        orderSummary: {},
        nextCursor: 'abc',
      }).success,
    ).toBe(true);
  });

  it('rejects displayDate in an event timing', () => {
    const withDisplayDate = {
      ...comparison,
      events: [{ ...comparison.events[0], timing: { ...timing, displayDate: '3 AH' } }],
    };
    expect(comparisonResponseSchema.safeParse(withDisplayDate).success).toBe(false);
    expect(eventTimingSchema.safeParse({ ...timing, displayDate: '3 AH' }).success).toBe(false);
  });

  it('rejects a narrative on a participation', () => {
    const withNarrative = {
      ...comparison,
      participations: [{ ...comparison.participations[0], narrative: { type: 'doc' } }],
    };
    expect(comparisonResponseSchema.safeParse(withNarrative).success).toBe(false);
  });

  it('rejects displayDate or other extra keys at the top level and on events and axis', () => {
    expect(comparisonResponseSchema.safeParse({ ...comparison, displayDate: 'x' }).success).toBe(
      false,
    );
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        events: [{ ...comparison.events[0], displayDate: 'x' }],
      }).success,
    ).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, epoch: 0 },
      }).success,
    ).toBe(false);
  });

  it('rejects a timing window that is not a valid bound object', () => {
    for (const start of [
      { ...timing.start, lower: 1728000 },
      { ...timing.start, lower: 'Infinity' },
      { ...timing.start, lower: null, lowerInclusive: true },
      { lower: '5', upper: '1', lowerInclusive: true, upperInclusive: true },
    ]) {
      expect(eventTimingSchema.safeParse({ ...timing, start }).success).toBe(false);
    }
  });

  it('rejects an axis in any unit but seconds, and an empty list of display calendars', () => {
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, unit: 'day' },
      }).success,
    ).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, displayCalendars: [] },
      }).success,
    ).toBe(false);
  });

  it('rejects an unknown status, basis, or lane type', () => {
    expect(eventTimingSchema.safeParse({ ...timing, status: 'anchored' }).success).toBe(false);
    expect(eventTimingSchema.safeParse({ ...timing, basis: 'guess' }).success).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        lanes: [{ ...comparison.lanes[0], type: 'city' }],
      }).success,
    ).toBe(false);
  });
});

describe('current release response', () => {
  it('holds the release id only', () => {
    expect(currentReleaseResponseSchema.safeParse({ release: uuid(42) }).success).toBe(true);
    expect(currentReleaseResponseSchema.safeParse({ release: uuid(42), extra: 1 }).success).toBe(
      false,
    );
    expect(currentReleaseResponseSchema.safeParse({}).success).toBe(false);
  });
});
