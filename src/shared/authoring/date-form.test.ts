import { describe, expect, it } from 'vitest';

import { AXIS_POLICY_ID } from '@/shared/calendar';
import { dateCases } from '@/shared/fixtures';
import { DATE_NOTE_MAX, dateFieldsSchema } from '@/shared/model';
import type { DateRuleFields } from '@/shared/model';
import { strings } from '@/shared/strings';

import { dateFormOfRule, dateRuleFields, emptyDateForm, emptyDateParts } from './date-form';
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

describe('dateRuleFields: approximate wording and the intercalation flag', () => {
  const around = (patch: Partial<DateForm>) =>
    form({ calendar: 'gregorian', approximate: true, from: parts({ year: '1250' }), ...patch });

  it('saves "around 1250" with no tolerance as a label only, with no bound (plan 5.12)', () => {
    expect(dateRuleFields(around({}))).toEqual({
      ok: true,
      fields: {
        originalText: 'Around 1250 CE',
        normalizationState: 'not_required',
        normalizationPolicyVersion: null,
        definition: {
          original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1250 },
          bound: null,
          approximate: true,
        },
      },
    });
  });

  it('bounds an approximate year only by the tolerance the author gave, and keeps it', () => {
    const result = dateRuleFields(around({ toleranceYears: '5' }));
    const fixture = dateCases.find(({ id }) => id === 'date-around-with-tolerance');
    expect(result).toMatchObject({
      ok: true,
      fields: {
        originalText: 'Around 1250 CE (± 5 years)',
        normalizationState: 'normalized',
        definition: {
          original: {
            form: 'date',
            calendar: 'gregorian',
            precision: 'year',
            year: 1250,
            toleranceYears: 5,
          },
          bound: fixture?.window,
          approximate: true,
        },
      },
    });
    expect(result.ok && dateFieldsSchema.safeParse(result.fields).success).toBe(true);
  });

  it('refuses a tolerance that is not a whole number, or on a date finer than a year', () => {
    expect(dateRuleFields(around({ toleranceYears: 'five' }))).toEqual({
      ok: false,
      message: text.tolerance,
    });
    expect(
      dateRuleFields(
        around({
          toleranceYears: '5',
          from: parts({ precision: 'month', year: '1250', month: '3' }),
        }),
      ),
    ).toEqual({ ok: false, message: text.toleranceNeedsYear });
  });

  it('ignores a tolerance left over after the wording stopped being approximate', () => {
    expect(dateRuleFields(around({ approximate: false, toleranceYears: '5' }))).toMatchObject({
      ok: true,
      fields: { definition: { approximate: false, original: { year: 1250 } } },
    });
    expect(dateRuleFields(around({ approximate: false, toleranceYears: '5' }))).not.toMatchObject({
      fields: { definition: { original: { toleranceYears: 5 } } },
    });
  });

  describe('an early Hijri date with intercalation uncertain (plan 5.3)', () => {
    const uncertain = (patch: Partial<DateForm> = {}) =>
      form({
        calendar: 'hijri',
        intercalationUncertain: true,
        from: parts({ year: '2' }),
        ...patch,
      });

    it('stays pending with its words and its original when no days are given', () => {
      expect(dateRuleFields(uncertain())).toEqual({
        ok: true,
        fields: {
          originalText: '2 AH',
          normalizationState: 'pending',
          normalizationPolicyVersion: null,
          definition: {
            original: {
              form: 'date',
              calendar: 'hijri',
              precision: 'year',
              year: 2,
              intercalationUncertain: true,
            },
            bound: null,
            approximate: false,
          },
        },
      });
    });

    it('widens by the days the author chose, wider than the sighting tolerance', () => {
      const known = dateRuleFields(form({ calendar: 'hijri', from: parts({ year: '2' }) }));
      const widened = dateRuleFields(uncertain({ intercalationDays: '30' }));
      expect(widened).toMatchObject({
        ok: true,
        fields: {
          normalizationState: 'normalized',
          definition: {
            original: { intercalationUncertain: true, intercalationToleranceDays: 30 },
            approximate: false,
          },
        },
      });
      expect(widened.ok && known.ok && widened.fields.definition.bound).not.toEqual(
        known.ok && known.fields.definition.bound,
      );
    });

    it('refuses days below the sighting tolerance, and the flag together with "around"', () => {
      expect(dateRuleFields(uncertain({ intercalationDays: '1' }))).toEqual({
        ok: false,
        message: 'Enter the days either way as a whole number, 2 or more.',
      });
      expect(dateRuleFields(uncertain({ approximate: true }))).toEqual({
        ok: false,
        message: text.approximateAndIntercalation,
      });
    });

    it('ignores the flag once the calendar is not Hijri', () => {
      expect(
        dateRuleFields(uncertain({ calendar: 'julian', from: parts({ year: '570' }) })),
      ).toMatchObject({ ok: true, fields: { normalizationState: 'normalized' } });
    });
  });

  it('shows each of them again in the form, and enters them as the same date', () => {
    const forms = [
      around({}),
      around({ toleranceYears: '5' }),
      form({ calendar: 'hijri', intercalationUncertain: true, from: parts({ year: '2' }) }),
      form({
        calendar: 'hijri',
        intercalationUncertain: true,
        intercalationDays: '30',
        from: parts({ year: '2' }),
      }),
    ];
    for (const input of forms) {
      const saved = dateRuleFields(input);
      if (!saved.ok || saved.fields.definition.original === null) {
        throw new Error('expected a saved date');
      }
      const shown = dateFormOfRule(saved.fields);
      expect(shown).toEqual(input);
      expect(dateRuleFields(shown)).toEqual(saved);
    }
  });
});

