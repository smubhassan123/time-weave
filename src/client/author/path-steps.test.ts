import { describe, expect, it } from 'vitest';

import { stepPerspective } from '@/shared/model';

import { formOfPath, newStep } from './path-form';
import {
  lifespanEventOf,
  nameOfEntity,
  previewOfStep,
  sharedStepExample,
  stepTitle,
  stepTitleAr,
  timelineEventIds,
} from './path-steps';
import {
  ABU_BAKR_ID,
  ALI_ID,
  ALI_LIFE_ID,
  BADR_ID,
  HIJRA_ID,
  UHUD_ID,
  pathOptions,
  savedPath,
  timingOf,
} from './testing/paths';

const world = pathOptions();

describe('naming a step', () => {
  it('uses the event’s title, and lifespan wording for a birth or a death', () => {
    expect(stepTitle(world, { eventId: HIJRA_ID, endpoint: null })).toBe('The Hijra');
    expect(stepTitle(world, { eventId: ALI_LIFE_ID, endpoint: 'start' })).toBe('Birth of ʿAlī');
    expect(stepTitle(world, { eventId: ALI_LIFE_ID, endpoint: 'end' })).toBe('Death of ʿAlī');
  });

  it('says so for an event that is no longer there, and gives an Arabic title for a whole event only', () => {
    expect(stepTitle(world, { eventId: 'gone', endpoint: null })).toMatch(/no longer here/);
    expect(stepTitleAr(world, { eventId: BADR_ID, endpoint: null })).toBe('غزوة بدر');
    expect(stepTitleAr(world, { eventId: BADR_ID, endpoint: 'end' })).toBeNull();
  });

  it('finds a person’s name and lifespan', () => {
    expect(nameOfEntity(world, ALI_ID)).toBe('ʿAlī');
    expect(nameOfEntity(world, null)).toBeNull();
    expect(nameOfEntity(world, 'gone')).toBeNull();
    expect(lifespanEventOf(world, ALI_ID)).toBe(ALI_LIFE_ID);
    expect(lifespanEventOf(world, ABU_BAKR_ID)).toBeNull();
  });
});

describe('filling a path from a timeline', () => {
  const timing = timingOf({
    [HIJRA_ID]: ['0', '0'],
    [BADR_ID]: ['10', '10'],
    [UHUD_ID]: ['20', '20'],
  });

  it('offers a person’s events the path lacks, earliest first, without their lifespan', () => {
    expect(timelineEventIds(world, [], ABU_BAKR_ID, timing)).toEqual([HIJRA_ID, UHUD_ID]);
    expect(timelineEventIds(world, [], ALI_ID, timing)).toEqual([HIJRA_ID, BADR_ID]);
  });

  it('leaves out an event the path already has, and offers nothing twice', () => {
    const steps = [newStep('s', HIJRA_ID, null)];
    expect(timelineEventIds(world, steps, ALI_ID, timing)).toEqual([BADR_ID]);
    // A birth does not count as the whole event, but a lifespan is never offered anyway.
    expect(timelineEventIds(world, [newStep('t', ALI_LIFE_ID, 'start')], ALI_ID, timing)).toEqual([
      HIJRA_ID,
      BADR_ID,
    ]);
  });
});

describe('the example of the perspective', () => {
  it('names the first event of the path that the person shares with others', () => {
    const steps = formOfPath(savedPath()).steps;
    expect(sharedStepExample(world, steps, ALI_ID)).toBe('The Hijra');
    expect(sharedStepExample(world, steps.slice(1), ALI_ID)).toBeNull();
  });
});

describe('a step as readers will see it', () => {
  it('reads an event as the step’s perspective, else the path’s', () => {
    const [first, second] = formOfPath(savedPath()).steps;
    if (first === undefined || second === undefined) {
      throw new Error('expected steps');
    }
    const path = { perspectiveEntityId: ALI_ID };
    expect(stepPerspective(path, first)).toBe(ALI_ID);
    expect(stepPerspective(path, second)).toBe(ABU_BAKR_ID);

    const asAli = previewOfStep(world, first, stepPerspective(path, first));
    expect(asAli).toMatchObject({ kind: 'event', name: 'ʿAlī' });
    expect(asAli.kind === 'event' && asAli.own.map((part) => part.roleLabel)).toEqual([
      'Stayed behind',
    ]);
    expect(asAli.kind === 'event' && asAli.others.map((part) => part.entityId)).toEqual([
      ABU_BAKR_ID,
    ]);
  });

  it('has no own part for someone who is not in the event, or no one in particular', () => {
    const hijra = { eventId: HIJRA_ID, endpoint: null } as const;
    expect(previewOfStep(world, { eventId: BADR_ID, endpoint: null }, ALI_ID)).toMatchObject({
      own: [],
      others: [],
    });
    const nobody = previewOfStep(world, hijra, null);
    expect(nobody).toMatchObject({ name: null, own: [] });
    expect(nobody.kind === 'event' && nobody.others).toHaveLength(2);
  });

  it('says whose life a lifespan point is, whoever reads it', () => {
    expect(previewOfStep(world, { eventId: ALI_LIFE_ID, endpoint: 'end' }, ABU_BAKR_ID)).toEqual({
      kind: 'lifespan',
      title: 'Death of ʿAlī',
      name: 'ʿAlī',
    });
  });
});
