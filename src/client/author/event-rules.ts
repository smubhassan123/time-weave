import { dateFormOfRule, dateRuleFields, emptyDateForm } from '@/shared/authoring';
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
  EventListItem,
  ProductRule,
  SourceCalendar,
  TimingRule,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { inTimelineOrder } from './path-timing';
import type { TimingOfEvents } from './path-timing';

const text = strings.author.event.rules;

/**
 * The timing rules of an event that the event editor edits (plan 7.1), as the author fills them
 * in, seen from the event being edited. Each draft is turned into a stored rule by `ruleOfDraft`
 * and a stored rule into a draft by `draftOfRule`; the two are inverse for every rule that names
 * the event, so no rule is shown read-only: every stored shape has a draft, from either of its
 * events (and from both, when a rule names one event twice).
 *
 * The product rules of plan 5.8 each have a draft, and so does every shape the model stores:
 * order and same-time between the named endpoints, the friendly relations among them (before,
 * after, starts before, meets, inside) with their endpoints fixed; a gap between any two
 * endpoints; N years or an age between any two endpoints; the event's own dates and duration.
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
  'same_time',
  'meets',
  'met_by',
  'inside',
  'contains',
  'strictly_before',
  'strictly_after',
  'at_or_before',
  'at_or_after',
  'same_instant',
] as const;
export type OrderRelation = (typeof ORDER_RELATIONS)[number];

/** The relations that compare the two endpoints the author chooses, not fixed ones. */
const ENDPOINT_RELATIONS: readonly OrderRelation[] = [
  'strictly_before',
  'strictly_after',
  'at_or_before',
  'at_or_after',
  'same_instant',
];
export const comparesEndpoints = (relation: OrderRelation): boolean =>
  ENDPOINT_RELATIONS.includes(relation);

export const ELAPSED_UNITS = ['seconds', 'minutes', 'hours', 'days'] as const;
export type ElapsedUnit = (typeof ELAPSED_UNITS)[number];

/** A gap or duration as typed: an amount at least, an amount at most, or both. */
export interface ElapsedForm {
  readonly unit: ElapsedUnit;
  readonly min: string;
  readonly max: string;
}

export const emptyElapsed = (): ElapsedForm => ({ unit: 'days', min: '', max: '' });

/** `after`: the other event's point comes first, and this event's after it. `before`: the reverse. */
export const DIRECTIONS = ['after', 'before'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** How the years count: the two forms the sources use, or "aged N" from a lifespan (plan 5.9). */
export const YEAR_FORMS = ['age', 'era', 'aged'] as const;
export type YearForm = (typeof YEAR_FORMS)[number];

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
      /** Any event, this one too (its own start against its own end). */
      readonly otherId: string;
      /** The endpoints the endpoint relations compare: this event's, and the other event's. */
      readonly mine: Endpoint;
      readonly theirs: Endpoint;
      /**
       * Same time reads the same from either event. This remembers which one the stored rule
       * names first, so a rule is saved as it was found.
       */
      readonly reversed: boolean;
    }
  | {
      /** The time between a point of one event and a point of the other. */
      readonly kind: 'gap';
      readonly direction: Direction;
      readonly otherId: string;
      /** The endpoints the gap runs between: this event's, and the other event's. */
      readonly mine: Endpoint;
      readonly theirs: Endpoint;
      readonly elapsed: ElapsedForm;
    }
  | { readonly kind: 'duration'; readonly elapsed: ElapsedForm }
  | {
      /** N years, or an age, from a point of one event to a point of the other. */
      readonly kind: 'years';
      readonly direction: Direction;
      readonly otherId: string;
      readonly mine: Endpoint;
      readonly theirs: Endpoint;
      /** Empty until the author chooses: a missing form is an error, never a default. */
      readonly form: YearForm | '';
      /** Empty until the author chooses: a missing calendar is an error, never a default. */
      readonly calendar: SourceCalendar | '';
      readonly years: string;
    };

interface Identity {
  readonly id: string;
  readonly citations: readonly Citation[];
}

export type EventRuleDraft = EventRuleBody & Identity;