describe('the wording of a date', () => {
  const born = (note: string) => form({ calendar: 'julian', from: parts({ year: '570' }), note });

  it('is saved beside the date, trimmed, and moves no bound', () => {
    const plain = dateRuleFields(born(''));
    const worded = dateRuleFields(born('  Rabīʿ al-Awwal, in the Year of the Elephant '));
    if (!plain.ok || !worded.ok) {
      throw new Error('expected saved dates');
    }
    expect(plain.fields.definition).not.toHaveProperty('note');
    expect(worded.fields.definition.note).toBe('Rabīʿ al-Awwal, in the Year of the Elephant');
    expect(worded.fields.definition.bound).toEqual(plain.fields.definition.bound);
    expect(worded.fields.originalText).toBe(plain.fields.originalText);
  });

  it('is kept on a date with no bound too', () => {
    const saved = dateRuleFields(
      form({
        calendar: 'julian',
        from: parts({ year: '570' }),
        approximate: true,
        note: 'about the year of the treaty',
      }),
    );
    expect(saved).toMatchObject({
      ok: true,
      fields: { definition: { bound: null, note: 'about the year of the treaty' } },
    });
  });

  it('shows again in the form', () => {
    const input = born('Rabīʿ al-Awwal, in the Year of the Elephant');
    const saved = dateRuleFields(input);
    if (!saved.ok || saved.fields.definition.original === null) {
      throw new Error('expected a saved date');
    }
    expect(dateFormOfRule(saved.fields)).toEqual(input);
  });

  it('refuses a wording that is too long', () => {
    expect(dateRuleFields(born('x'.repeat(DATE_NOTE_MAX + 1)))).toMatchObject({ ok: false });
  });
});

describe('the date cases of the acceptance fixtures', () => {
  // A tolerance is not entered as a date; everything else, an exact instant too, is.
  const enterable = dateCases.filter(({ toleranceYears }) => toleranceYears === undefined);

  it('has cases to check', () => {
    expect(enterable.length).toBeGreaterThan(8);
  });

  it.each(enterable.map((fixture) => [fixture.id, fixture] as const))(
    '%s: the form shows the stored date, and enters it again as the same window',
    (_id, fixture) => {
      const shown = dateFormOfRule({
        originalText: fixture.originalText,
        normalizationState: 'normalized',
        normalizationPolicyVersion: AXIS_POLICY_ID,
        definition: { original: fixture.original, bound: fixture.window, approximate: false },
      });
      expect(dateRuleFields(shown)).toMatchObject({
        ok: true,
        fields: { definition: { original: fixture.original, bound: fixture.window } },
      });
    },
  );
});

