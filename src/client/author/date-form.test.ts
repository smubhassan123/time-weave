import { describe, expect, it } from 'vitest';

import { AXIS_POLICY_ID } from '@/shared/calendar';
import { dateCases } from '@/shared/fixtures';
import { dateFieldsSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import { dateFormOfOriginal, dateRuleFields, emptyDateForm, emptyDateParts } from './date-form';
import type { DateForm, DateParts } from './date-form';

const text = strings.author.entity.date.errors;

const parts = (patch: Partial<DateParts>): DateParts => ({ ...emptyDateParts(), ...patch });
const form = (patch: Partial<DateForm>): DateForm => ({ ...emptyDateForm(), ...patch });

describe('dateRuleFields', () => {
  it('turns a Julian year into the whole year, never a day (plan 5.4)', () => {
    const result = dateRuleFields(form({ calendar: 'julian', from: parts({ year: '570' }) }));
    expect(result).toEqual({
      ok: true,
      fields: {
        originalText: '570 CE',
        normalizationState: 'normalized',
        normalizationPolicyVersion: AXIS_POLICY_ID,
        definition: {
          original: { form: 'date', calendar: 'julian', precision: 'year', year: 570 },
          bound: {
            lower: '-44179516800',
            lowerInclusive: true,
            upper: '-44147980800',
            upperInclusive: false,
          },
          approximate: false,
        },
      },
    });
  });

  it('turns "between" into a window from the start of the first to the end of the last', () => {
    const result = dateRuleFields(
      form({
        calendar: 'julian',
        mode: 'between',
        from: parts({ year: '572' }),
        to: parts({ year: '574' }),
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      fields: {
        originalText: 'between 572 CE and 574 CE',
        definition: {
          original: { form: 'window', calendar: 'julian', from: { year: 572 }, to: { year: 574 } },
          bound: { lower: '-44116444800', upper: '-44021750400', upperInclusive: false },
        },
      },
    });
  });

  it('widens a Hijri date by the sighting tolerance, through the calendar module', () => {
    const result = dateRuleFields(
      form({ from: parts({ precision: 'month', year: '13', month: '6' }) }),
    );
    expect(result).toMatchObject({
      ok: true,
      fields: {
        originalText: 'Jumādā II 13 AH',
        definition: { bound: { lower: '-42141600000', upper: '-42138748800' } },
      },
    });
  });

  it('counts BCE years the astronomical way: 1 BCE is year 0', () => {
    const result = dateRuleFields(
      form({
        calendar: 'julian',
        from: parts({ precision: 'day', era: 'bce', year: '44', month: '3', day: '15' }),
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      fields: {
        definition: {
          original: {
            form: 'date',
            calendar: 'julian',
            precision: 'day',
            year: -43,
            month: 3,
            day: 15,
          },
        },
      },
    });
  });

  it('ignores the era of a Hijri date', () => {
    expect(dateRuleFields(form({ from: parts({ era: 'bce', year: '3' }) }))).toMatchObject({
      ok: true,
      fields: { definition: { original: { year: 3 } } },
    });
  });

  it('produces fields the model accepts', () => {
    const result = dateRuleFields(
      form({
        calendar: 'gregorian',
        from: parts({ precision: 'day', year: '2000', month: '2', day: '29' }),
      }),
    );
    expect(result.ok && dateFieldsSchema.safeParse(result.fields).success).toBe(true);
  });

  it.each([
    ['a missing year', form({}), text.year],
    ['a year that is not a number', form({ from: parts({ year: 'abc' }) }), text.year],
    ['year 0', form({ from: parts({ year: '0' }) }), text.year],
    ['a missing month', form({ from: parts({ precision: 'month', year: '3' }) }), text.month],
    ['month 13', form({ from: parts({ precision: 'month', year: '3', month: '13' }) }), text.month],
    ['a missing day', form({ from: parts({ precision: 'day', year: '3', month: '1' }) }), text.day],
  ])('refuses %s with a message', (_name, input, message) => {
    expect(dateRuleFields(input)).toEqual({ ok: false, message });
  });

  it('refuses a day the calendar does not have, with the calendar’s reason', () => {
    const result = dateRuleFields(
      form({
        calendar: 'gregorian',
        from: parts({ precision: 'day', year: '1900', month: '2', day: '29' }),
      }),
    );
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.message).toMatch(/February 1900 CE/);
  });

  it('refuses a window that ends before it starts, and one with a bad second date', () => {
    expect(
      dateRuleFields(
        form({
          calendar: 'julian',
          mode: 'between',
          from: parts({ year: '574' }),
          to: parts({ year: '572' }),
        }),
      ),
    ).toEqual({ ok: false, message: 'The window ends before it starts' });
    expect(
      dateRuleFields(
        form({ calendar: 'julian', mode: 'between', from: parts({ year: '572' }), to: parts({}) }),
      ),
    ).toEqual({ ok: false, message: text.year });
  });
});

describe('the date cases of the acceptance fixtures', () => {
  // An instant, and a tolerance, are not dates this form enters.
  const enterable = dateCases.filter(
    ({ original, toleranceYears }) =>
      toleranceYears === undefined &&
      (original.form === 'window' || original.precision !== 'instant'),
  );

  it('has cases to check', () => {
    expect(enterable.length).toBeGreaterThan(8);
  });

  it.each(enterable.map((fixture) => [fixture.id, fixture] as const))(
    '%s: the form shows the stored date, and enters it again as the same window',
    (_id, fixture) => {
      const shown = dateFormOfOriginal(fixture.original);
      expect(shown).not.toBeNull();
      const result = shown === null ? null : dateRuleFields(shown);
      expect(result).toMatchObject({
        ok: true,
        fields: { definition: { original: fixture.original, bound: fixture.window } },
      });
    },
  );

  it('cannot show an exact instant', () => {
    const instant = dateCases.find(
      ({ original }) => original.form === 'date' && original.precision === 'instant',
    );
    expect(instant && dateFormOfOriginal(instant.original)).toBeNull();
  });
});
