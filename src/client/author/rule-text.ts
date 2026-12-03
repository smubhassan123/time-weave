import { HIJRI_DAY_TOLERANCE, getCalendar, labelWindow } from '@/shared/calendar';
import type { Bucket, Precision } from '@/shared/calendar';
import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate, plural } from '@/shared/helpers';
import type { DateOriginal, EntityType, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.rules;

/**
 * A rule in plain words (plan 7.1): what it says, and what it means for the possible dates. The
 * calendar module words every date, so a window never reads as one day or as a probability
 * (plan 1.5). This covers the rules on a lifespan; `event-rule-text.ts` words an event's rules.
 */
export interface RuleText {
  /** "Born in 573 CE" */
  readonly sentence: string;
  /** "Means: In 573 CE." */
  readonly means: string;
}

interface Parts {
  readonly year: number;
  readonly month?: number | undefined;
  readonly day?: number | undefined;
}

function bucketOf({ year, month, day }: Parts): Bucket {
  if (month === undefined) {
    return { precision: 'year', year };
  }
  return day === undefined
    ? { precision: 'month', year, month }
    : { precision: 'day', year, month, day };
}

const FINENESS: Readonly<Record<Precision, number>> = { year: 0, month: 1, day: 2 };

function finer(a: Precision, b: Precision): Precision {
  return FINENESS[a] >= FINENESS[b] ? a : b;
}

/** The words of an original date, in its own calendar, and the precision to word its window at. */
function describeOriginal(original: DateOriginal): { wording: string; precision: Precision } {
  const calendar = getCalendar(original.calendar);
  if (original.form === 'window') {
    const from = bucketOf(original.from);
    const to = bucketOf(original.to);
    return {
      wording: fillTemplate(text.between, {
        from: calendar.label(from),
        to: calendar.label(to),
      }),
      precision: finer(from.precision, to.precision),
    };
  }
  const bucket = bucketOf(original);
  const preposition = bucket.precision === 'day' ? text.onDay : text.inPeriod;
  return {
    wording: `${preposition} ${calendar.label(bucket)}`,
    precision: bucket.precision,
  };
}

function lifespanNames(entityType: EntityType) {
  const { lifespan } = entityTypeConventions[entityType];
  return {
    start: {
      name: lifespan.start.label.toLowerCase(),
      verb: strings.lifespanVerbs[lifespan.start.key],
    },
    end: { name: lifespan.end.label.toLowerCase(), verb: strings.lifespanVerbs[lifespan.end.key] },
  };
}

type DateRule = Extract<TimingRule, { kind: 'occurrence_window' | 'endpoint_window' }>;

const lowerFirst = (words: string): string => words.charAt(0).toLowerCase() + words.slice(1);

/**
 * A date rule in words: `verb` starts the sentence ("Born", "It began"). A window is worded at
 * the precision the author gave; an approximate date with no tolerance and a date waiting for
 * interpretation say so, and neither claims a bound (plan 5.6, 5.12).
 */
export function dateRuleText(rule: DateRule, verb: string): RuleText {
  const { original, bound } = rule.definition;
  if (original === null || rule.normalizationState === 'pending') {
    const intercalation = original?.form === 'date' && original.intercalationUncertain === true;
    return {
      sentence: `${verb}: ${rule.originalText ?? ''}`.trim(),
      means: intercalation ? text.intercalationPendingMeans : text.pendingMeans,
    };
  }
  if (bound === null) {
    return {
      sentence: `${verb} ${lowerFirst(rule.originalText ?? '')}`.trim(),
      means: text.approximateMeans,
    };
  }
  const { wording, precision } = describeOriginal(original);
  const toleranceYears = original.form === 'date' ? original.toleranceYears : undefined;
  const intercalationDays =
    original.form === 'date' && original.intercalationUncertain === true
      ? original.intercalationToleranceDays
      : undefined;
  const qualifiers = [
    toleranceYears === undefined ? null : plural(toleranceYears, text.toleranceSentence),
    intercalationDays === undefined ? null : text.intercalationSentence,
  ].filter((part) => part !== null);
  const widening =
    intercalationDays !== undefined
      ? fillTemplate(text.intercalationMeans, { days: intercalationDays })
      : original.calendar === 'hijri'
        ? fillTemplate(text.hijriTolerance, { days: HIJRI_DAY_TOLERANCE })
        : '';
  return {
    sentence: [`${verb} ${wording}`, ...qualifiers].join(', '),
    means:
      `${fillTemplate(text.means, { window: labelWindow(bound, precision) })} ${widening}`.trim(),
  };
}

/** The sentence and meaning of a rule on the lifespan event of an entity of this type. */
export function ruleText(
  rule: TimingRule,
  entityType: EntityType,
  lifespanEventId: string,
): RuleText {
  const names = lifespanNames(entityType);
  if (rule.kind === 'endpoint_window' && rule.eventA.eventId === lifespanEventId) {
    return dateRuleText(rule, names[rule.eventA.endpoint].verb);
  }
  if (
    (rule.kind === 'age' || rule.kind === 'elapsed_calendar_years') &&
    rule.yearCountForm === 'age' &&
    rule.eventA.eventId === lifespanEventId &&
    rule.eventB.eventId === lifespanEventId
  ) {
    const kind = getCalendar(rule.sourceCalendar).yearKind === 'lunar' ? text.lunar : text.solar;
    const values = {
      verb: names.end.verb,
      years: rule.definition.years,
      kind,
      start: names.start.name,
      end: names.end.name,
    };
    return {
      sentence: fillTemplate(text.age, values),
      means: fillTemplate(text.ageMeans, values),
    };
  }
  return { sentence: text.kept, means: text.keptMeans };
}
