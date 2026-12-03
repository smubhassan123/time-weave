import { describe, expect, it } from 'vitest';

import { orderAnswerSchema } from '@/shared/model';

import { orderAnswerText } from './order-words';

const titles = { event: 'Battle of Badr', other: 'The change of the qibla' };

describe('the words for the order of two events', () => {
  it('says the other event comes after, when the event starts before it', () => {
    expect(orderAnswerText('before', titles)).toEqual({
      head: 'After Battle of Badr.',
      detail: 'The change of the qibla begins after Battle of Badr begins, by the author’s rules.',
    });
  });

  it('says the other event comes before, when the event starts after it', () => {
    expect(orderAnswerText('after', titles)).toEqual({
      head: 'Before Battle of Badr.',
      detail: 'The change of the qibla begins before Battle of Badr begins, by the author’s rules.',
    });
  });

  it('says they begin together, for the same time', () => {
    expect(orderAnswerText('same_time', titles)).toEqual({
      head: 'Same time as Battle of Badr.',
      detail: 'The change of the qibla and Battle of Badr begin together, by the author’s rules.',
    });
  });

  it('says the order is not known, and that nothing is guessed', () => {
    expect(orderAnswerText('unknown', titles)).toEqual({
      head: 'The change of the qibla: order not known.',
      detail: 'Their possible dates overlap and no rule decides it, so we don’t guess.',
    });
  });

  it('has words for every answer the engine gives, and none of them leaves a hole', () => {
    for (const answer of orderAnswerSchema.options) {
      const words = orderAnswerText(answer, titles);
      expect(`${words.head} ${words.detail}`).not.toMatch(/[{}]/);
    }
  });

  it('never states an order for an answer the rules do not decide', () => {
    const { head, detail } = orderAnswerText('unknown', titles);
    expect(`${head} ${detail}`).not.toMatch(/\b(before|after) /i);
  });
});
