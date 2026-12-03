import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { normalizeProductRule, productRuleSchema, timingRuleSchema } from '@/shared/model';
import type { AuthoredRule, ProductRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import { bodyOfRule, draftOfRule, newEventRuleDraft, ruleOfDraft } from './event-rules';
import type { EventRuleBody, EventRuleContext, EventRuleDraft } from './event-rules';
import { ALI_LIFE_ID, BADR_ID, EVENT_ID, EVENT_RULE_ID, HIJRA_ID, UHUD_ID } from './testing/events';

const text = strings.author.event.rules.errors;

const ctx: EventRuleContext = { eventId: EVENT_ID, kind: 'duration' };
const moment: EventRuleContext = { eventId: EVENT_ID, kind: 'momentary' };

const draftOf = (body: EventRuleBody): EventRuleDraft => ({
  ...body,
  id: EVENT_RULE_ID,
  sourceIds: [],
});
const stored = (draft: EventRuleDraft, context = ctx): AuthoredRule => {
  const result = ruleOfDraft(draft, context);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return { ruleId: EVENT_RULE_ID, rule: result.rule, sourceIds: [] };
};

const order = (
  relation: Extract<EventRuleBody, { kind: 'order' }>['relation'],
  patch: Partial<Extract<EventRuleBody, { kind: 'order' }>> = {},
): EventRuleBody => ({
  kind: 'order',
  relation,
  otherId: UHUD_ID,
  mine: 'start',
  theirs: 'end',
  ...patch,
});

const days = (min: string, max: string) => ({ unit: 'days' as const, min, max });

const startDate = (() => {
  const date = dateRuleFields({
    ...emptyDateForm(),
    calendar: 'hijri',
    from: { ...emptyDateParts(), precision: 'month', year: '5', month: '10' },
  });
  if (!date.ok) {
    throw new Error(date.message);
  }
  return date.fields;
})();

/**
 * Every product rule of plan 5.8 that the author offers, as the editor drafts it for the event
 * under edit (`EVENT_ID`) and the product rule it must come to.
 */
const cases: {
  name: string;
  body: EventRuleBody;
  product: ProductRule;
  context?: EventRuleContext;
}[] = [
  { name: 'before', body: order('before'), product: { kind: 'before', x: EVENT_ID, y: UHUD_ID } },
  { name: 'after', body: order('after'), product: { kind: 'after', x: EVENT_ID, y: UHUD_ID } },
  {
    name: 'starts_before',
    body: order('starts_before'),
    product: { kind: 'starts_before', x: EVENT_ID, y: UHUD_ID },
  },
  {
    name: 'at_or_before',
    body: order('at_or_before', { mine: 'end', theirs: 'start' }),
    product: {
      kind: 'at_or_before',
      x: { eventId: EVENT_ID, endpoint: 'end' },
      y: { eventId: UHUD_ID, endpoint: 'start' },
    },
  },
  {
    name: 'same_time',
    body: order('same_time'),
    product: { kind: 'same_time', x: EVENT_ID, y: UHUD_ID },
  },
  { name: 'meets', body: order('meets'), product: { kind: 'meets', x: EVENT_ID, y: UHUD_ID } },
  {
    name: 'contained_in',
    body: order('inside'),
    product: { kind: 'contained_in', x: EVENT_ID, y: UHUD_ID },
  },
  {
    name: 'gap (this began after the other ended)',
    body: { kind: 'gap', direction: 'after', otherId: UHUD_ID, elapsed: days('3', '5') },
    product: {
      kind: 'gap',
      x: UHUD_ID,
      y: EVENT_ID,
      elapsed: { unit: 'days', min: '3', max: '5' },
    },
  },
  {
    name: 'gap (this ended before the other began)',
    body: { kind: 'gap', direction: 'before', otherId: UHUD_ID, elapsed: days('', '5') },
    product: {
      kind: 'gap',
      x: EVENT_ID,
      y: UHUD_ID,
      elapsed: { unit: 'days', min: null, max: '5' },
    },
  },
  {
    name: 'duration',
    body: { kind: 'duration', elapsed: { unit: 'hours', min: '1.5', max: '4' } },
    product: {
      kind: 'duration',
      x: EVENT_ID,
      elapsed: { unit: 'hours', min: '1.5', max: '4' },
    },
  },
  {
    name: 'endpoint_date on the end of a lasting event',
    body: { kind: 'date', endpoint: 'end', date: dateForm() },
    product: {
      kind: 'endpoint_date',
      x: { eventId: EVENT_ID, endpoint: 'end' },
      date: startDate,
    },
  },
  {
    name: 'endpoint_date on a moment (its occurrence)',
    body: { kind: 'date', endpoint: 'start', date: dateForm() },
    product: { kind: 'endpoint_date', x: { eventId: EVENT_ID }, date: startDate },
    context: moment,
  },
  {
    name: 'age_at_event',
    body: { kind: 'age', lifespanEventId: ALI_LIFE_ID, calendar: 'hijri', years: '63' },
    product: {
      kind: 'age_at_event',
      lifespanEventId: ALI_LIFE_ID,
      eventId: EVENT_ID,
      years: 63,
      calendar: 'hijri',
    },
  },
  {
    name: 'calendar_years_after in the age form',
    body: {
      kind: 'years',
      otherId: HIJRA_ID,
      theirs: 'start',
      mine: 'end',
      form: 'age',
      calendar: 'hijri',
      years: '3',
    },
    product: {
      kind: 'calendar_years_after',
      from: { eventId: HIJRA_ID, endpoint: 'start' },
      to: { eventId: EVENT_ID, endpoint: 'end' },
      years: 3,
      calendar: 'hijri',
      form: 'age',
    },
  },
  {
    name: 'calendar_years_after in the era form',
    body: {
      kind: 'years',
      otherId: HIJRA_ID,
      theirs: 'end',
      mine: 'start',
      form: 'era',
      calendar: 'julian',
      years: '3',
    },
    product: {
      kind: 'calendar_years_after',
      from: { eventId: HIJRA_ID, endpoint: 'end' },
      to: { eventId: EVENT_ID, endpoint: 'start' },
      years: 3,
      calendar: 'julian',
      form: 'era',
    },
  },
];

function dateForm() {
  return {
    ...emptyDateForm(),
    calendar: 'hijri' as const,
    from: { ...emptyDateParts(), precision: 'month' as const, year: '5', month: '10' },
  };
}

describe('the payload of every rule kind', () => {
  it('stores an amount in its canonical form', () => {
    const result = ruleOfDraft(
      draftOf({ kind: 'duration', elapsed: { unit: 'hours', min: '1.50', max: '04' } }),
      ctx,
    );
    expect(result.ok).toBe(false);
    expect(
      ruleOfDraft(
        draftOf({ kind: 'duration', elapsed: { unit: 'hours', min: '1.50', max: '4' } }),
        ctx,
      ),
    ).toMatchObject({ ok: true, rule: { definition: { unit: 'hours', min: '1.5', max: '4' } } });
  });

  it('covers all twelve product rules of plan 5.8', () => {
    const offered = productRuleSchema.options.map((option) => option.shape.kind.value).sort();
    expect(offered).toHaveLength(12);
    const covered = [...new Set(cases.map(({ product }) => product.kind))].sort();
    expect(covered).toEqual(offered);
  });

  it.each(cases.map((c) => [c.name, c] as const))(
    '%s: the draft maps to the product rule’s stored rule, and reads back as the same draft',
    (_name, { body, product, context = ctx }) => {
      const draft = draftOf(body);
      const result = ruleOfDraft(draft, context);
      expect(result).toEqual({ ok: true, rule: normalizeProductRule(product) });
      if (!result.ok) {
        return;
      }
      expect(timingRuleSchema.safeParse(result.rule).success).toBe(true);
      const shown = draftOfRule(
        { ruleId: EVENT_RULE_ID, rule: result.rule, sourceIds: [] },
        context,
      );
      // The draft, with the amounts as stored: `1.50` is kept as `1.5`.
      expect(shown).toMatchObject({ ...body, id: EVENT_RULE_ID, sourceIds: [] });
      expect(ruleOfDraft(shown, context)).toEqual(result);
    },
  );

  it('maps the reverse readings of an order rule to the other event’s side', () => {
    expect(ruleOfDraft(draftOf(order('starts_after')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'starts_before', x: UHUD_ID, y: EVENT_ID }),
    });
    expect(ruleOfDraft(draftOf(order('met_by')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'meets', x: UHUD_ID, y: EVENT_ID }),
    });
    expect(ruleOfDraft(draftOf(order('contains')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'contained_in', x: UHUD_ID, y: EVENT_ID }),
    });
  });

  it('reads a rule stored from the other event’s side as the same relation from this one', () => {
    // Made while editing the other event: "Uḥud came before the Trench", i.e. end(Uḥud) < start(this).
    const fromUhud = stored(draftOf(order('before', { otherId: EVENT_ID })), {
      eventId: UHUD_ID,
      kind: 'duration',
    });
    expect(draftOfRule(fromUhud, ctx)).toMatchObject({
      kind: 'order',
      relation: 'after',
      otherId: UHUD_ID,
    });
    const inside = stored(draftOf(order('inside', { otherId: EVENT_ID })), {
      eventId: UHUD_ID,
      kind: 'duration',
    });
    expect(draftOfRule(inside, ctx)).toMatchObject({ relation: 'contains', otherId: UHUD_ID });
    const gap = stored(
      draftOf({ kind: 'gap', direction: 'after', otherId: EVENT_ID, elapsed: days('1', '2') }),
      { eventId: UHUD_ID, kind: 'duration' },
    );
    expect(draftOfRule(gap, ctx)).toMatchObject({
      kind: 'gap',
      direction: 'before',
      otherId: UHUD_ID,
    });
  });
});