/** What "+ Add a timing rule" can add. "Age" is "N years" in the form that counts from a lifespan. */
export const NEW_RULE_KINDS = ['date', 'order', 'gap', 'duration', 'age', 'years'] as const;
export type NewEventRuleKind = (typeof NEW_RULE_KINDS)[number];

/** The endpoints of a gap that read most naturally: the end of the first event to the start of the next. */
export const gapEndpointsOf = (direction: Direction): { mine: Endpoint; theirs: Endpoint } =>
  direction === 'after' ? { mine: 'start', theirs: 'end' } : { mine: 'end', theirs: 'start' };

function newBody(kind: NewEventRuleKind): EventRuleBody {
  switch (kind) {
    case 'date':
      return { kind, endpoint: 'start', date: emptyDateForm() };
    case 'order':
      return {
        kind,
        relation: 'after',
        otherId: '',
        mine: 'start',
        theirs: 'end',
        reversed: false,
      };
    case 'gap':
      return {
        kind,
        direction: 'after',
        otherId: '',
        ...gapEndpointsOf('after'),
        elapsed: emptyElapsed(),
      };
    case 'duration':
      return { kind, elapsed: emptyElapsed() };
    case 'age':
      return {
        kind: 'years',
        direction: 'after',
        otherId: '',
        mine: 'start',
        theirs: 'start',
        form: 'aged',
        calendar: '',
        years: '',
      };
    case 'years':
      return {
        kind,
        direction: 'after',
        otherId: '',
        mine: 'start',
        theirs: 'start',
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

/** "Inside a period": this event happened inside `otherId` (a phase, a period). */
export function insideRuleDraft(id: string, otherId: string): EventRuleDraft {
  return { ...order('inside', otherId), id, citations: [] };
}

/**
 * The periods and phases "Inside a period" offers for this event: not the event itself and not one
 * it is inside already. Periods come first, then phases, each group in time order (by the earliest
 * the rules let it begin). One with no earliest start follows the dated ones, in the order it came,
 * never in a guessed place.
 */
export function insidePeriodChoices(
  events: readonly EventListItem[],
  eventId: string,
  rules: readonly EventRuleDraft[],
  timing: TimingOfEvents,
): EventListItem[] {
  const insideIds = new Set(
    rules.flatMap((rule) =>
      rule.kind === 'order' && rule.relation === 'inside' ? [rule.otherId] : [],
    ),
  );
  const open = events.filter((event) => event.id !== eventId && !insideIds.has(event.id));
  return (['period', 'phase'] as const).flatMap((displayClass) => {
    const group = open.filter((event) => event.displayClass === displayClass);
    const byId = new Map(group.map((event) => [event.id, event]));
    const dated = inTimelineOrder(
      group
        .filter((event) => (timing.get(event.id)?.start.lower ?? null) !== null)
        .map((e) => e.id),
      timing,
    );
    const datedIds = new Set(dated);
    return [
      ...dated.flatMap((id) => byId.get(id) ?? []),
      ...group.filter((event) => !datedIds.has(event.id)),
    ];
  });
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

interface Point {
  readonly eventId: string;
  readonly endpoint: Endpoint;
}

/**
 * The two points of a rule between this event and another, in the order the rule names them:
 * this event's point first when `meFirst`.
 */
function pointsOf(
  meFirst: boolean,
  ctx: EventRuleContext,
  body: { readonly otherId: string; readonly mine: Endpoint; readonly theirs: Endpoint },
): { readonly first: Point; readonly second: Point } {
  const mine = { eventId: ctx.eventId, endpoint: body.mine };
  const theirs = { eventId: body.otherId, endpoint: body.theirs };
  return meFirst ? { first: mine, second: theirs } : { first: theirs, second: mine };
}

/** The product rule that says `relation` between this event (`x`) and another. */
function orderRule(body: Extract<EventRuleBody, { kind: 'order' }>, ctx: EventRuleContext) {
  const me = ctx.eventId;
  const other = body.otherId;
  const mineFirst = pointsOf(true, ctx, body);
  const theirsFirst = pointsOf(false, ctx, body);
  switch (body.relation) {
    case 'after':
      return { kind: 'after', x: me, y: other } as const;
    case 'before':
      return { kind: 'before', x: me, y: other } as const;
    case 'starts_before':
      return { kind: 'starts_before', x: me, y: other } as const;
    case 'starts_after':
      return { kind: 'starts_before', x: other, y: me } as const;
    case 'same_time':
      return body.reversed
        ? ({ kind: 'same_time', x: other, y: me } as const)
        : ({ kind: 'same_time', x: me, y: other } as const);
    case 'meets':
      return { kind: 'meets', x: me, y: other } as const;
    case 'met_by':
      return { kind: 'meets', x: other, y: me } as const;
    case 'inside':
      return { kind: 'contained_in', x: me, y: other } as const;
    case 'contains':
      return { kind: 'contained_in', x: other, y: me } as const;
    case 'strictly_before':
      return { kind: 'strictly_before', x: mineFirst.first, y: mineFirst.second } as const;
    case 'strictly_after':
      return { kind: 'strictly_before', x: theirsFirst.first, y: theirsFirst.second } as const;
    case 'at_or_before':
      return { kind: 'at_or_before', x: mineFirst.first, y: mineFirst.second } as const;
    case 'at_or_after':
      return { kind: 'at_or_before', x: theirsFirst.first, y: theirsFirst.second } as const;
    case 'same_instant': {
      const { first, second } = body.reversed ? theirsFirst : mineFirst;
      return { kind: 'same_instant', x: first, y: second } as const;
    }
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
      return body.otherId === '' ? text.errors.chooseEvent : orderRule(body, ctx);
    case 'gap': {
      if (body.otherId === '') {
        return text.errors.chooseEvent;
      }
      const elapsed = elapsedOf(body.elapsed);
      if (!elapsed.ok) {
        return elapsed.message;
      }
      const { first, second } = pointsOf(body.direction === 'before', ctx, body);
      return {
        kind: 'gap',
        x: first.eventId,
        xEndpoint: first.endpoint,
        y: second.eventId,
        yEndpoint: second.endpoint,
        elapsed: elapsed.elapsed,
      };
    }
    case 'duration': {
      const elapsed = elapsedOf(body.elapsed);
      return elapsed.ok
        ? { kind: 'duration', x: ctx.eventId, elapsed: elapsed.elapsed }
        : elapsed.message;
    }
    case 'years': {
      if (body.otherId === '') {
        return body.form === 'aged' ? text.errors.choosePerson : text.errors.chooseEvent;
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
      if (years === null) {
        return fillTemplate(text.errors.years, { min, max });
      }
      const { first, second } = pointsOf(body.direction === 'before', ctx, body);
      return body.form === 'aged'
        ? {
            kind: 'age_at_event',
            lifespanEventId: first.eventId,
            lifespanEndpoint: first.endpoint,
            eventId: second.eventId,
            eventEndpoint: second.endpoint,
            years,
            calendar: body.calendar,
          }
        : {
            kind: 'calendar_years_after',
            from: first,
            to: second,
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
): OrderBody {
  return {
    kind: 'order',
    relation,
    otherId,
    mine: 'start',
    theirs: 'end',
    reversed: false,
    ...patch,
  };
}

/**
 * Where this event stands in a rule that names two points: whether it is the first, which of its
 * points and which of the other event's, and the other event. A rule that names this event twice
 * is read with this event first.
 */
function sidesOf(a: Point, b: Point, eventId: string) {
  if (a.eventId === eventId) {
    return { meFirst: true, mine: a.endpoint, theirs: b.endpoint, otherId: b.eventId };
  }
  return b.eventId === eventId
    ? { meFirst: false, mine: b.endpoint, theirs: a.endpoint, otherId: a.eventId }
    : null;
}

type Sides = NonNullable<ReturnType<typeof sidesOf>>;

/** An order or same-time rule: the friendly relation when its endpoints are the ones it fixes. */
function orderBodyOf(
  rule: Extract<TimingRule, { kind: 'endpoint_order' | 'equality' }>,
  sides: Sides,
): OrderBody {
  const { meFirst, mine, theirs, otherId } = sides;
  const endpoints = { mine, theirs };
  const bothStart = mine === 'start' && theirs === 'start';
  if (rule.kind === 'equality') {
    const reversed = !meFirst;
    if (bothStart) {
      return order('same_time', otherId, { reversed });
    }
    if (meFirst ? mine === 'end' && theirs === 'start' : mine === 'start' && theirs === 'end') {
      return order(meFirst ? 'meets' : 'met_by', otherId);
    }
    return order('same_instant', otherId, { ...endpoints, reversed });
  }
  if (!rule.definition.strict) {
    return order(meFirst ? 'at_or_before' : 'at_or_after', otherId, endpoints);
  }
  if (bothStart) {
    return order(meFirst ? 'starts_before' : 'starts_after', otherId);
  }
  // "Before" and "after" both compare the end of the earlier event with the start of the later.
  if (meFirst ? mine === 'end' && theirs === 'start' : mine === 'start' && theirs === 'end') {
    return order(meFirst ? 'before' : 'after', otherId);
  }
  return order(meFirst ? 'strictly_before' : 'strictly_after', otherId, endpoints);
}

function notThisEvent(rule: TimingRule, eventId: string): never {
  throw new Error(`The ${rule.kind} rule does not name event ${eventId}`);
}

type DateRule = Extract<TimingRule, { kind: 'occurrence_window' | 'endpoint_window' }>;
type ShapeRule = Exclude<TimingRule, DateRule>;
export type ShapeBody = Exclude<EventRuleBody, { kind: 'date' }>;

export const isDateRule = (rule: TimingRule): rule is DateRule =>
  rule.kind === 'occurrence_window' || rule.kind === 'endpoint_window';

/** Every rule that is not a date, as the editor shows it from the event `eventId`, which it names. */
export function shapeBodyOf(rule: ShapeRule, eventId: string): ShapeBody {
  switch (rule.kind) {
    case 'duration':
      return rule.eventA.eventId === eventId
        ? { kind: 'duration', elapsed: elapsedFormOf(rule.definition) }
        : notThisEvent(rule, eventId);
    case 'containment': {
      const { eventA: inner, eventB: outer } = rule;
      if (inner.eventId === eventId) {
        return order('inside', outer.eventId);
      }
      return outer.eventId === eventId
        ? order('contains', inner.eventId)
        : notThisEvent(rule, eventId);
    }
    case 'endpoint_order':
    case 'equality': {
      const sides = sidesOf(rule.eventA, rule.eventB, eventId);
      return sides === null ? notThisEvent(rule, eventId) : orderBodyOf(rule, sides);
    }
    case 'elapsed_gap': {
      const sides = sidesOf(rule.eventA, rule.eventB, eventId);
      return sides === null
        ? notThisEvent(rule, eventId)
        : {
            kind: 'gap',
            direction: sides.meFirst ? 'before' : 'after',
            otherId: sides.otherId,
            mine: sides.mine,
            theirs: sides.theirs,
            elapsed: elapsedFormOf(rule.definition),
          };
    }
    case 'age':
    case 'elapsed_calendar_years': {
      const sides = sidesOf(rule.eventA, rule.eventB, eventId);
      return sides === null
        ? notThisEvent(rule, eventId)
        : {
            kind: 'years',
            direction: sides.meFirst ? 'before' : 'after',
            otherId: sides.otherId,
            mine: sides.mine,
            theirs: sides.theirs,
            form: rule.kind === 'age' ? 'aged' : rule.yearCountForm,
            calendar: rule.sourceCalendar,
            years: String(rule.definition.years),
          };
    }
    default:
      return assertNever(rule);
  }
}

/** The rule as the editor shows it from `ctx.eventId`, which the rule must name. */
export function bodyOfRule(rule: TimingRule, ctx: EventRuleContext): EventRuleBody {
  if (!isDateRule(rule)) {
    return shapeBodyOf(rule, ctx.eventId);
  }
  return rule.eventA.eventId === ctx.eventId
    ? {
        kind: 'date',
        endpoint: rule.kind === 'endpoint_window' ? rule.eventA.endpoint : 'start',
        date: dateFormOfRule(rule),
      }
    : notThisEvent(rule, ctx.eventId);
}

/** The draft that shows a stored rule. The rule must name `ctx.eventId`. */
export function draftOfRule(stored: AuthoredRule, ctx: EventRuleContext): EventRuleDraft {
  return { ...bodyOfRule(stored.rule, ctx), id: stored.ruleId, citations: stored.citations };
}
