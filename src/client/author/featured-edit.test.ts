import { describe, expect, it } from 'vitest';

import { workspaceEditSchema } from '@/shared/model';
import type { Operation, WorkspaceEdit } from '@/shared/model';

import { planFeaturedEdit } from './featured-edit';
import type { FeaturedEditPlan } from './featured-edit';
import { formOfComparison } from './featured-form';
import { ABU_BAKR_ID, ALI_ID, COMPARISON_ID, savedComparison } from './testing/paths';

function opsOf(plan: FeaturedEditPlan): Operation[] {
  if (!plan.ok || plan.edit === null) {
    throw new Error('expected an edit');
  }
  const edit: WorkspaceEdit = workspaceEditSchema.parse(plan.edit);
  return edit.operations;
}

const baseline = () => formOfComparison(savedComparison());

describe('creating a featured comparison', () => {
  it('saves it with its address, lives in order, and no window', () => {
    const form = { ...baseline(), slug: 'two-companions' };
    expect(opsOf(planFeaturedEdit(form, null, COMPARISON_ID))).toEqual([
      {
        op: 'save_featured_comparison',
        comparisonId: COMPARISON_ID,
        slug: 'two-companions',
        version: {
          title: 'Two companions',
          summary: null,
          entityIds: [ALI_ID, ABU_BAKR_ID],
          mode: 'lanes',
          viewWindow: null,
          displayCalendars: ['hijri', 'ce'],
        },
      },
    ]);
  });

  it('writes nothing for a form that is not valid', () => {
    expect(planFeaturedEdit({ ...baseline(), entityIds: [] }, null, COMPARISON_ID)).toEqual({
      ok: false,
      errors: { lives: expect.any(String) as string },
    });
  });
});

describe('saving a saved comparison', () => {
  it('writes nothing when nothing changed, and never sends the address again', () => {
    expect(planFeaturedEdit(baseline(), baseline(), COMPARISON_ID)).toEqual({
      ok: true,
      edit: null,
    });
    const [op] = opsOf(
      planFeaturedEdit({ ...baseline(), title: 'Other' }, baseline(), COMPARISON_ID),
    );
    expect(op).toMatchObject({ op: 'save_featured_comparison', version: { title: 'Other' } });
    expect(op).not.toHaveProperty('slug');
  });

  it('saves a new lane order as a new version', () => {
    const form = { ...baseline(), entityIds: [ABU_BAKR_ID, ALI_ID] };
    const [op] = opsOf(planFeaturedEdit(form, baseline(), COMPARISON_ID));
    expect(op).toMatchObject({ version: { entityIds: [ABU_BAKR_ID, ALI_ID] } });
  });

  it('sets readiness alone, or beside the save', () => {
    const ready = { ...baseline(), readiness: 'ready' } as const;
    expect(opsOf(planFeaturedEdit(ready, baseline(), COMPARISON_ID))).toEqual([
      { op: 'set_readiness', type: 'featured_comparison', id: COMPARISON_ID, readiness: 'ready' },
    ]);
    expect(
      opsOf(planFeaturedEdit({ ...ready, mode: 'merged' }, baseline(), COMPARISON_ID)).map(
        (op) => op.op,
      ),
    ).toEqual(['save_featured_comparison', 'set_readiness']);
  });
});
