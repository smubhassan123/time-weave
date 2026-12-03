import { getCalendar } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import type { SourceCalendar, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { EventLabels } from './event-labels';
import { bodyOfRule } from './event-rules';
import type { ElapsedForm, EventRuleBody, EventRuleContext } from './event-rules';
import { dateRuleText } from './rule-text';
import type { RuleText } from './rule-text';

const text = strings.author.event.rules;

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

function words(body: EventRuleBody, rule: TimingRule, labels: EventLabels): RuleText {
  switch (body.kind) {
    case 'date': {
      if (rule.kind !== 'occurrence_window' && rule.kind !== 'endpoint_window') {
        return { sentence: text.kept, means: text.keptMeans };
      }
      const verb = rule.kind === 'occurrence_window' ? 'occurrence' : body.endpoint;
      return dateRuleText(rule, text.date.verbs[verb]);
    }
    case 'order': {
      const other = labels.title(body.otherId);
      if (body.relation === 'at_or_before') {
        const values = {
          mine: text.endpoints[body.mine],
          point: labels.point(body.otherId, body.theirs),
        };
        return {
          sentence: fillTemplate(text.atOrBefore.sentence, values),
          means: fillTemplate(text.atOrBefore.means, values),
        };
      }
      const relation = text.relations[body.relation];
      return {
        sentence: fillTemplate(relation.sentence, { other }),
        means: fillTemplate(relation.means, { other }),
      };
    }
    case 'gap': {
      const values = { span: spanWords(body.elapsed), other: labels.title(body.otherId) };
      const gap = text.gap[body.direction];
      return {
        sentence: fillTemplate(gap.sentence, values),
        means: fillTemplate(gap.means, values),
      };
    }
    case 'duration': {
      const values = { span: spanWords(body.elapsed) };
      return {
        sentence: fillTemplate(text.duration.sentence, values),
        means: fillTemplate(text.duration.means, values),
      };
    }
    case 'age': {
      if (rule.kind !== 'age') {
        return { sentence: text.kept, means: text.keptMeans };
      }
      const lifespan = labels.lifespanOf(body.lifespanEventId);
      const values = {
        person: lifespan?.name ?? labels.title(body.lifespanEventId),
        years: body.years,
        kind: yearKind(rule.sourceCalendar),
        point: labels.point(body.lifespanEventId, 'start'),
      };
      return {
        sentence: fillTemplate(text.age.sentence, values),
        means: fillTemplate(text.age.means, values),
      };
    }
    case 'years': {
      if (rule.kind !== 'elapsed_calendar_years') {
        return { sentence: text.kept, means: text.keptMeans };
      }
      const years = Number(body.years);
      const values = {
        verb: text.years.verbs[body.mine],
        years: body.years,
        previous: years - 1,
        next: years + 1,
        kind: yearKind(rule.sourceCalendar),
        point: labels.point(body.otherId, body.theirs),
      };
      const form = body.form === 'era' ? text.years.era : text.years.age;
      return {
        sentence: fillTemplate(form.sentence, values),
        means: fillTemplate(form.means, values),
      };
    }
    default:
      return assertNever(body);
  }
}

const yearKind = (calendar: SourceCalendar): string =>
  getCalendar(calendar).yearKind === 'lunar'
    ? strings.author.entity.rules.lunar
    : strings.author.entity.rules.solar;

/**
 * A rule of an event in plain words, from the point of view of the event being edited (plan 7.1):
 * what it says, and what it means for the possible dates. The calendar module words every date,
 * so nothing here invents a bound or reads a window as one day (plan 1.5). A gap or a duration
 * is worded relative to the events it connects, never as a computed date.
 */
export function eventRuleText(
  rule: TimingRule,
  ctx: EventRuleContext,
  labels: EventLabels,
): RuleText {
  const body = bodyOfRule(rule, ctx);
  return body === null ? { sentence: text.kept, means: text.keptMeans } : words(body, rule, labels);
}
