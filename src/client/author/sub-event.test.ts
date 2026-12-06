import { describe, expect, it } from 'vitest';

import { fixtures } from '@/shared/fixtures';
import type { Fixture } from '@/shared/fixtures';
import {
  RICH_TEXT_SCHEMA_VERSION,
  normalizeProductRule,
  workspaceEditSchema,
} from '@/shared/model';
import type { AccountField, Operation, TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';
import { compileRules, solve } from '@/shared/timing';
import type { CompileInput } from '@/shared/timing';

import { newEventForm } from './event-form';
import type { EventForm } from './event-form';
import type { ParticipantDraft } from './event-participants';
import { planSubEvent, withKeptAccount } from './sub-event';
import type { SubEventPlan } from './sub-event';

const text = strings.author.event.editor.who.subEvent;

/** Badr, with the opening single combats as the sub-event (plans 2.9 and 3.4). */
function badrFixture(): Fixture {
  const found = fixtures.find((fixture) => fixture.id === 'worked-badr');
  if (found === undefined) {
    throw new Error('expected the Badr fixture');
  }
  return found;
}
const badr = badrFixture();
const eventNamed = (title: string): string => {
  const found = badr.input.events.find((event) => event.version.title === title);
  if (found === undefined) {
    throw new Error(`expected the event ${title}`);
  }
  return found.id;
};
const BADR = eventNamed('Battle of Badr');
const ALI = badr.input.entities.find((entity) => entity.version.displayName === 'ʿAlī')?.id ?? '';
const HAMZAH = '00000000-0000-4000-8000-0000000000aa';
const SOURCE = '00000000-0000-4000-8000-0000000000b1';

const NEW = {
  eventId: '00000000-0000-4000-8000-0000000000e1',
  participationId: '00000000-0000-4000-8000-0000000000e2',
  ruleId: '00000000-0000-4000-8000-0000000000e3',
};

/** "He met [someone] in single combat, first of the battle.": a mention and an event link. */
const NARRATIVE: AccountField = {
  schemaVersion: 1,
  doc: {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'He met ' },
          { type: 'entityMention', attrs: { entityId: HAMZAH } },
          { type: 'text', text: ' in single combat, ' },
          { type: 'text', text: 'first', marks: [{ type: 'eventRef', attrs: { eventId: BADR } }] },
          { type: 'text', text: ' of the battle.' },
        ],
      },
    ],
  },
};
// ProseMirror positions: "He met " is 1 to 8, the mention 8 to 9, the text after it 9 to 28, and
// "first" 28 to 33.
const MENTION_THROUGH_LINK = { from: 8, to: 33 };

const aliPart: ParticipantDraft = {
  id: '00000000-0000-4000-8000-0000000000e0',
  entityId: ALI,
  roleKey: 'combatant',
  roleLabel: 'Fought in the line',
  headline: 'Fought in the battle',
  impliedRulesEnabled: true,
  narrative: NARRATIVE,
  editorialOrder: 3,
  citations: [{ sourceId: SOURCE }],
};

const form = (): EventForm => ({
  ...newEventForm(),
  title: 'The Battle of Badr',
  kind: 'duration',
  displayClass: 'period',
  participants: [aliPart],
});

function planOf(
  range: { from: number; to: number } | null,
  title = 'ʿAlī meets ʿAmr in single combat',
): Extract<SubEventPlan, { ok: true }> {
  const plan = planSubEvent(form(), BADR, { participationId: aliPart.id, title, range }, NEW);
  if (!plan.ok) {
    throw new Error(plan.message);
  }
  // What the route does with it: parse it with the model's schema.
  workspaceEditSchema.parse(plan.edit);
  return plan;
}

const opOf = <T extends Operation['op']>(plan: SubEventPlan, op: T, nth = 0) => {
  if (!plan.ok) {
    throw new Error(plan.message);
  }
  const found = plan.edit.operations.filter((candidate) => candidate.op === op)[nth];
  if (found?.op !== op) {
    throw new Error(`expected ${op}`);
  }
  return found as Extract<Operation, { op: T }>;
};

