import { describe, expect, it } from 'vitest';

import { workspaceEditSchema } from '@/shared/model';
import type { Operation, WorkspaceEdit } from '@/shared/model';

import { emptyDateForm } from './date-form';
import { planEntityEdit, slugOf } from './entity-edit';
import type { EditPlan, SavedEntity } from './entity-edit';
import { formOfEditor, newEntityForm } from './entity-form';
import type { EntityForm } from './entity-form';
import { newRuleDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import {
  AGE_RULE_ID,
  BIRTH_RULE_ID,
  ENTITY_ID,
  LIFESPAN_ID,
  SOURCE_ID,
  birthRule,
  savedPerson,
} from './testing/builders';

const NEW_RULE_ID = '00000000-0000-4000-8000-0000000000f1';

const saved: SavedEntity = {
  entityId: ENTITY_ID,
  lifespanEventId: LIFESPAN_ID,
  body: null,
  sourceIds: [SOURCE_ID],
};
const created: SavedEntity = { ...saved, sourceIds: [] };

function editOf(plan: EditPlan): WorkspaceEdit {
  if (!plan.ok || plan.edit === null) {
    throw new Error('expected an edit');
  }
  // What the route does with it: parse it with the model's schema.
  return workspaceEditSchema.parse(plan.edit);
}

const opsOf = (plan: EditPlan): Operation[] => editOf(plan).operations;

function newPerson(patch: Partial<EntityForm> = {}): EntityForm {
  const form = newEntityForm('person');
  return {
    ...form,
    names: {
      ...form.names,
      ism: 'ʿAbd Allāh',
      kunya: 'Abū Bakr',
      arabic: 'أبو بكر',
      english: 'Abu Bakr',
    },
    honorificKey: 'companion',
    summary: 'A cloth merchant of Mecca.',
    ...patch,
  };
}

const birthDraft = (): LifespanRuleDraft => ({
  kind: 'date',
  id: NEW_RULE_ID,
  sourceIds: [],
  endpoint: 'start',
  date: {
    ...emptyDateForm(),
    calendar: 'julian',
    mode: 'between',
    from: { precision: 'year', era: 'ce', year: '572', month: '', day: '' },
    to: { precision: 'year', era: 'ce', year: '574', month: '', day: '' },
  },
});

describe('creating an entity', () => {
  it('is one create_entity with the lifespan event, every rule after it, and a summary', () => {
    const plan = planEntityEdit(newPerson({ rules: [birthDraft()] }), null, created);
    const edit = editOf(plan);
    expect(edit.summary).toBe('Created person “Abu Bakr”');
    expect(edit.operations.map((op) => op.op)).toEqual(['create_entity', 'save_rule']);

    const [create, rule] = edit.operations;
    expect(create).toMatchObject({
      op: 'create_entity',
      entityType: 'person',
      sourceIds: [],
      version: {
        entityId: ENTITY_ID,
        displayName: 'Abu Bakr',
        names: { version: 1, english: 'Abu Bakr', kunya: 'Abū Bakr', arabic: 'أبو بكر' },
        honorificKey: 'companion',
        imageryPolicy: 'default',
        isOngoing: false,
        body: null,
      },
      lifespan: {
        version: {
          eventId: LIFESPAN_ID,
          title: 'Life of Abu Bakr',
          kind: 'duration',
          displayClass: 'lifespan',
        },
      },
    });
    expect(rule).toMatchObject({
      op: 'save_rule',
      ruleId: NEW_RULE_ID,
      sourceIds: [],
      rule: { kind: 'endpoint_window', eventA: { eventId: LIFESPAN_ID, endpoint: 'start' } },
    });
  });

  it('allocates a readable slug from the name and the id, for the entity and its lifespan', () => {
    const [create] = opsOf(planEntityEdit(newPerson(), null, created));
    expect(create).toMatchObject({
      slug: 'abu-bakr-00000000',
      lifespan: { slug: 'abu-bakr-00000000-lifespan' },
    });
  });

  it('sets no lifespan rule when the author gave none: a missing date stays missing', () => {
    expect(opsOf(planEntityEdit(newPerson(), null, created)).map((op) => op.op)).toEqual([
      'create_entity',
    ]);
  });

  it('creates a polity with only the common name parts, and a group that still exists', () => {
    const form = newPerson({ entityType: 'group', isOngoing: true });
    const [create] = opsOf(planEntityEdit(form, null, created));
    expect(create).toMatchObject({
      entityType: 'group',
      version: { isOngoing: true, names: { version: 1, english: 'Abu Bakr', arabic: 'أبو بكر' } },
    });
    expect(JSON.stringify(create)).not.toContain('Abū Bakr');
  });

  it('is never ready: a new item starts as a draft', () => {
    const plan = planEntityEdit(newPerson({ readiness: 'ready' }), null, created);
    expect(opsOf(plan).map((op) => op.op)).not.toContain('set_readiness');
  });
});

describe('slugOf', () => {
  it('makes lowercase words joined by hyphens, from any Latin name', () => {
    expect(slugOf('Abū Bakr al-Ṣiddīq', 'abcdef12-0000')).toBe('abu-bakr-al-siddiq-abcdef12');
    expect(slugOf('ʿAlī ibn Abī Ṭālib', 'abcdef12-0000')).toBe('ali-ibn-abi-talib-abcdef12');
  });

  it('falls back to a plain word when the name has no Latin letters', () => {
    expect(slugOf('أبو بكر', 'abcdef12-0000')).toBe('entity-abcdef12');
  });
});

describe('saving a saved entity', () => {
  const baseline = formOfEditor(savedPerson());

  it('is nothing to save when nothing changed', () => {
    expect(planEntityEdit(formOfEditor(savedPerson()), baseline, saved)).toEqual({
      ok: true,
      edit: null,
    });
  });

  it('is a new version of the entity when a field changed, keeping its sources and rich text', () => {
    const edit = editOf(
      planEntityEdit(
        { ...baseline, summary: 'A cloth merchant of Mecca and a friend.' },
        baseline,
        saved,
      ),
    );
    expect(edit.summary).toBe('Edited person “Abu Bakr”');
    expect(edit.operations).toEqual([
      {
        op: 'save_entity',
        sourceIds: [SOURCE_ID],
        version: expect.objectContaining({
          entityId: ENTITY_ID,
          summary: 'A cloth merchant of Mecca and a friend.',
          body: null,
        }) as unknown,
      },
    ]);
  });

  it('writes no new version of the entity when only a rule changed', () => {
    const rules = baseline.rules.filter((rule) => rule.id !== AGE_RULE_ID);
    expect(
      opsOf(planEntityEdit({ ...baseline, rules }, baseline, saved)).map((op) => op.op),
    ).toEqual(['remove_rule']);
  });

  it('replaces a changed rule with its next revision: the same rule id, and its sources', () => {
    const rules = baseline.rules.map((rule) =>
      rule.id === BIRTH_RULE_ID && rule.kind === 'date'
        ? { ...rule, date: { ...rule.date, to: { ...rule.date.to, year: '575' } } }
        : rule,
    );
    const ops = opsOf(planEntityEdit({ ...baseline, rules }, baseline, saved));
    expect(ops).toEqual([
      {
        op: 'save_rule',
        ruleId: BIRTH_RULE_ID,
        sourceIds: [SOURCE_ID],
        rule: expect.objectContaining({
          kind: 'endpoint_window',
          originalText: 'between 572 CE and 575 CE',
        }) as unknown,
      },
    ]);
  });

  it('adds a new rule, and removes a removed one', () => {
    const rules = [...baseline.rules.filter((rule) => rule.id !== AGE_RULE_ID), birthDraft()];
    const ops = opsOf(planEntityEdit({ ...baseline, rules }, baseline, saved));
    expect(ops).toEqual([
      expect.objectContaining({ op: 'save_rule', ruleId: NEW_RULE_ID, sourceIds: [] }),
      { op: 'remove_rule', ruleId: AGE_RULE_ID },
    ]);
  });

  it('sets the readiness of the entity alone: its lifespan event follows it in the service', () => {
    const ops = opsOf(planEntityEdit({ ...baseline, readiness: 'ready' }, baseline, saved));
    expect(ops).toEqual([
      { op: 'set_readiness', type: 'entity', id: ENTITY_ID, readiness: 'ready' },
    ]);
    expect(
      opsOf(
        planEntityEdit(
          { ...baseline, readiness: 'draft' },
          { ...baseline, readiness: 'ready' },
          saved,
        ),
      ),
    ).toEqual([{ op: 'set_readiness', type: 'entity', id: ENTITY_ID, readiness: 'draft' }]);
  });

  it('puts the entity, then the rules, then the readiness in one edit', () => {
    const rules = baseline.rules.filter((rule) => rule.id !== BIRTH_RULE_ID);
    const ops = opsOf(
      planEntityEdit(
        {
          ...baseline,
          aliases: ['al-ʿAtīq', 'Ibn Abī Quḥāfah'],
          rules: [...rules, birthDraft()],
          readiness: 'ready',
        },
        baseline,
        saved,
      ),
    );
    expect(ops.map((op) => op.op)).toEqual([
      'save_entity',
      'save_rule',
      'remove_rule',
      'set_readiness',
    ]);
  });

  it('keeps the rules it does not edit as they are, and can still remove one', () => {
    const kept: LifespanRuleDraft = {
      kind: 'kept',
      id: NEW_RULE_ID,
      sourceIds: [],
      rule: birthRule,
    };
    const withKept = { ...baseline, rules: [...baseline.rules, kept] };
    expect(planEntityEdit(withKept, withKept, saved)).toEqual({ ok: true, edit: null });
    expect(opsOf(planEntityEdit(baseline, withKept, saved))).toEqual([
      { op: 'remove_rule', ruleId: NEW_RULE_ID },
    ]);
  });
});

describe('a form that cannot be saved', () => {
  it('answers with what is wrong and builds no edit', () => {
    const plan = planEntityEdit(
      newPerson({ names: { ...newPerson().names, english: '' } }),
      null,
      created,
    );
    expect(plan).toMatchObject({
      ok: false,
      errors: { names: { english: expect.any(String) as string } },
    });
  });

  it('refuses a rule that is not finished', () => {
    const plan = planEntityEdit(
      newPerson({ rules: [newRuleDraft('start', NEW_RULE_ID)] }),
      null,
      created,
    );
    expect(plan).toMatchObject({
      ok: false,
      errors: { rules: { [NEW_RULE_ID]: expect.any(String) as string } },
    });
  });
});
