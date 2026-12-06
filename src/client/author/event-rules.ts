import { dateFormOfOriginal, dateRuleFields, emptyDateForm } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { getCalendar } from '@/shared/calendar';
import {
  assertNever,
  compareDecimal,
  fillTemplate,
  formatDecimal,
  parseDecimal,
} from '@/shared/helpers';
import { normalizeProductRule } from '@/shared/model';
import type {
  AuthoredRule,
  Citation,
  ElapsedDefinition,
  Endpoint,
  EventKind,
  ProductRule,
  SourceCalendar,
  TimingRule,
  YearCountForm,
} from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.event.rules;

/**
 * The timing rules of an event that the event editor edits (plan 7.1), as the author fills them
 * in, seen from the event being edited. Each draft is turned into a stored rule by `ruleOfDraft`
 * and a stored rule into a draft by `draftOfRule`; the two are inverse for every rule the editor
 * offers. A rule the editor does not know how to show is a `kept` draft: it is shown, and it can
 * be removed, but never rewritten here.
 *
 * The twelve product rules of plan 5.8 each have a draft: before, after, starts before, at or
 * before, same time, meets, and contained in are the `order` relations (from either side of the
 * rule, so a rule reads right from both of its events); gap, duration, endpoint date, age at
 * event, and N calendar years after have their own.
 */

export interface EventRuleContext {
  readonly eventId: string;
  readonly kind: EventKind;
}

/** How the edited event stands to the other event of an order rule. */
export const ORDER_RELATIONS = [
  'after',
  'before',
  'starts_before',
  'starts_after',
  'at_or_before',
  'same_time',
  'meets',
  'met_by',
  'inside',
  'contains',
] as const;
export type OrderRelation = (typeof ORDER_RELATIONS)[number];

export const ELAPSED_UNITS = ['seconds', 'minutes', 'hours', 'days'] as const;
export type ElapsedUnit = (typeof ELAPSED_UNITS)[number];

/** A gap or duration as typed: an amount at least, an amount at most, or both. */
export interface ElapsedForm {
  readonly unit: ElapsedUnit;
  readonly min: string;
  readonly max: string;
}

export const emptyElapsed = (): ElapsedForm => ({ unit: 'days', min: '', max: '' });

/** The shapes of rule the editor offers, without the id and sources every draft carries. */
export type EventRuleBody =
  | {
      /** The date the event began or ended; a moment has one date, whichever endpoint says. */
      readonly kind: 'date';
      readonly endpoint: Endpoint;
      readonly date: DateForm;
    }
  | {
      readonly kind: 'order';
      readonly relation: OrderRelation;
      readonly otherId: string;
      /** The endpoints compared by "at or before": this event's, and the other event's. */
      readonly mine: Endpoint;
      readonly theirs: Endpoint;
    }
  | {
      /** The time between the end of one event and the start of the next. */
      readonly kind: 'gap';
      /** `after`: this event began a while after the other ended. `before`: it ended before. */
      readonly direction: 'after' | 'before';
      readonly otherId: string;
      readonly elapsed: ElapsedForm;
    }
  | { readonly kind: 'duration'; readonly elapsed: ElapsedForm }
  | {
      /** "Aged N at this event": N full years from the start of a lifespan to this event. */
      readonly kind: 'age';
      readonly lifespanEventId: string;
      /** Empty until the author chooses: a missing calendar is an error, never a default. */
      readonly calendar: SourceCalendar | '';
      readonly years: string;
    }
  | {
      /** "N years after" another event's endpoint, in the form and calendar the author chose. */
      readonly kind: 'years';
      readonly otherId: string;
      readonly theirs: Endpoint;
      readonly mine: Endpoint;
      /** Empty until the author chooses: "N full years after" or "in the Nth year after". */
      readonly form: YearCountForm | '';
      readonly calendar: SourceCalendar | '';
      readonly years: string;
    };

interface Identity {
  readonly id: string;
  readonly citations: readonly Citation[];
}

export type EventRuleDraft =
  (EventRuleBody & Identity) | (Identity & { readonly kind: 'kept'; readonly rule: TimingRule });

