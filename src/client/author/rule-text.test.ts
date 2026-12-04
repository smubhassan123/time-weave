import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { normalizeProductRule } from '@/shared/model';
import type { DateOriginal, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ruleText } from './rule-text';
import { LIFESPAN_ID, ageRule, birthRule } from './testing/builders';

function dateRule(endpoint: 'start' | 'end', form: Partial<DateForm>): TimingRule {
  const result = dateRuleFields({ ...emptyDateForm(), ...form });
  if (!result.ok) {
    throw new Error(result.message);
  }
  return normalizeProductRule({
    kind: 'endpoint_date',
    x: { eventId: LIFESPAN_ID, endpoint },
    date: result.fields,
  });
}

describe('ruleText', () => {
  it('words a window as a window, never as a day', () => {
    expect(ruleText(birthRule, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Born sometime between 572 CE and 574 CE',
      means: 'Means: Sometime between 572 CE and 574 CE.',
    });
  });

  it('words a year, a month, and a day each at its own precision', () => {
    const julian = { calendar: 'julian' } as const;
    expect(
      ruleText(
        dateRule('start', { ...julian, from: { ...emptyDateParts(), year: '573' } }),
        'person',
        LIFESPAN_ID,
      ),
    ).toEqual({ sentence: 'Born in 573 CE', means: 'Means: In 573 CE.' });
    expect(
      ruleText(
        dateRule('start', {
          ...julian,
          from: { ...emptyDateParts(), precision: 'day', year: '1250', month: '3', day: '5' },
        }),
        'person',
        LIFESPAN_ID,
      ),
    ).toEqual({ sentence: 'Born on 5 March 1250 CE', means: 'Means: In 5 March 1250 CE.' });
  });

  it('words a Hijri date in the Hijri calendar and says what the CE window is, with its tolerance', () => {
    const rule = dateRule('end', {
      from: { ...emptyDateParts(), precision: 'month', year: '13', month: '6' },
    });
    expect(ruleText(rule, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Died in Jumādā II 13 AH',
      means:
        'Means: Sometime between July 634 CE and September 634 CE. Hijri dates allow 2 days either way for the sighting of the moon.',
    });
  });

  it('words an age with the calendar’s kind of year', () => {
    expect(ruleText(ageRule, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Died aged 63, in lunar years',
      means: 'Means: 63 full lunar years pass from the birth to the death.',
    });
    const solar = normalizeProductRule({
      kind: 'calendar_years_after',
      from: { eventId: LIFESPAN_ID, endpoint: 'start' },
      to: { eventId: LIFESPAN_ID, endpoint: 'end' },
      years: 40,
      calendar: 'julian',
      form: 'age',
    });
    expect(ruleText(solar, 'polity', LIFESPAN_ID).sentence).toBe('Ended aged 40, in solar years');
  });

  it('uses the lifespan names of the entity type', () => {
    const founding = dateRule('start', { from: { ...emptyDateParts(), year: '41' } });
    expect(ruleText(founding, 'polity', LIFESPAN_ID).sentence).toBe('Founded in 41 AH');
    expect(ruleText(founding, 'group', LIFESPAN_ID).sentence).toBe('Emerged in 41 AH');
    const end = dateRule('end', { from: { ...emptyDateParts(), year: '132' } });
    expect(ruleText(end, 'polity', LIFESPAN_ID).sentence).toBe('Ended in 132 AH');
  });

  it('says a date saved as text is not interpreted yet, and blocks nothing', () => {
    const original: DateOriginal | null = null;
    const pending = normalizeProductRule({
      kind: 'endpoint_date',
      x: { eventId: LIFESPAN_ID, endpoint: 'start' },
      date: {
        originalText: 'in the year of the elephant',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original, bound: null, approximate: false },
      },
    });
    expect(ruleText(pending, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Born: in the year of the elephant',
      means: strings.author.entity.rules.pendingMeans,
    });
  });

  it('words an approximate date as a label that fixes no dates', () => {
    const rule = dateRule('start', {
      calendar: 'julian',
      approximate: true,
      from: { ...emptyDateParts(), year: '570' },
    });
    expect(ruleText(rule, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Born around 570 CE',
      means: strings.author.entity.rules.approximateMeans,
    });
  });

  it('words a tolerance as the window it gives, and says it is give or take', () => {
    const rule = dateRule('start', {
      calendar: 'julian',
      approximate: true,
      toleranceYears: '5',
      from: { ...emptyDateParts(), year: '570' },
    });
    expect(ruleText(rule, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Born in 570 CE, give or take 5 years',
      means: 'Means: Sometime between 565 CE and 575 CE.',
    });
  });

  it('words an intercalation-uncertain Hijri date by its own widening, not the two-day one', () => {
    const uncertain = { calendar: 'hijri', intercalationUncertain: true } as const;
    const pending = dateRule('start', { ...uncertain, from: { ...emptyDateParts(), year: '2' } });
    expect(ruleText(pending, 'person', LIFESPAN_ID)).toEqual({
      sentence: 'Born: 2 AH',
      means: strings.author.entity.rules.intercalationPendingMeans,
    });
    const widened = dateRule('start', {
      ...uncertain,
      intercalationDays: '30',
      from: { ...emptyDateParts(), year: '2' },
    });
    const words = ruleText(widened, 'person', LIFESPAN_ID);
    expect(words.sentence).toBe('Born in 2 AH, intercalation uncertain');
    expect(words.means).toContain('widened by 30 days either way');
    expect(words.means).not.toContain('allow 2 days');
  });

  it('describes any other rule on the lifespan generally', () => {
    const rule = normalizeProductRule({
      kind: 'at_or_before',
      x: { eventId: LIFESPAN_ID, endpoint: 'start' },
      y: { eventId: '00000000-0000-4000-8000-0000000000f1', endpoint: 'start' },
    });
    expect(ruleText(rule, 'person', LIFESPAN_ID)).toEqual({
      sentence: strings.author.entity.rules.kept,
      means: strings.author.entity.rules.keptMeans,
    });
  });
});
