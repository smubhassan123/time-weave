import { getCalendar } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import type { SourceCalendar, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { EventLabels } from './event-labels';
import { gapEndpointsOf, isDateRule, shapeBodyOf } from './event-rules';
import type { ElapsedForm, EventRuleContext, ShapeBody } from './event-rules';
import { dateRuleText, lifespanVerb } from './rule-text';
import type { RuleText } from './rule-text';

const text = strings.author.event.rules;

/** The event a rule is worded from: the words never depend on its kind. */
export type RuleSubject = Pick<EventRuleContext, 'eventId'>;

/** "between 14 and 30 days", "at least 14 days", or "at most 30 days". */
function spanWords({ unit, min, max }: ElapsedForm): string {
  const last = max === '' ? min : max;
  const word = text.units[unit][Number(last) === 1 ? 'one' : 'other'];
  const values = { min: Number(min), max: Number(max), unit: word };
  if (min !== '' && max !== '') {
    return fillTemplate(
      Number(min) === Number(max) ? text.span.exactly : text.span.between,
      values,
    );
  }
  return fillTemplate(min === '' ? text.span.atMost : text.span.atLeast, values);
}

const yearKind = (calendar: SourceCalendar | ''): string =>
  calendar !== '' && getCalendar(calendar).yearKind === 'lunar'
    ? strings.author.entity.rules.lunar
    : strings.author.entity.rules.solar;

const upperFirst = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

type Body<Kind extends ShapeBody['kind']> = Extract<ShapeBody, { kind: Kind }>;

function orderWords(body: Body<'order'>, ctx: RuleSubject, labels: EventLabels): RuleText {
  const relation = text.relations[body.relation];
  const values = {
    other: labels.title(body.otherId),
    mine: labels.endpointName(ctx.eventId, body.mine),
    point: labels.point(body.otherId, body.theirs),
  };
  return {
    sentence: fillTemplate(relation.sentence, values),
    means: fillTemplate(relation.means, values),
  };
}

function gapWords(body: Body<'gap'>, ctx: RuleSubject, labels: EventLabels): RuleText {
  const usual = gapEndpointsOf(body.direction);
  const values = {
    span: spanWords(body.elapsed),
    other: labels.title(body.otherId),
    mine: labels.endpointName(ctx.eventId, body.mine),
    point: labels.point(body.otherId, body.theirs),
  };
  // The end of one event to the start of the next is said as "began … after … ended".
  const gap =
    body.mine === usual.mine && body.theirs === usual.theirs
      ? text.gap[body.direction]
      : text.gap[body.direction === 'after' ? 'afterPoint' : 'beforePoint'];
  return {
    sentence: fillTemplate(gap.sentence, values),
    means: fillTemplate(gap.means, values),
  };
}

function yearsWords(body: Body<'years'>, ctx: RuleSubject, labels: EventLabels): RuleText {
  const me = body.direction === 'after' ? 'second' : 'first';
  const years = Number(body.years);
  const mine = labels.point(ctx.eventId, body.mine);
  const theirs = labels.point(body.otherId, body.theirs);
  const lifespan = labels.lifespanOf(me === 'first' ? ctx.eventId : body.otherId);
  const birth = me === 'first' ? body.mine : body.theirs;
  const kind = yearKind(body.calendar);
  if (body.form === 'aged' && lifespan !== null && birth === 'start') {
    const values = {
      person: lifespan.name,
      years: body.years,
      kind,
      birth: me === 'first' ? mine : theirs,
      point: me === 'first' ? theirs : mine,
    };
    return {
      sentence: fillTemplate(text.years.aged.sentence, values),
      means: fillTemplate(text.years.aged.means, values),
    };
  }
  const values = {
    verb: text.years.verbs[body.mine],
    years: body.years,
    previous: years - 1,
    next: years + 1,
    kind,
    mine: labels.endpointName(ctx.eventId, body.mine),
    point: theirs,
    Point: upperFirst(theirs),
  };
  const form = text.years[body.direction][body.form === 'era' ? 'era' : 'age'];
  return {
    sentence: fillTemplate(form.sentence, values),
    means: fillTemplate(form.means, values),
  };
}

function words(body: ShapeBody, ctx: RuleSubject, labels: EventLabels): RuleText {
  switch (body.kind) {
    case 'order':
      return orderWords(body, ctx, labels);
    case 'gap':
      return gapWords(body, ctx, labels);
    case 'duration': {
      const values = { span: spanWords(body.elapsed) };
      return {
        sentence: fillTemplate(text.duration.sentence, values),
        means: fillTemplate(text.duration.means, values),
      };
    }
    case 'years':
      return yearsWords(body, ctx, labels);
    default:
      return assertNever(body);
  }
}

/**
 * A rule of an event in plain words, from the point of view of the event being edited (plan 7.1):
 * what it says, and what it means for the possible dates. The calendar module words every date,
 * so nothing here invents a bound or reads a window as one day (plan 1.5). A gap or a duration
 * is worded relative to the events it connects, never as a computed date.
 */
export function eventRuleText(rule: TimingRule, ctx: RuleSubject, labels: EventLabels): RuleText {
  if (isDateRule(rule)) {
    const endpoint = rule.kind === 'occurrence_window' ? 'start' : rule.eventA.endpoint;
    const lifespan = labels.lifespanOf(ctx.eventId);
    // A lifespan was born and died; any other event began and ended.
    const verb =
      lifespan !== null
        ? lifespanVerb(lifespan.entityType, endpoint)
        : text.date.verbs[rule.kind === 'occurrence_window' ? 'occurrence' : endpoint];
    return dateRuleText(rule, verb);
  }
  return words(shapeBodyOf(rule, ctx.eventId), ctx, labels);
}