/** What "+ Add a timing rule" can add. */
export const NEW_RULE_KINDS = ['date', 'order', 'gap', 'duration', 'age', 'years'] as const;
export type NewEventRuleKind = (typeof NEW_RULE_KINDS)[number];

function newBody(kind: NewEventRuleKind): EventRuleBody {
  switch (kind) {
    case 'date':
      return { kind, endpoint: 'start', date: emptyDateForm() };
    case 'order':
      return { kind, relation: 'after', otherId: '', mine: 'start', theirs: 'end' };
    case 'gap':
      return { kind, direction: 'after', otherId: '', elapsed: emptyElapsed() };
    case 'duration':
      return { kind, elapsed: emptyElapsed() };
    case 'age':
      return { kind, lifespanEventId: '', calendar: '', years: '' };
    case 'years':
      return {
        kind,
        otherId: '',
        theirs: 'start',
        mine: 'start',
        form: '',
        calendar: '',
        years: '',
      };
    default:
      return assertNever(kind);
  }
}

export function newEventRuleDraft(kind: NewEventRuleKind, id: string): EventRuleDraft {
  return { ...newBody(kind), id, citations: [] };
}

export type RuleResult =
  | { readonly ok: true; readonly rule: TimingRule }
  | { readonly ok: false; readonly message: string };

const fail = (message: string): RuleResult => ({ ok: false, message });

// Amounts --------------------------------------------------------------------------------------

type AmountResult = { readonly ok: true; readonly amount: string | null } | { readonly ok: false };

/** An amount of seconds, minutes, hours, or days: blank for none, else a decimal not below 0. */
function readAmount(value: string): AmountResult {
  const trimmed = value.trim();
  if (trimmed === '') {
    return { ok: true, amount: null };
  }
  try {
    const amount = parseDecimal(trimmed);
    return amount.unscaled < 0n ? { ok: false } : { ok: true, amount: formatDecimal(amount) };
  } catch {
    return { ok: false };
  }
}

type ElapsedResult =
  | { readonly ok: true; readonly elapsed: ElapsedDefinition }
  | { readonly ok: false; readonly message: string };

function elapsedOf(form: ElapsedForm): ElapsedResult {
  const min = readAmount(form.min);
  const max = readAmount(form.max);
  if (!min.ok || !max.ok) {
    return { ok: false, message: text.errors.amount };
  }
  if (min.amount === null && max.amount === null) {
    return { ok: false, message: text.errors.noAmount };
  }
  if (
    min.amount !== null &&
    max.amount !== null &&
    compareDecimal(parseDecimal(min.amount), parseDecimal(max.amount)) > 0
  ) {
    return { ok: false, message: text.errors.minOverMax };
  }
  return { ok: true, elapsed: { unit: form.unit, min: min.amount, max: max.amount } };
}

const elapsedFormOf = (elapsed: ElapsedDefinition): ElapsedForm => ({
  unit: elapsed.unit,
  min: elapsed.min ?? '',
  max: elapsed.max ?? '',
});

function wholeYears(value: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const years = Number(trimmed);
  return years >= min && years <= max ? years : null;
}

// Drafts to rules ------------------------------------------------------------------------------

/** The product rule that says `relation` between this event (`x`) and another. */
function orderRule(body: Extract<EventRuleBody, { kind: 'order' }>, eventId: string): ProductRule {
  const me = eventId;
  const other = body.otherId;
  switch (body.relation) {
    case 'after':
      return { kind: 'after', x: me, y: other };
    case 'before':
      return { kind: 'before', x: me, y: other };
    case 'starts_before':
      return { kind: 'starts_before', x: me, y: other };
    case 'starts_after':
      return { kind: 'starts_before', x: other, y: me };
    case 'at_or_before':
      return {
        kind: 'at_or_before',
        x: { eventId: me, endpoint: body.mine },
        y: { eventId: other, endpoint: body.theirs },
      };
    case 'same_time':
      return { kind: 'same_time', x: me, y: other };
    case 'meets':
      return { kind: 'meets', x: me, y: other };
    case 'met_by':
      return { kind: 'meets', x: other, y: me };
    case 'inside':
      return { kind: 'contained_in', x: me, y: other };
    case 'contains':
      return { kind: 'contained_in', x: other, y: me };
    default:
      return assertNever(body.relation);
  }
}

