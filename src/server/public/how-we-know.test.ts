import { describe, expect, it } from 'vitest';

import type { EventTiming, RoleTimingProperty } from '@/shared/model';

import { howWeKnowClaims } from './how-we-know';
import type { HowWeKnowInput, PartOfRole } from './how-we-know';

const window = { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false };
const timing = (status: EventTiming['status'], basis: EventTiming['basis']): EventTiming => ({
  start: window,
  end: window,
  status,
  basis,
  explanationId: null,
});
const dates = { ah: '2 AH', ce: '624 CE' };
const base: HowWeKnowInput = {
  timing: timing('bounded', 'source'),
  dates,
  datingRules: 0,
  perspective: null,
  age: null,
};
const part = (
  timingProperty: RoleTimingProperty,
  roleLabel = 'Combatant',
  impliedRulesEnabled = true,
): PartOfRole => ({ roleLabel, timingProperty, impliedRulesEnabled });
const as = (...parts: PartOfRole[]) => ({ name: 'ʿAlī', parts });

describe('the claims behind an event', () => {
  it('starts with the date and where it comes from', () => {
    expect(howWeKnowClaims(base)).toEqual([
      { kind: 'date', dates, basis: 'The sources date this event directly.' },
    ]);
    expect(
      howWeKnowClaims({ ...base, timing: timing('bounded', 'inferred'), datingRules: 2 }),
    ).toEqual([
      {
        kind: 'date',
        dates,
        basis:
          'No source gives this date. It is worked out from the dates of other events and the order between them. Based on 2 dating rules.',
      },
    ]);
  });

  it('says an undated event is placed only by its order, with no date to claim', () => {
    expect(
      howWeKnowClaims({ ...base, timing: timing('unbounded', 'inferred'), dates: null }),
    ).toEqual([
      {
        kind: 'date',
        dates: null,
        basis: 'No source dates this event. It is placed only by its order in the story.',
      },
    ]);
  });

  it('says what a part in the event means for the life, by the timing property of the role', () => {
    const claim = (property: RoleTimingProperty) =>
      howWeKnowClaims({ ...base, perspective: as(part(property)) })[1];
    expect(claim('exists_during')).toEqual({
      kind: 'text',
      text: 'ʿAlī was alive and present',
      basis: 'Took part as Combatant, and taking part means being alive during the event.',
    });
    expect(claim('ends_in_event')).toMatchObject({
      text: 'The life of ʿAlī ended in this event',
    });
    expect(claim('begins_in_event')).toMatchObject({
      text: 'The life of ʿAlī began in this event',
    });
    expect(claim('after_end')).toMatchObject({ text: 'The life of ʿAlī was already over' });
  });

  it('claims nothing about the life for a role with no timing property', () => {
    expect(howWeKnowClaims({ ...base, perspective: as(part('none', 'Mentioned')) })).toHaveLength(
      1,
    );
  });

  it('claims nothing about the life when the author switched the role’s implied rule off', () => {
    expect(
      howWeKnowClaims({ ...base, perspective: as(part('exists_during', 'Combatant', false)) }),
    ).toHaveLength(1);
  });

  it('joins two roles of one property into one claim', () => {
    const claims = howWeKnowClaims({
      ...base,
      perspective: as(part('exists_during', 'Witness'), part('exists_during', 'Combatant')),
    });
    expect(claims).toHaveLength(2);
    expect(claims[1]).toMatchObject({
      basis:
        'Took part as Witness and Combatant, and taking part means being alive during the event.',
    });
  });

  it('ends with the age, in both year types, when one is shown', () => {
    const age = { lunar: 'Age 23 to 26', solar: 'Age 22 to 25' };
    const claims = howWeKnowClaims({ ...base, perspective: as(part('exists_during')), age });
    expect(claims.map((claim) => claim.kind)).toEqual(['date', 'text', 'age']);
    expect(claims[2]).toMatchObject({ kind: 'age', age });
    expect(howWeKnowClaims({ ...base, age }).map((claim) => claim.kind)).toEqual(['date', 'age']);
  });
});
