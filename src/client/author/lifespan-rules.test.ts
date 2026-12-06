import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { AXIS_POLICY_ID } from '@/shared/calendar';
import { normalizeProductRule, timingRuleSchema } from '@/shared/model';
import type { DateRuleFields, TimingRule } from '@/shared/model';

import { draftOfRule, newRuleDraft, ownRuleIds, ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import {
  AGE_RULE_ID,
  BIRTH_RULE_ID,
  LIFESPAN_ID,
  SOURCE_ID,
  birthRule,
  storedAge,
  storedBirth,
  storedRules,
} from './testing/builders';

const ID = '00000000-0000-4000-8000-0000000000f1';

describe('newRuleDraft', () => {
  it('starts a date rule on the start or the end of the lifespan, and an age rule', () => {
    expect(newRuleDraft('start', ID)).toMatchObject({ kind: 'date', endpoint: 'start', id: ID });
    expect(newRuleDraft('end', ID)).toMatchObject({ kind: 'date', endpoint: 'end' });
    expect(newRuleDraft('age', ID)).toMatchObject({ kind: 'age', calendar: 'hijri', years: '' });
  });

  it('cannot be turned into a rule until it is filled in', () => {
    expect(ruleOfDraft(newRuleDraft('start', ID), LIFESPAN_ID).ok).toBe(false);
    expect(ruleOfDraft(newRuleDraft('age', ID), LIFESPAN_ID).ok).toBe(false);
  });
});

describe('ruleOfDraft', () => {
  it('makes a date rule on the lifespan endpoint, with the window the calendar worked out', () => {
    const draft: LifespanRuleDraft = {
      kind: 'date',
      id: ID,
      citations: [],
      endpoint: 'end',
      date: {
        ...emptyDateForm(),
        from: { ...emptyDateParts(), precision: 'month', year: '13', month: '6' },
      },
    };
    const result = ruleOfDraft(draft, LIFESPAN_ID);
    expect(result).toMatchObject({
      ok: true,
      rule: {
        kind: 'endpoint_window',
        eventA: { eventId: LIFESPAN_ID, endpoint: 'end' },
        sourceCalendar: 'hijri',
        sourcePrecision: 'month',
        normalizationState: 'normalized',
      },
    });
    expect(result.ok && timingRuleSchema.safeParse(result.rule).success).toBe(true);
  });

  it('makes "N full years" from the start of the lifespan to its end, in the chosen calendar', () => {
    const result = ruleOfDraft(
      { kind: 'age', id: ID, citations: [], calendar: 'gregorian', years: '63' },
      LIFESPAN_ID,
    );
    expect(result).toEqual({
      ok: true,
      rule: expect.objectContaining({
        kind: 'elapsed_calendar_years',
        eventA: { eventId: LIFESPAN_ID, endpoint: 'start' },
        eventB: { eventId: LIFESPAN_ID, endpoint: 'end' },
        definition: { years: 63 },
        sourceCalendar: 'gregorian',
        yearCountForm: 'age',
      }) as unknown,
    });
    expect(result.ok && timingRuleSchema.safeParse(result.rule).success).toBe(true);
  });

  it.each(['', 'abc', '-1', '1.5', '99999'])('refuses the age %j', (years) => {
    const result = ruleOfDraft(
      { kind: 'age', id: ID, citations: [], calendar: 'hijri', years },
      LIFESPAN_ID,
    );
    expect(result.ok).toBe(false);
  });

  it('accepts an age of 0', () => {
    expect(
      ruleOfDraft(
        { kind: 'age', id: ID, citations: [], calendar: 'hijri', years: '0' },
        LIFESPAN_ID,
      ).ok,
    ).toBe(true);
  });

  it('gives a kept rule back as it is', () => {
    expect(
      ruleOfDraft({ kind: 'kept', id: ID, citations: [], rule: birthRule }, LIFESPAN_ID),
    ).toEqual({
      ok: true,
      rule: birthRule,
    });
  });
});

describe('draftOfRule', () => {
  it('shows a stored birth window as a date rule on the start, and keeps its sources', () => {
    expect(draftOfRule(storedBirth, LIFESPAN_ID)).toMatchObject({
      kind: 'date',
      id: BIRTH_RULE_ID,
      endpoint: 'start',
      citations: [{ sourceId: SOURCE_ID }],
      date: {
        calendar: 'julian',
        mode: 'between',
        from: { precision: 'year', year: '572' },
        to: { precision: 'year', year: '574' },
      },
    });
  });

  it('shows a stored age as an age rule', () => {
    expect(draftOfRule(storedAge, LIFESPAN_ID)).toEqual({
      kind: 'age',
      id: AGE_RULE_ID,
      citations: [],
      calendar: 'hijri',
      years: '63',
    });
  });

  it('shows an age stored as the age rule kind the same way', () => {
    const rule: TimingRule = {
      kind: 'age',
      eventA: { eventId: LIFESPAN_ID, endpoint: 'start' },
      eventB: { eventId: LIFESPAN_ID, endpoint: 'end' },
      definition: { years: 63 },
      definitionSchemaVersion: 1,
      originalText: null,
      normalizationState: 'not_required',
      normalizationPolicyVersion: null,
      sourceCalendar: 'hijri',
      sourcePrecision: null,
      yearCountForm: 'age',
    };
    expect(draftOfRule({ ruleId: ID, rule, citations: [] }, LIFESPAN_ID)).toMatchObject({
      kind: 'age',
      calendar: 'hijri',
      years: '63',
    });
  });

  it('turns a draft back into the stored rule it came from', () => {
    for (const stored of storedRules) {
      const draft = draftOfRule(stored, LIFESPAN_ID);
      expect(ruleOfDraft(draft, LIFESPAN_ID)).toEqual({ ok: true, rule: stored.rule });
    }
  });

  it('shows approximate and pending dates as dates the editor can change', () => {
    for (const date of [
      { approximate: true, toleranceYears: '5', intercalationUncertain: false },
      { approximate: true, toleranceYears: '', intercalationUncertain: false },
      { approximate: false, toleranceYears: '', intercalationUncertain: true },
    ]) {
      const form = {
        ...emptyDateForm(),
        calendar: date.intercalationUncertain ? ('hijri' as const) : ('julian' as const),
        from: { ...emptyDateParts(), year: '570' },
        ...date,
      };
      const fields = dateRuleFields(form);
      if (!fields.ok) {
        throw new Error(fields.message);
      }
      const stored = normalizeProductRule({
        kind: 'endpoint_date',
        x: { eventId: LIFESPAN_ID, endpoint: 'start' },
        date: fields.fields,
      });
      expect(draftOfRule({ ruleId: ID, rule: stored, citations: [] }, LIFESPAN_ID)).toMatchObject({
        kind: 'date',
        endpoint: 'start',
        date: form,
      });
    }
  });

  it('keeps every other rule as it is: one the editor does not know is never rewritten', () => {
    const birth = { eventId: LIFESPAN_ID, endpoint: 'start' } as const;
    const date = (fields: DateRuleFields): TimingRule =>
      normalizeProductRule({ kind: 'endpoint_date', x: birth, date: fields });
    const others: TimingRule[] = [
      // A date that is saved as text and not interpreted yet.
      date({
        originalText: 'in the year of the elephant',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: false },
      }),
      // A normalized date that does not read as the editor's own (it names no original).
      date({
        originalText: 'x',
        normalizationState: 'normalized',
        normalizationPolicyVersion: AXIS_POLICY_ID,
        definition: {
          original: {
            form: 'date',
            calendar: 'gregorian',
            precision: 'instant',
            year: 1970,
            month: 1,
            day: 1,
            secondOfDay: 5,
          },
          bound: { lower: '5', lowerInclusive: true, upper: '5', upperInclusive: true },
          approximate: false,
        },
      }),
      // Birth before another event.
      normalizeProductRule({
        kind: 'at_or_before',
        x: birth,
        y: { eventId: ID, endpoint: 'start' },
      }),
      // An age counted as an era, not as full years.
      normalizeProductRule({
        kind: 'calendar_years_after',
        from: birth,
        to: { eventId: LIFESPAN_ID, endpoint: 'end' },
        years: 3,
        calendar: 'hijri',
        form: 'era',
      }),
    ];
    for (const rule of others) {
      expect(draftOfRule({ ruleId: ID, rule, citations: [] }, LIFESPAN_ID)).toEqual({
        kind: 'kept',
        id: ID,
        citations: [],
        rule,
      });
    }
  });
});

describe('ownRuleIds', () => {
  const OTHER_EVENT = '00000000-0000-4000-8000-0000000000e9';

  it('lists the rules that name only the lifespan, and leaves out one tied to another event', () => {
    const tied = normalizeProductRule({
      kind: 'before',
      x: LIFESPAN_ID,
      y: OTHER_EVENT,
    });
    const drafts: LifespanRuleDraft[] = [
      ...storedRules.map((stored) => draftOfRule(stored, LIFESPAN_ID)),
      { kind: 'kept', id: ID, citations: [], rule: tied },
    ];
    expect(ownRuleIds(drafts, LIFESPAN_ID)).toEqual(storedRules.map((stored) => stored.ruleId));
  });
});