describe('an exact time of day', () => {
  const at = (patch: Partial<DateParts>, calendar: DateForm['calendar'] = 'gregorian') =>
    form({
      calendar,
      from: parts({ precision: 'instant', year: '1970', month: '1', day: '1', ...patch }),
    });

  it('is an exact instant on a solar day, worded with the time', () => {
    const result = dateRuleFields(at({ time: '01:02:03' }));
    expect(result).toMatchObject({
      ok: true,
      fields: {
        originalText: '1 January 1970 CE, 01:02:03',
        normalizationState: 'normalized',
        definition: {
          original: {
            form: 'date',
            calendar: 'gregorian',
            precision: 'instant',
            year: 1970,
            month: 1,
            day: 1,
            secondOfDay: 3723,
          },
          bound: { lower: '3723', lowerInclusive: true, upper: '3723', upperInclusive: true },
          approximate: false,
        },
      },
    });
    expect(result.ok && dateFieldsSchema.safeParse(result.fields).success).toBe(true);
  });

  it('takes hh:mm for hh:mm:00, and shows the stored second as hh:mm:ss', () => {
    const result = dateRuleFields(at({ time: '23:59' }));
    expect(result).toMatchObject({
      ok: true,
      fields: { definition: { original: { secondOfDay: 86340 } } },
    });
    if (!result.ok) {
      throw new Error(result.message);
    }
    expect(dateFormOfRule(result.fields).from).toMatchObject({
      precision: 'instant',
      time: '23:59:00',
    });
  });

  it('is shown again in the form, and entered as the same date', () => {
    const saved = dateRuleFields(at({ time: '06:30:15' }, 'julian'));
    if (!saved.ok) {
      throw new Error(saved.message);
    }
    expect(dateRuleFields(dateFormOfRule(saved.fields))).toEqual(saved);
  });

  it('needs a real time, and not a Hijri day, which has no exact time', () => {
    for (const time of ['', 'noon', '24:00', '12:60', '12:00:60', '1:2']) {
      expect(dateRuleFields(at({ time }))).toEqual({ ok: false, message: text.time });
    }
    expect(dateRuleFields(at({ time: '12:00', year: '2' }, 'hijri'))).toEqual({
      ok: false,
      message: text.instantHijri,
    });
  });
});

describe('a date that is only words', () => {
  const words = (patch: Partial<DateForm>) =>
    form({ mode: 'pending', wording: 'in the spring', ...patch });

  it('waits to be placed, with the words as written and no bound', () => {
    const result = dateRuleFields(words({ wording: '  in the spring ', note: 'so they say' }));
    expect(result).toEqual({
      ok: true,
      fields: {
        originalText: 'in the spring',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: false, note: 'so they say' },
      },
    });
  });

  it('is approximate wording that needs no placing when it says “around”', () => {
    expect(dateRuleFields(words({ mode: 'around' }))).toMatchObject({
      ok: true,
      fields: {
        normalizationState: 'not_required',
        definition: { original: null, bound: null, approximate: true },
      },
    });
  });

  it('needs the words, and keeps them short enough', () => {
    expect(dateRuleFields(words({ wording: '  ' }))).toEqual({ ok: false, message: text.wording });
    expect(dateRuleFields(words({ note: 'x'.repeat(DATE_NOTE_MAX + 1) }))).toMatchObject({
      ok: false,
    });
  });

  it('is shown again in the form for each way it can be stored', () => {
    const stored: DateRuleFields[] = [
      {
        originalText: 'a',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: false },
      },
      {
        originalText: 'a',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: true, note: 'n' },
      },
      {
        originalText: 'a',
        normalizationState: 'not_required',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: true },
      },
    ];
    for (const fields of stored) {
      expect(dateRuleFields(dateFormOfRule(fields))).toEqual({ ok: true, fields });
    }
  });
});
