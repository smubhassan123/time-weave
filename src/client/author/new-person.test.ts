import { describe, expect, it } from 'vitest';

import { planNewPerson } from './new-person';

const ids = {
  entityId: '00000000-0000-4000-8000-0000000000e1',
  lifespanEventId: '00000000-0000-4000-8000-0000000000e2',
};

describe('"+ New person" in the mention picker', () => {
  it('makes a draft person with just that name, by the edit the person editor makes', () => {
    const plan = planNewPerson('  Abū Sufyān ', ids);
    if (!plan.ok) {
      throw new Error('expected a plan');
    }
    expect(plan.edit.operations[0]).toMatchObject({
      op: 'create_entity',
      entityType: 'person',
      version: { entityId: ids.entityId, displayName: 'Abū Sufyān', about: null },
    });
    expect(plan.edit.operations).toHaveLength(1);
    expect(plan.candidate).toMatchObject({
      id: ids.entityId,
      entityType: 'person',
      readiness: 'draft',
      displayName: 'Abū Sufyān',
      honorificKey: null,
    });
  });

  it('refuses a name the person editor would refuse, and says why', () => {
    const plan = planNewPerson('Muhammad (pbuh)', ids);
    expect(plan.ok).toBe(false);
    expect(plan.ok ? '' : plan.message).not.toBe('');
  });
});
