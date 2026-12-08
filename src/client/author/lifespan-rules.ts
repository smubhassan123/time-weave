import { emptyDateForm } from '@/shared/authoring';
import { getCalendar } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import { normalizeProductRule } from '@/shared/model';
import type { AuthoredRule, Citation, SourceCalendar } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  draftOfRule as eventDraftOfRule,
  newEventRuleDraft,
  ruleOfDraft as eventRuleOfDraft,
} from './event-rules';
import type { EventRuleContext, EventRuleDraft, RuleResult } from './event-rules';

const text = strings.author.entity.rules;

/**
 * The rules on an entity's lifespan event that the entity editor edits (plan 7.1), as the author
 * fills them in. A lifespan is an event, so every rule on it is an event rule (`event-rules.ts`,
 * seen from the lifespan event as a lasting event): its birth and death dates, and its order,
 * gaps, and years against other events. Only "died aged N" is its own draft, the age at the end
 * of the lifespan counted from its start. Each draft is turned into a stored rule by
 * `ruleOfDraft`, and a stored rule into a draft by `draftOfRule`; no rule is shown read-only.
 */
export interface LifespanAgeDraft {
  /** "Died aged N": N full years from the start of the lifespan to its end. */
  readonly kind: 'age';
  readonly id: string;
  readonly citations: readonly Citation[];
  readonly calendar: SourceCalendar;
  readonly years: string;
}

export type LifespanRuleDraft = EventRuleDraft | LifespanAgeDraft;

/** What "+ Add a rule" can add: a birth, a death, or "died aged N". */
export type NewRuleKind = 'start' | 'end' | 'age';

export function newRuleDraft(kind: NewRuleKind, id: string): LifespanRuleDraft {
  if (kind === 'age') {
    return { kind: 'age', id, citations: [], calendar: 'hijri', years: '' };
  }
  return { kind: 'date', id, citations: [], endpoint: kind, date: emptyDateForm() };
}

/** The rules a lifespan can have with another event; "age" is "aged N at that event". */
export const LINK_RULE_KINDS = ['order', 'gap', 'age', 'years'] as const;
export type LinkRuleKind = (typeof LINK_RULE_KINDS)[number];

/** A rule between the lifespan and another event. A person's age is counted from their birth. */
export function newLinkRuleDraft(kind: LinkRuleKind, id: string): EventRuleDraft {
  const draft = newEventRuleDraft(kind, id);
  return draft.kind === 'years' && draft.form === 'aged'
    ? { ...draft, direction: 'before' }
    : draft;
}

function wholeYears(value: string, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const years = Number(trimmed);
  return years <= max ? years : null;
}

const contextOf = (lifespanEventId: string): EventRuleContext => ({
  eventId: lifespanEventId,
  kind: 'duration',
});

/** The rule a draft stands for, or what is wrong with it. */
export function ruleOfDraft(draft: LifespanRuleDraft, lifespanEventId: string): RuleResult {
  switch (draft.kind) {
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
    case 'date':
    case 'order':
    case 'gap':
    case 'duration':
    case 'years':
      return eventRuleOfDraft(draft, contextOf(lifespanEventId));
    default:
      return assertNever(draft);
  }
}

/** The draft that shows a stored rule on the lifespan event. */
export function draftOfRule(stored: AuthoredRule, lifespanEventId: string): LifespanRuleDraft {
  const { ruleId: id, citations, rule } = stored;
  // "Died aged N" is the stored "N full years" from the start of the lifespan to its end.
  if (
    rule.kind === 'elapsed_calendar_years' &&
    rule.yearCountForm === 'age' &&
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
  return eventDraftOfRule(stored, contextOf(lifespanEventId));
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
      const result = ruleOfDraft(draft, lifespanEventId);
      if (!result.ok) {
        return false;
      }
      const { rule } = result;
      return (
        rule.eventA.eventId === lifespanEventId &&
        (!('eventB' in rule) || rule.eventB.eventId === lifespanEventId)
      );
    })
    .map((draft) => draft.id);
}
