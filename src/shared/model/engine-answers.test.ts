import { describe, expect, it } from 'vitest';

import {
  crossSectionStatusSchema,
  derivationSchema,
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

describe('derivation', () => {
  const step = { from: 'origin', to: 'e1:start', ruleId: 'rule-1', value: '86400', strict: false };

  it('holds steps and the rules they use as plain strings', () => {
    const derivation = { steps: [step], ruleIds: ['rule-1'] };
    expect(derivationSchema.parse(derivation)).toEqual(derivation);
    expect(derivationSchema.parse(JSON.parse(JSON.stringify(derivation)))).toEqual(derivation);
  });

  it('allows an empty chain, the proof that a point equals itself', () => {
    expect(derivationSchema.safeParse({ steps: [], ruleIds: [] }).success).toBe(true);
  });

  it('rejects text where a reference belongs, a non-canonical value, and extra fields', () => {
    expect(
      derivationSchema.safeParse({ steps: [{ ...step, value: '1.50' }], ruleIds: [] }).success,
    ).toBe(false);
    expect(
      derivationSchema.safeParse({ steps: [{ ...step, ruleId: '' }], ruleIds: [] }).success,
    ).toBe(false);
    expect(
      derivationSchema.safeParse({ steps: [{ ...step, text: 'because' }], ruleIds: [] }).success,
    ).toBe(false);
  });
});