describe('a rule the editor only keeps', () => {
  const keptFor = (rule: ProductRule, context = ctx) =>
    draftOfRule(
      { ruleId: EVENT_RULE_ID, rule: normalizeProductRule(rule), sourceIds: [] },
      context,
    );

  it('is kept whole when it is not about this event, or reads only from the other side', () => {
    const rules: ProductRule[] = [
      // Not this event's date.
      { kind: 'endpoint_date', x: { eventId: UHUD_ID, endpoint: 'start' }, date: startDate },
      // "At or before" from the other event's side.
      {
        kind: 'at_or_before',
        x: { eventId: UHUD_ID, endpoint: 'start' },
        y: { eventId: EVENT_ID, endpoint: 'end' },
      },
      // The duration of another event.
      { kind: 'duration', x: UHUD_ID, elapsed: { unit: 'days', min: '1', max: null } },
      // Two other events.
      { kind: 'before', x: UHUD_ID, y: BADR_ID },
      // This event as the earlier point of an age.
      {
        kind: 'age_at_event',
        lifespanEventId: EVENT_ID,
        eventId: UHUD_ID,
        years: 3,
        calendar: 'hijri',
      },
      // Calendar years counted from this event.
      {
        kind: 'calendar_years_after',
        from: { eventId: EVENT_ID, endpoint: 'start' },
        to: { eventId: UHUD_ID, endpoint: 'start' },
        years: 3,
        calendar: 'hijri',
        form: 'age',
      },
    ];
    for (const rule of rules) {
      const draft = keptFor(rule);
      expect(draft).toMatchObject({ kind: 'kept', rule: normalizeProductRule(rule) });
      expect(ruleOfDraft(draft, ctx)).toEqual({ ok: true, rule: normalizeProductRule(rule) });
    }
  });

  it('is kept when it compares endpoints the product rules never make', () => {
    const rule = normalizeProductRule({ kind: 'before', x: EVENT_ID, y: UHUD_ID });
    if (rule.kind !== 'endpoint_order') {
      throw new Error('expected an order rule');
    }
    // Start before end, strictly: no product rule says this.
    const odd = {
      ...rule,
      eventA: { eventId: EVENT_ID, endpoint: 'start' as const },
      eventB: { eventId: UHUD_ID, endpoint: 'end' as const },
    };
    expect(bodyOfRule(odd, ctx)).toBeNull();
  });

  it('keeps an exact instant, which the date form cannot show', () => {
    const instant = normalizeProductRule({
      kind: 'endpoint_date',
      x: { eventId: EVENT_ID, endpoint: 'start' },
      date: {
        originalText: 'x',
        normalizationState: 'normalized',
        normalizationPolicyVersion: 'civil-axis-v1',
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
      },
    });
    expect(bodyOfRule(instant, ctx)).toBeNull();
  });
});