describe('making a sub-event from a part', () => {
  it('is one edit: the event, the same person in the same role, the containment rule, and the part left behind', () => {
    const plan = planOf(null);
    expect(plan.edit.operations.map((op) => op.op)).toEqual([
      'create_event',
      'save_participation',
      'save_rule',
      'save_participation',
    ]);
    expect(plan.edit.summary).toBe(
      'Made sub-event “ʿAlī meets ʿAmr in single combat” inside “The Battle of Badr”',
    );
  });

  it('makes a moment shown as an event, with the default look, and no dates or sources of its own', () => {
    const created = opOf(planOf(null), 'create_event');
    expect(created.version).toEqual({
      eventId: NEW.eventId,
      title: 'ʿAlī meets ʿAmr in single combat',
      titleAr: null,
      summary: null,
      body: null,
      kind: 'momentary',
      displayClass: 'event',
      placeId: null,
      look: 'default',
    });
    expect(created.slug).toMatch(/^ali-meets-amr-in-single-combat-/);
    expect(created.citations).toEqual([]);
  });

  it('puts the same person in the same role in it, with the account and the sources of the part, and no headline', () => {
    const inside = opOf(planOf(null), 'save_participation', 0);
    expect(inside.participationId).toBe(NEW.participationId);
    expect(inside.version).toEqual({
      entityId: ALI,
      eventId: NEW.eventId,
      roleKey: 'combatant',
      roleLabel: 'Fought in the line',
      headline: null,
      // What moves is written again in the current version of the rich-text schema.
      narrative: { ...NARRATIVE, schemaVersion: RICH_TEXT_SCHEMA_VERSION },
      editorialOrder: 0,
      impliedRulesEnabled: true,
    });
    expect(inside.citations).toEqual([{ sourceId: SOURCE }]);
  });

  it('keeps the sub-event inside the event it came from, by a containment rule', () => {
    const rule = opOf(planOf(null), 'save_rule');
    expect(rule.ruleId).toBe(NEW.ruleId);
    expect(rule.rule).toMatchObject({
      kind: 'containment',
      eventA: { eventId: NEW.eventId },
      eventB: { eventId: BADR },
    });
  });

  it('moves the whole account by default and leaves the part with its role and headline but no account', () => {
    const plan = planOf(null);
    expect(plan.kept).toBeNull();
    const left = opOf(plan, 'save_participation', 1);
    expect(left.participationId).toBe(aliPart.id);
    expect(left.version).toMatchObject({
      eventId: BADR,
      roleKey: 'combatant',
      roleLabel: 'Fought in the line',
      headline: 'Fought in the battle',
      narrative: null,
      editorialOrder: 3,
    });
    expect(left.citations).toEqual([{ sourceId: SOURCE }]);
  });

  it('moves only the selected text, with its mention and event link exactly as they were', () => {
    const plan = planOf(MENTION_THROUGH_LINK);
    const moved = opOf(plan, 'save_participation', 0).version.narrative;
    expect(moved?.doc.content).toEqual([
      {
        type: 'paragraph',
        content: [
          { type: 'entityMention', attrs: { entityId: HAMZAH } },
          { type: 'text', text: ' in single combat, ' },
          {
            type: 'text',
            text: 'first',
            marks: [{ type: 'eventRef', attrs: { eventId: BADR } }],
          },
        ],
      },
    ]);
    // What is left is what was around it, still in the shared event.
    expect(plan.kept?.doc.content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'He met  of the battle.' }] },
    ]);
    expect(opOf(plan, 'save_participation', 1).version.narrative).toEqual(plan.kept);
  });

  it('refuses without a title, without an account, and for text that is not in the account', () => {
    const ask = (patch: Partial<Parameters<typeof planSubEvent>[2]>, source = form()) =>
      planSubEvent(
        source,
        BADR,
        { participationId: aliPart.id, title: 'Duel', range: null, ...patch },
        NEW,
      );
    expect(ask({ title: '  ' })).toEqual({ ok: false, message: text.errors.title });
    expect(ask({}, { ...form(), participants: [{ ...aliPart, narrative: null }] })).toEqual({
      ok: false,
      message: text.errors.nothing,
    });
    expect(ask({ participationId: 'missing' })).toEqual({
      ok: false,
      message: text.errors.nothing,
    });
    expect(ask({ range: { from: 5, to: 5 } })).toEqual({ ok: false, message: text.errors.nothing });
  });

  it('gives the form back with what the part kept', () => {
    const after = withKeptAccount(form(), aliPart.id, null);
    expect(after.participants[0]).toEqual({ ...aliPart, narrative: null });
    expect(withKeptAccount(form(), 'missing', null)).toEqual(form());
  });
});

describe('where a sub-event sits (plan 14.1, "Sub-event split")', () => {
  /** The Badr fixture with the sub-event this edit makes in place of its own duels. */
  function solved(extra: readonly TimingRule[]) {
    const plan = planOf(null);
    const rule = opOf(plan, 'save_rule').rule;
    const duels = eventNamed('Opening single combats at Badr');
    const input: CompileInput = {
      events: [
        ...badr.input.events
          .filter((event) => event.id !== duels)
          .map((event) => ({ id: event.id, kind: event.version.kind })),
        { id: NEW.eventId, kind: 'momentary' },
      ],
      entities: badr.input.entities.map((entity) => ({
        id: entity.id,
        lifespanEventId: entity.lifespanEventId,
        isOngoing: entity.version.isOngoing,
      })),
      roles: new Map([['combatant', 'exists_during']]),
      participations: [],
      rules: [
        ...badr.input.rules.filter((fixtureRule) => fixtureRule.rule.kind !== 'containment'),
        { id: NEW.ruleId, rule },
        ...extra.map((outside, index) => ({ id: `extra-${String(index)}`, rule: outside })),
      ],
    };
    return solve(compileRules(input));
  }

  it('is consistent inside the shared event', () => {
    expect(solved([]).groups.every((group) => group.status === 'consistent')).toBe(true);
  });

  it('is a contradiction when another rule places it outside the shared event', () => {
    const outside = normalizeProductRule({ kind: 'before', x: NEW.eventId, y: BADR });
    const result = solved([outside]);
    expect(result.groups.some((group) => group.status === 'inconsistent')).toBe(true);
    expect(result.publishable).toBe(false);
  });
});
