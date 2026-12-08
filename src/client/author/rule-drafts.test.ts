import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { timingRuleSchema } from '@/shared/model';
import type { TimingRule } from '@/shared/model';

import { draftOfRule as eventDraftOfRule, ruleOfDraft as eventRuleOfDraft } from './event-rules';
import type { EventRuleContext } from './event-rules';
import {
  draftOfRule as lifespanDraftOfRule,
  ruleOfDraft as lifespanRuleOfDraft,
} from './lifespan-rules';
import { EVENT_ID, EVENT_RULE_ID } from './testing/events';
import { dateRules, relationRules } from './testing/rule-arbitraries';

/**
 * Every rule the model can store that names the event is a rule the editors can edit: its draft
 * is never read-only, and saving the draft writes the rule that was found (plan 7.1).
 */

const lasting: EventRuleContext = { eventId: EVENT_ID, kind: 'duration' };
const moment: EventRuleContext = { eventId: EVENT_ID, kind: 'momentary' };

const stored = (rule: TimingRule) => ({ ruleId: EVENT_RULE_ID, rule, citations: [] });

describe('the arbitrary rules', () => {
  it('are rules the model stores', () => {
    fc.assert(
      fc.property(fc.oneof(relationRules, dateRules(false), dateRules(true)), (rule) => {
        expect(timingRuleSchema.safeParse(rule).success).toBe(true);
      }),
    );
  });
});

describe('the arbitrary rules cover', () => {
  const sample = fc.sample(relationRules, { numRuns: 1000, seed: 1 });

  it('every kind of rule between events, and each place this event can have in it', () => {
    expect(new Set(sample.map((rule) => rule.kind))).toEqual(
      new Set([
        'endpoint_order',
        'equality',
        'containment',
        'elapsed_gap',
        'duration',
        'age',
        'elapsed_calendar_years',
      ]),
    );
    const places = new Set(
      sample.flatMap((rule) =>
        'eventB' in rule
          ? [
              `${rule.eventA.eventId === EVENT_ID ? 'A' : '-'}${rule.eventB.eventId === EVENT_ID ? 'B' : '-'}`,
            ]
          : [],
      ),
    );
    expect(places).toEqual(new Set(['AB', 'A-', '-B']));
  });

  it('every way a date can be typed: a day, a window, an exact time, and only words', () => {
    const dates = fc.sample(dateRules(false), { numRuns: 1000, seed: 1 });
    const ways = new Set(
      dates.flatMap((rule) => {
        if (rule.kind !== 'endpoint_window') {
          return [];
        }
        const { original } = rule.definition;
        if (original === null) {
          return [rule.normalizationState];
        }
        return [original.form === 'window' ? 'window' : original.precision];
      }),
    );
    expect(ways).toEqual(
      new Set(['year', 'month', 'day', 'instant', 'window', 'pending', 'not_required']),
    );
  });
});

describe('the event editor’s drafts', () => {
  const edits = (context: EventRuleContext, rules: fc.Arbitrary<TimingRule>) => {
    fc.assert(
      fc.property(rules, (rule) => {
        const draft = eventDraftOfRule(stored(rule), context);
        expect(draft.kind).not.toBe('kept');
        expect(eventRuleOfDraft(draft, context)).toEqual({ ok: true, rule });
      }),
    );
  };

  it('show every rule between events, from either of its events or from both, and save it as found', () => {
    edits(lasting, relationRules);
    edits(moment, relationRules);
  });

  it('show every date, and save it as found', () => {
    edits(lasting, dateRules(false));
    edits(moment, dateRules(true));
  });
});

describe('the entity editor’s drafts, on the lifespan event', () => {
  const edits = (rules: fc.Arbitrary<TimingRule>) => {
    fc.assert(
      fc.property(rules, (rule) => {
        const draft = lifespanDraftOfRule(stored(rule), EVENT_ID);
        expect(draft.kind).not.toBe('kept');
        expect(lifespanRuleOfDraft(draft, EVENT_ID)).toEqual({ ok: true, rule });
      }),
    );
  };

  it('show every rule between events, and save it as found', () => {
    edits(relationRules);
  });

  it('show every date, and save it as found', () => {
    edits(dateRules(false));
  });
});
