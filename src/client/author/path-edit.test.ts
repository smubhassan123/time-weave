import { describe, expect, it } from 'vitest';

import { workspaceEditSchema } from '@/shared/model';
import type { Operation, WorkspaceEdit } from '@/shared/model';

import { planPathEdit } from './path-edit';
import type { PathEditPlan } from './path-edit';
import { formOfPath, moveStepTo, newStep } from './path-form';
import { ALI_ID, BADR_ID, PATH_ID, STEP_1, STEP_3, note, savedPath } from './testing/paths';

function editOf(plan: PathEditPlan): WorkspaceEdit {
  if (!plan.ok || plan.edit === null) {
    throw new Error('expected an edit');
  }
  // What the route does with it: parse it with the model's schema.
  return workspaceEditSchema.parse(plan.edit);
}
const opsOf = (plan: PathEditPlan): Operation[] => editOf(plan).operations;

const baseline = () => formOfPath(savedPath());

describe('creating a path', () => {
  it('saves the path, its address and its steps in one operation', () => {
    const form = {
      ...baseline(),
      title: 'The road to Badr',
      steps: [newStep(STEP_1, BADR_ID, null), newStep(STEP_3, BADR_ID, 'end')],
    };
    const [op, ...rest] = opsOf(planPathEdit(form, null, PATH_ID));
    expect(rest).toEqual([]);
    expect(op).toMatchObject({
      op: 'save_reading_path',
      pathId: PATH_ID,
      slug: expect.stringMatching(/^the-road-to-badr/) as string,
      version: { title: 'The road to Badr', perspectiveEntityId: ALI_ID },
    });
    expect(op?.op === 'save_reading_path' && op.items.map((item) => item.position)).toEqual([0, 1]);
  });

  it('asks for a title and writes nothing without one', () => {
    const plan = planPathEdit({ ...baseline(), title: ' ' }, null, PATH_ID);
    expect(plan).toEqual({ ok: false, errors: { title: expect.any(String) as string } });
  });
});

describe('saving a saved path', () => {
  it('writes nothing when nothing changed', () => {
    expect(planPathEdit(baseline(), baseline(), PATH_ID)).toEqual({ ok: true, edit: null });
  });

  it('writes the whole new revision when the steps are reordered, each with its own id', () => {
    const form = { ...baseline(), steps: moveStepTo(baseline().steps, STEP_3, 0) };
    const [op, ...rest] = opsOf(planPathEdit(form, baseline(), PATH_ID));
    expect(rest).toEqual([]);
    if (op?.op !== 'save_reading_path') {
      throw new Error('expected a save');
    }
    expect(op).not.toHaveProperty('slug');
    expect(op.items.map((item) => [item.itemId, item.position])).toEqual([
      [STEP_3, 0],
      [STEP_1, 1],
      [expect.any(String) as string, 2],
    ]);
  });

  it('adds no timing rule however the steps are ordered', () => {
    const form = { ...baseline(), steps: moveStepTo(baseline().steps, STEP_3, 0) };
    const kinds = opsOf(planPathEdit(form, baseline(), PATH_ID)).map((op) => op.op);
    expect(kinds).toEqual(['save_reading_path']);
  });

  it('saves a note on its own as a new revision of the path', () => {
    const [first, ...others] = baseline().steps;
    if (first === undefined) {
      throw new Error('expected a step');
    }
    const form = { ...baseline(), steps: [{ ...first, note: note('New.') }, ...others] };
    expect(opsOf(planPathEdit(form, baseline(), PATH_ID)).map((op) => op.op)).toEqual([
      'save_reading_path',
    ]);
  });

  it('sets readiness beside the save, or alone when only readiness changed', () => {
    const ready = { ...baseline(), readiness: 'ready' } as const;
    expect(opsOf(planPathEdit(ready, baseline(), PATH_ID))).toEqual([
      { op: 'set_readiness', type: 'reading_path', id: PATH_ID, readiness: 'ready' },
    ]);
    const both = { ...ready, title: 'Another' };
    expect(opsOf(planPathEdit(both, baseline(), PATH_ID)).map((op) => op.op)).toEqual([
      'save_reading_path',
      'set_readiness',
    ]);
  });
});