describe('what stops a rule from being saved', () => {
  const message = (body: EventRuleBody, context = ctx) => {
    const result = ruleOfDraft(draftOf(body), context);
    return result.ok ? null : result.message;
  };

  it('needs the other event, and not this one', () => {
    expect(message(order('after', { otherId: '' }))).toBe(text.chooseEvent);
    expect(message(order('after', { otherId: EVENT_ID }))).toBe(text.itself);
    expect(message({ kind: 'gap', direction: 'after', otherId: '', elapsed: days('1', '') })).toBe(
      text.chooseEvent,
    );
  });

  it('needs a date, with the calendar module’s reason when it is impossible', () => {
    expect(message({ kind: 'date', endpoint: 'start', date: emptyDateForm() })).toBe(
      strings.author.entity.date.errors.year,
    );
  });

  it('needs an amount in digits, not below 0, and the least not above the most', () => {
    const gap = (min: string, max: string) =>
      message({ kind: 'gap', direction: 'after', otherId: UHUD_ID, elapsed: days(min, max) });
    expect(gap('', '')).toBe(text.noAmount);
    expect(gap('soon', '')).toBe(text.amount);
    expect(gap('-1', '')).toBe(text.amount);
    expect(gap('1e3', '')).toBe(text.amount);
    expect(gap('5', '3')).toBe(text.minOverMax);
    expect(gap('0.5', '')).toBeNull();
    expect(gap('3', '3')).toBeNull();
  });

  it('needs an age to be a whole number of years within the calendar, for a person and a calendar', () => {
    const age = (patch: Partial<Extract<EventRuleBody, { kind: 'age' }>>) =>
      message({
        kind: 'age',
        lifespanEventId: ALI_LIFE_ID,
        calendar: 'hijri',
        years: '63',
        ...patch,
      });
    expect(age({})).toBeNull();
    expect(age({ lifespanEventId: '' })).toBe(text.choosePerson);
    expect(age({ calendar: '' })).toBe(text.chooseCalendar);
    expect(age({ years: 'sixty' })).toMatch(/^Enter the years as a whole number from 0 to \d+\.$/);
    expect(age({ years: '-3' })).toMatch(/whole number/);
  });

  describe('“N years after”: a form and a calendar are required, never defaulted (plan 5.9)', () => {
    const years = (patch: Partial<Extract<EventRuleBody, { kind: 'years' }>>) =>
      message({
        kind: 'years',
        otherId: HIJRA_ID,
        theirs: 'start',
        mine: 'start',
        form: 'age',
        calendar: 'hijri',
        years: '3',
        ...patch,
      });

    it('starts with neither chosen, so a new one cannot be saved as it is', () => {
      const fresh = newEventRuleDraft('years', EVENT_RULE_ID);
      expect(fresh).toMatchObject({ kind: 'years', form: '', calendar: '' });
      const filledIn = draftOf({
        kind: 'years',
        otherId: HIJRA_ID,
        theirs: 'start',
        mine: 'start',
        form: '',
        calendar: '',
        years: '3',
      });
      expect(ruleOfDraft(filledIn, ctx)).toEqual({
        ok: false,
        message: text.chooseForm,
      });
    });

    it('refuses a missing form and a missing calendar, each with its own message', () => {
      expect(years({})).toBeNull();
      expect(years({ form: '' })).toBe(text.chooseForm);
      expect(years({ calendar: '' })).toBe(text.chooseCalendar);
      expect(years({ form: '', calendar: '' })).toBe(text.chooseForm);
    });

    it('stores the form and calendar the author chose', () => {
      for (const form of ['age', 'era'] as const) {
        for (const calendar of ['hijri', 'julian', 'gregorian'] as const) {
          const result = ruleOfDraft(
            draftOf({
              kind: 'years',
              otherId: HIJRA_ID,
              theirs: 'start',
              mine: 'start',
              form,
              calendar,
              years: '2',
            }),
            ctx,
          );
          expect(result).toMatchObject({
            ok: true,
            rule: { kind: 'elapsed_calendar_years', yearCountForm: form, sourceCalendar: calendar },
          });
        }
      }
    });

    it('counts the Nth year from 1, and keeps the years within the calendar', () => {
      expect(years({ form: 'era', years: '0' })).toMatch(/from 1 to/);
      expect(years({ form: 'age', years: '0' })).toBeNull();
      expect(years({ years: '100000' })).toMatch(/whole number from 0 to/);
    });

    it('needs the other event', () => {
      expect(years({ otherId: '' })).toBe(text.chooseEvent);
    });
  });
});

describe('newEventRuleDraft', () => {
  it('starts each kind of rule empty, with nothing chosen for the author', () => {
    for (const kind of ['date', 'order', 'gap', 'duration', 'age', 'years'] as const) {
      const draft = newEventRuleDraft(kind, EVENT_RULE_ID);
      expect(draft).toMatchObject({ kind, id: EVENT_RULE_ID, sourceIds: [] });
      expect(ruleOfDraft(draft, ctx).ok).toBe(false);
    }
  });
});