function productRuleOf(body: EventRuleBody, ctx: EventRuleContext): ProductRule | string {
  switch (body.kind) {
    case 'date': {
      const date = dateRuleFields(body.date);
      if (!date.ok) {
        return date.message;
      }
      // A moment has one date; a lasting event has its own start and end.
      const x =
        ctx.kind === 'momentary'
          ? { eventId: ctx.eventId }
          : { eventId: ctx.eventId, endpoint: body.endpoint };
      return { kind: 'endpoint_date', x, date: date.fields };
    }
    case 'order':
      if (body.otherId === '') {
        return text.errors.chooseEvent;
      }
      return body.otherId === ctx.eventId ? text.errors.itself : orderRule(body, ctx.eventId);
    case 'gap': {
      if (body.otherId === '') {
        return text.errors.chooseEvent;
      }
      if (body.otherId === ctx.eventId) {
        return text.errors.itself;
      }
      const elapsed = elapsedOf(body.elapsed);
      if (!elapsed.ok) {
        return elapsed.message;
      }
      return body.direction === 'after'
        ? { kind: 'gap', x: body.otherId, y: ctx.eventId, elapsed: elapsed.elapsed }
        : { kind: 'gap', x: ctx.eventId, y: body.otherId, elapsed: elapsed.elapsed };
    }
    case 'duration': {
      const elapsed = elapsedOf(body.elapsed);
      return elapsed.ok
        ? { kind: 'duration', x: ctx.eventId, elapsed: elapsed.elapsed }
        : elapsed.message;
    }
    case 'age': {
      if (body.lifespanEventId === '') {
        return text.errors.choosePerson;
      }
      if (body.calendar === '') {
        return text.errors.chooseCalendar;
      }
      const max = getCalendar(body.calendar).maxElapsedYears;
      const years = wholeYears(body.years, 0, max);
      return years === null
        ? fillTemplate(text.errors.years, { min: 0, max })
        : {
            kind: 'age_at_event',
            lifespanEventId: body.lifespanEventId,
            eventId: ctx.eventId,
            years,
            calendar: body.calendar,
          };
    }
    case 'years': {
      if (body.otherId === '') {
        return text.errors.chooseEvent;
      }
      // Both are required, and neither has a default (plan 5.9).
      if (body.form === '') {
        return text.errors.chooseForm;
      }
      if (body.calendar === '') {
        return text.errors.chooseCalendar;
      }
      const min = body.form === 'era' ? 1 : 0;
      const max = getCalendar(body.calendar).maxElapsedYears;
      const years = wholeYears(body.years, min, max);
      return years === null
        ? fillTemplate(text.errors.years, { min, max })
        : {
            kind: 'calendar_years_after',
            from: { eventId: body.otherId, endpoint: body.theirs },
            to: { eventId: ctx.eventId, endpoint: body.mine },
            years,
            calendar: body.calendar,
            form: body.form,
          };
    }
    default:
      return assertNever(body);
  }
}

/** The rule a draft stands for, or what is wrong with it. */
export function ruleOfDraft(draft: EventRuleDraft, ctx: EventRuleContext): RuleResult {
  if (draft.kind === 'kept') {
    return { ok: true, rule: draft.rule };
  }
  const product = productRuleOf(draft, ctx);
  return typeof product === 'string'
    ? fail(product)
    : { ok: true, rule: normalizeProductRule(product) };
}

// Rules to drafts ------------------------------------------------------------------------------

type OrderBody = Extract<EventRuleBody, { kind: 'order' }>;

function order(
  relation: OrderRelation,
  otherId: string,
  patch: Partial<OrderBody> = {},
): EventRuleBody {
  return { kind: 'order', relation, otherId, mine: 'start', theirs: 'end', ...patch };
}

