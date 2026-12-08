import { describe, expect, it } from 'vitest';

import { emptyDateForm } from '@/shared/authoring';
import { normalizeProductRule, workspaceEditSchema } from '@/shared/model';
import type { Operation, WorkspaceEdit } from '@/shared/model';

import { planEntityEdit } from './entity-edit';
import type { EditPlan } from './entity-edit';
import { formOfEditor, newEntityForm } from './entity-form';
import type { EntityForm } from './entity-form';
import { draftOfRule, newRuleDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import { withNewSources } from './source-citations';
import {
  AGE_RULE_ID,
  BIRTH_RULE_ID,
  ENTITY_ID,
  LIFESPAN_ID,
  SOURCE_ID,
  savedPerson,
} from './testing/builders';

const NEW_RULE_ID = '00000000-0000-4000-8000-0000000000f1';
const OTHER_EVENT_ID = '00000000-0000-4000-8000-0000000000e9';

const saved = { entityId: ENTITY_ID, lifespanEventId: LIFESPAN_ID };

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
  citations: [],
  endpoint: 'start',
  date: {
    ...emptyDateForm(),
    calendar: 'julian',
    mode: 'between',
    from: { precision: 'year', era: 'ce', year: '572', month: '', day: '', time: '' },
    to: { precision: 'year', era: 'ce', year: '574', month: '', day: '', time: '' },
  },
});

describe('creating an entity', () => {
  it('is one create_entity with the lifespan event, every rule after it, and a summary', () => {
    const plan = planEntityEdit(newPerson({ rules: [birthDraft()] }), null, saved);
    const edit = editOf(plan);
    expect(edit.summary).toBe('Created person “Abu Bakr”');
    expect(edit.operations.map((op) => op.op)).toEqual(['create_entity', 'save_rule']);

    const [create, rule] = edit.operations;
    expect(create).toMatchObject({
      op: 'create_entity',
      entityType: 'person',
      citations: [],
      version: {
        entityId: ENTITY_ID,
        displayName: 'Abu Bakr',
        names: { version: 1, english: 'Abu Bakr', kunya: 'Abū Bakr', arabic: 'أبو بكر' },
        honorificKey: 'companion',
        imageryPolicy: 'default',
        isOngoing: false,
        about: null,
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
      citations: [],
      rule: { kind: 'endpoint_window', eventA: { eventId: LIFESPAN_ID, endpoint: 'start' } },
    });
  });

  it('allocates a readable slug from the name and the id, for the entity and its lifespan', () => {
    const [create] = opsOf(planEntityEdit(newPerson(), null, saved));
    expect(create).toMatchObject({
      slug: 'abu-bakr-00000000',
      lifespan: { slug: 'abu-bakr-00000000-lifespan' },
    });
  });

  it('sets no lifespan rule when the author gave none: a missing date stays missing', () => {
    expect(opsOf(planEntityEdit(newPerson(), null, saved)).map((op) => op.op)).toEqual([
      'create_entity',
    ]);
  });

  it('creates a polity with only the common name parts, and a group that still exists', () => {
    const form = newPerson({ entityType: 'group', isOngoing: true });
    const [create] = opsOf(planEntityEdit(form, null, saved));
    expect(create).toMatchObject({
      entityType: 'group',
      version: { isOngoing: true, names: { version: 1, english: 'Abu Bakr', arabic: 'أبو بكر' } },
    });
    expect(JSON.stringify(create)).not.toContain('Abū Bakr');
  });

  it('is never ready: a new item starts as a draft', () => {
    const plan = planEntityEdit(newPerson({ readiness: 'ready' }), null, saved);
    expect(opsOf(plan).map((op) => op.op)).not.toContain('set_readiness');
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
        citations: [{ sourceId: SOURCE_ID }],
        version: expect.objectContaining({
          entityId: ENTITY_ID,
          summary: 'A cloth merchant of Mecca and a friend.',
          about: null,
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
        citations: [{ sourceId: SOURCE_ID }],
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
      expect.objectContaining({ op: 'save_rule', ruleId: NEW_RULE_ID, citations: [] }),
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

  it('writes nothing for a rule with another event that is not changed, and can still remove one', () => {
    const tied = draftOfRule(
      {
        ruleId: NEW_RULE_ID,
        rule: normalizeProductRule({ kind: 'before', x: saved.lifespanEventId, y: OTHER_EVENT_ID }),
        citations: [],
      },
      saved.lifespanEventId,
    );
    const withTied = { ...baseline, rules: [...baseline.rules, tied] };
    expect(planEntityEdit(withTied, withTied, saved)).toEqual({ ok: true, edit: null });
    expect(opsOf(planEntityEdit(baseline, withTied, saved))).toEqual([
      { op: 'remove_rule', ruleId: NEW_RULE_ID },
    ]);
  });

  it('saves a rule with another event that was changed, as a new revision of the same rule', () => {
    const tied = draftOfRule(
      {
        ruleId: NEW_RULE_ID,
        rule: normalizeProductRule({ kind: 'before', x: saved.lifespanEventId, y: OTHER_EVENT_ID }),
        citations: [],
      },
      saved.lifespanEventId,
    );
    const before = { ...baseline, rules: [...baseline.rules, tied] };
    const changed: EntityForm = {
      ...before,
      rules: before.rules.map((rule) =>
        rule.id === NEW_RULE_ID && rule.kind === 'order'
          ? { ...rule, relation: 'starts_before' as const }
          : rule,
      ),
    };
    expect(opsOf(planEntityEdit(changed, before, saved))).toEqual([
      {
        op: 'save_rule',
        ruleId: NEW_RULE_ID,
        rule: normalizeProductRule({
          kind: 'starts_before',
          x: saved.lifespanEventId,
          y: OTHER_EVENT_ID,
        }),
        citations: [],
      },
    ]);
  });
});

describe('a form that cannot be saved', () => {
  it('answers with what is wrong and builds no edit', () => {
    const plan = planEntityEdit(
      newPerson({ names: { ...newPerson().names, english: '' } }),
      null,
      saved,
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
      saved,
    );
    expect(plan).toMatchObject({
      ok: false,
      errors: { rules: { [NEW_RULE_ID]: expect.any(String) as string } },
    });
  });
});

describe('a source made while citing a person’s birth', () => {
  it('is saved in the same edit as the rule that cites it, so one undo takes both away', () => {
    const NEW_SOURCE = '00000000-0000-4000-8000-0000000000e9';
    const fresh = {
      id: NEW_SOURCE,
      kind: 'book' as const,
      title: 'Sīrat Ibn Hishām',
      author: null,
    };
    const form = newPerson({
      rules: [{ ...birthDraft(), citations: [{ sourceId: NEW_SOURCE, locator: 'p. 12' }] }],
    });

    const edit = workspaceEditSchema.parse(
      withNewSources(editOf(planEntityEdit(form, null, saved)), [fresh]),
    );

    const ops = edit.operations;
    expect(ops[0]).toMatchObject({ op: 'save_source', sourceId: NEW_SOURCE });
    expect(ops.filter((op) => op.op === 'save_source')).toHaveLength(1);
    expect(ops.find((op) => op.op === 'save_rule')).toMatchObject({
      citations: [{ sourceId: NEW_SOURCE, locator: 'p. 12' }],
    });
  });
});
