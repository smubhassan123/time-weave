import { describe, expect, it } from 'vitest';

import {
  crossSectionStatusSchema,
  membershipAnswerSchema,
  orderAnswerSchema,
} from './engine-answers';

describe('engine answer vocabulary', () => {
  it('lists the order answers of plan 8.5', () => {
    expect(orderAnswerSchema.options).toEqual(['before', 'after', 'same_time', 'unknown']);
  });

  it('lists the cross-section statuses of plan 9.3', () => {
    expect(crossSectionStatusSchema.options).toEqual([
      'alive',
      'not_yet_born',
      'deceased',
      'begins_during',
      'ends_during',
      'possibly',
    ]);
  });

  it('lists the membership answers of plan 9.4', () => {
    expect(membershipAnswerSchema.options).toEqual(['definitely', 'possibly', 'not']);
  });

  it('rejects any other word', () => {
    expect(orderAnswerSchema.safeParse('simultaneous').success).toBe(false);
    expect(crossSectionStatusSchema.safeParse('dead').success).toBe(false);
    expect(membershipAnswerSchema.safeParse('maybe').success).toBe(false);
  });
});
