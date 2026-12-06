import { dateFormOfOriginal, dateRuleFields, emptyDateForm } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { getCalendar } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import { normalizeProductRule } from '@/shared/model';
import type { AuthoredRule, Citation, Endpoint, SourceCalendar, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.rules;

/**
 * The rules on an entity's lifespan event that the entity editor edits (plan 7.1), as the
 * author fills them in. Each draft is turned into a stored rule by `ruleOfDraft`, and a stored
 * rule into a draft by `draftOfRule`. Every other rule on the lifespan is a `kept` draft: it is
 * shown, and it can be removed, but never rewritten here.
 */
export type LifespanRuleDraft =
  | {
      readonly kind: 'date';
      readonly id: string;
      readonly citations: readonly Citation[];
      /** `start` is the birth or founding, `end` the death or end. */
      readonly endpoint: Endpoint;
      readonly date: DateForm;
    }
  | {
      /** "Died aged N": N full years from the start of the lifespan to its end. */
      readonly kind: 'age';
      readonly id: string;
      readonly citations: readonly Citation[];
      readonly calendar: SourceCalendar;
      readonly years: string;
    }
  | {
      readonly kind: 'kept';
      readonly id: string;
      readonly citations: readonly Citation[];
      readonly rule: TimingRule;
    };

/** What "+ Add a rule" can add. */
export type NewRuleKind = 'start' | 'end' | 'age';

export function newRuleDraft(kind: NewRuleKind, id: string): LifespanRuleDraft {
  if (kind === 'age') {
    return { kind: 'age', id, citations: [], calendar: 'hijri', years: '' };
  }
  return { kind: 'date', id, citations: [], endpoint: kind, date: emptyDateForm() };
}

export type RuleResult =
  | { readonly ok: true; readonly rule: TimingRule }
  | { readonly ok: false; readonly message: string };

function wholeYears(value: string, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const years = Number(trimmed);
  return years <= max ? years : null;
}

/** The rule a draft stands for, or what is wrong with it. */
export function ruleOfDraft(draft: LifespanRuleDraft, lifespanEventId: string): RuleResult {
  switch (draft.kind) {
    case 'kept':
      return { ok: true, rule: draft.rule };
    case 'date': {
      const date = dateRuleFields(draft.date);
      if (!date.ok) {
        return date;
      }
      return {
        ok: true,
        rule: normalizeProductRule({
          kind: 'endpoint_date',
          x: { eventId: lifespanEventId, endpoint: draft.endpoint },
          date: date.fields,
        }),
      };
    }
    case 'age': {
      const max = getCalendar(draft.calendar).maxElapsedYears;
      const years = wholeYears(draft.years, max);
      if (years === null) {
        return { ok: false, message: fillTemplate(text.errors.years, { max }) };
      }
      return {
        ok: true,
        rule: normalizeProductRule({
          kind: 'calendar_years_after',
          from: { eventId: lifespanEventId, endpoint: 'start' },
          to: { eventId: lifespanEventId, endpoint: 'end' },
          years,
          calendar: draft.calendar,
          form: 'age',
        }),
      };
    }
    default:
      return assertNever(draft);
  }
}

/** The draft that shows a stored rule: editable when this editor knows its shape. */
export function draftOfRule(stored: AuthoredRule, lifespanEventId: string): LifespanRuleDraft {
  const { ruleId: id, citations, rule } = stored;
  if (
    rule.kind === 'endpoint_window' &&
    rule.eventA.eventId === lifespanEventId &&
    rule.definition.original !== null
  ) {
    const { original, approximate, note } = rule.definition;
    const date = dateFormOfOriginal(original, approximate, note);
    if (date !== null) {
      return { kind: 'date', id, citations, endpoint: rule.eventA.endpoint, date };
    }
  }
  // "Died aged N" is stored as an age rule, or as the same count in its "N full years" form.
  if (
    (rule.kind === 'age' ||
      (rule.kind === 'elapsed_calendar_years' && rule.yearCountForm === 'age')) &&
    rule.eventA.eventId === lifespanEventId &&
    rule.eventA.endpoint === 'start' &&
    rule.eventB.eventId === lifespanEventId &&
    rule.eventB.endpoint === 'end'
  ) {
    return {
      kind: 'age',
      id,
      citations,
      calendar: rule.sourceCalendar,
      years: String(rule.definition.years),
    };
  }
  return { kind: 'kept', id, citations, rule };
}

/**
 * The rules that belong to the entity alone: those that name only its lifespan event (its birth,
 * death, or age). Archiving the entity removes them with it; a rule that also names another
 * event is a constraint on that event too, so it is left for the author to remove.
 */
export function ownRuleIds(
  drafts: readonly LifespanRuleDraft[],
  lifespanEventId: string,
): readonly string[] {
  return drafts
    .filter((draft) => {
      if (draft.kind !== 'kept') {
        return true;
      }
      const { rule } = draft;
      return (
        rule.eventA.eventId === lifespanEventId &&
        (!('eventB' in rule) || rule.eventB.eventId === lifespanEventId)
      );
    })
    .map((draft) => draft.id);
}