/** An order rule from the point of view of `eventId`, or `null` when it has no such reading. */
function orderBodyOf(rule: TimingRule, eventId: string): EventRuleBody | null {
  if (rule.kind === 'containment') {
    const { eventA: inner, eventB: outer } = rule;
    if (inner.eventId === outer.eventId) {
      return null;
    }
    if (inner.eventId === eventId) {
      return order('inside', outer.eventId);
    }
    return outer.eventId === eventId ? order('contains', inner.eventId) : null;
  }
  if (rule.kind !== 'endpoint_order' && rule.kind !== 'equality') {
    return null;
  }
  const { eventA: a, eventB: b } = rule;
  if (a.eventId === b.eventId || (a.eventId !== eventId && b.eventId !== eventId)) {
    return null;
  }
  const mineIsA = a.eventId === eventId;
  const other = mineIsA ? b.eventId : a.eventId;
  if (rule.kind === 'equality') {
    if (b.endpoint !== 'start') {
      return null;
    }
    if (a.endpoint === 'start') {
      return order('same_time', other);
    }
    return order(mineIsA ? 'meets' : 'met_by', other);
  }
  if (!rule.definition.strict) {
    // "At or before" compares the endpoints it names, from the first event's side only.
    return mineIsA ? order('at_or_before', other, { mine: a.endpoint, theirs: b.endpoint }) : null;
  }
  if (a.endpoint === 'end' && b.endpoint === 'start') {
    return order(mineIsA ? 'before' : 'after', other);
  }
  if (a.endpoint === 'start' && b.endpoint === 'start') {
    return order(mineIsA ? 'starts_before' : 'starts_after', other);
  }
  return null;
}

/** The rule as the editor shows it from `ctx.eventId`, or `null` for a rule it only keeps. */
export function bodyOfRule(rule: TimingRule, ctx: EventRuleContext): EventRuleBody | null {
  const { eventId } = ctx;
  switch (rule.kind) {
    case 'occurrence_window':
    case 'endpoint_window': {
      const { original, approximate, note } = rule.definition;
      if (rule.eventA.eventId !== eventId || original === null) {
        return null;
      }
      const date = dateFormOfOriginal(original, approximate, note);
      return date === null
        ? null
        : {
            kind: 'date',
            endpoint: rule.kind === 'endpoint_window' ? rule.eventA.endpoint : 'start',
            date,
          };
    }
    case 'endpoint_order':
    case 'equality':
    case 'containment':
      return orderBodyOf(rule, eventId);
    case 'elapsed_gap': {
      const { eventA: a, eventB: b } = rule;
      if (a.eventId === b.eventId || a.endpoint !== 'end' || b.endpoint !== 'start') {
        return null;
      }
      const elapsed = elapsedFormOf(rule.definition);
      if (a.eventId === eventId) {
        return { kind: 'gap', direction: 'before', otherId: b.eventId, elapsed };
      }
      return b.eventId === eventId
        ? { kind: 'gap', direction: 'after', otherId: a.eventId, elapsed }
        : null;
    }
    case 'duration':
      return rule.eventA.eventId === eventId
        ? { kind: 'duration', elapsed: elapsedFormOf(rule.definition) }
        : null;
    case 'age': {
      const { eventA: a, eventB: b } = rule;
      return b.eventId === eventId &&
        a.eventId !== eventId &&
        a.endpoint === 'start' &&
        b.endpoint === 'start'
        ? {
            kind: 'age',
            lifespanEventId: a.eventId,
            calendar: rule.sourceCalendar,
            years: String(rule.definition.years),
          }
        : null;
    }
    case 'elapsed_calendar_years': {
      const { eventA: a, eventB: b } = rule;
      return b.eventId === eventId && a.eventId !== eventId
        ? {
            kind: 'years',
            otherId: a.eventId,
            theirs: a.endpoint,
            mine: b.endpoint,
            form: rule.yearCountForm,
            calendar: rule.sourceCalendar,
            years: String(rule.definition.years),
          }
        : null;
    }
    default:
      return assertNever(rule);
  }
}

/** The draft that shows a stored rule: editable when this editor knows its shape. */
export function draftOfRule(stored: AuthoredRule, ctx: EventRuleContext): EventRuleDraft {
  const { ruleId: id, citations, rule } = stored;
  const body = bodyOfRule(rule, ctx);
  return body === null ? { kind: 'kept', id, citations, rule } : { ...body, id, citations };
}
