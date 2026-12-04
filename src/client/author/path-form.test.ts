import { describe, expect, it } from 'vitest';

import {
  formOfPath,
  hasStep,
  itemsOfPathForm,
  moveStep,
  moveStepTo,
  newPathForm,
  newStep,
  removeStep,
  samePathForm,
  validatePathForm,
  versionOfPathForm,
  withNoteDrafts,
  withUnsavedNotes,
} from './path-form';
import {
  ALI_ID,
  BADR_ID,
  HIJRA_ID,
  STEP_1,
  STEP_2,
  STEP_3,
  note,
  savedPath,
} from './testing/paths';

const ids = (steps: readonly { itemId: string }[]) => steps.map((step) => step.itemId);

describe('the path form', () => {
  it('starts empty as a draft, and is made from a saved path with its steps in order', () => {
    expect(newPathForm()).toEqual({
      title: '',
      slug: '',
      summary: '',
      perspectiveEntityId: null,
      readiness: 'draft',
      steps: [],
    });
    const data = savedPath();
    const shuffled = { ...data, steps: [...data.steps].reverse() };
    const form = formOfPath(shuffled);
    expect(ids(form.steps)).toEqual([STEP_1, STEP_2, STEP_3]);
    expect(form).toMatchObject({
      title: 'The road to Badr',
      slug: 'the-road-to-badr',
      perspectiveEntityId: ALI_ID,
    });
    expect(form.steps[1]).toMatchObject({
      eventId: BADR_ID,
      perspectiveEntityId: expect.any(String) as string,
    });
  });

  it('asks for a title and stores a blank summary as none', () => {
    expect(validatePathForm({ ...newPathForm(), title: '  ' }, true)).toEqual({
      title: expect.any(String) as string,
    });
    const form = { ...formOfPath(savedPath()), title: ' A path ', summary: '  ' };
    expect(validatePathForm(form, false)).toEqual({});
    expect(validatePathForm({ ...form, slug: 'Not A Slug' }, true)).toHaveProperty('slug');
    expect(validatePathForm({ ...form, slug: 'Not A Slug' }, false)).toEqual({});
    expect(validatePathForm({ ...form, slug: 'the-road' }, true)).toEqual({});
    expect(versionOfPathForm(form)).toEqual({
      title: 'A path',
      summary: null,
      perspectiveEntityId: ALI_ID,
    });
  });

  it('shows the note an author left unsaved over the saved one', () => {
    const data = savedPath();
    const draft = note('Left unsaved.');
    const first = data.steps[0];
    if (first === undefined) {
      throw new Error('expected a step');
    }
    const form = withNoteDrafts(formOfPath(data), {
      ...data,
      steps: [{ ...first, noteDraft: { ...draft, baseRevision: 2 } }, ...data.steps.slice(1)],
    });
    expect(form.steps[0]?.note).toEqual(draft);
    expect(form.steps[1]?.note).toBeNull();
  });
});

describe('arranging the steps', () => {
  const steps = formOfPath(savedPath()).steps;

  it('moves a step up or down one place, and every step keeps its id', () => {
    expect(ids(moveStep(steps, STEP_3, 'up'))).toEqual([STEP_1, STEP_3, STEP_2]);
    expect(ids(moveStep(steps, STEP_1, 'down'))).toEqual([STEP_2, STEP_1, STEP_3]);
    // The first cannot go up, nor the last down.
    expect(ids(moveStep(steps, STEP_1, 'up'))).toEqual([STEP_1, STEP_2, STEP_3]);
    expect(ids(moveStep(steps, STEP_3, 'down'))).toEqual([STEP_1, STEP_2, STEP_3]);
  });

  it('moves a dragged step to another place', () => {
    expect(ids(moveStepTo(steps, STEP_1, 2))).toEqual([STEP_2, STEP_3, STEP_1]);
    expect(ids(moveStepTo(steps, STEP_3, 0))).toEqual([STEP_3, STEP_1, STEP_2]);
  });

  it('writes positions 0 to n-1 in the order shown, keeping each step’s id and everything else', () => {
    const form = { ...formOfPath(savedPath()), steps: moveStepTo(steps, STEP_3, 0) };
    const items = itemsOfPathForm(form);
    expect(items.map((item) => [item.itemId, item.position])).toEqual([
      [STEP_3, 0],
      [STEP_1, 1],
      [STEP_2, 2],
    ]);
    expect(items[1]).toMatchObject({
      eventId: HIJRA_ID,
      endpoint: null,
      narrative: note('It begins here.'),
    });
    expect(items[2]).toMatchObject({ perspectiveEntityId: expect.any(String) as string });
  });

  it('removes a step, and adds one with its own id and no note', () => {
    expect(ids(removeStep(steps, STEP_2))).toEqual([STEP_1, STEP_3]);
    expect(newStep('x', BADR_ID, 'end')).toEqual({
      itemId: 'x',
      eventId: BADR_ID,
      endpoint: 'end',
      perspectiveEntityId: null,
      note: null,
    });
    expect(hasStep(steps, HIJRA_ID, null)).toBe(true);
    expect(hasStep(steps, HIJRA_ID, 'start')).toBe(false);
  });

  it('tells a reordered form from a saved one', () => {
    const form = formOfPath(savedPath());
    expect(samePathForm(form, formOfPath(savedPath()))).toBe(true);
    expect(samePathForm(form, { ...form, steps: moveStep(form.steps, STEP_2, 'up') })).toBe(false);
  });
});

describe('leaving with notes unsaved', () => {
  it('keeps the saved form but for the notes written since, and leaves out unsaved steps', () => {
    const baseline = formOfPath(savedPath());
    const written = note('Written since.');
    const form = {
      ...baseline,
      title: 'Changed',
      steps: [
        ...baseline.steps.map((step) =>
          step.itemId === STEP_2 ? { ...step, note: written } : step,
        ),
        newStep('new', BADR_ID, null),
      ],
    };
    const left = withUnsavedNotes(baseline, form);
    expect(left.title).toBe('The road to Badr');
    expect(ids(left.steps)).toEqual([STEP_1, STEP_2, STEP_3]);
    expect(left.steps[1]?.note).toEqual(written);
  });
});
