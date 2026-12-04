import { describe, expect, it } from 'vitest';

import { startsWord, wordStarts } from './starts-word';

describe('startsWord', () => {
  it('finds a query that starts the text or one of its words', () => {
    expect(startsWord('abu bakr', 'abu')).toBe(true);
    expect(startsWord('abu bakr', 'bakr')).toBe(true);
    expect(startsWord('abu bakr al-siddiq', 'siddiq')).toBe(true);
  });

  it('finds a query after punctuation', () => {
    expect(startsWord('he met (ali, then left', 'ali')).toBe(true);
    expect(startsWord('so,ali came', 'ali')).toBe(true);
  });

  it('does not find a query in the middle of a word', () => {
    expect(startsWord('abu bakr', 'kr')).toBe(false);
    expect(startsWord('khalid', 'ali')).toBe(false);
    expect(startsWord('salih and khalid', 'ali')).toBe(false);
  });
});

describe('wordStarts', () => {
  it('lists every place the word starts a word, and skips the others', () => {
    expect(wordStarts('ali khalid al-ali', 'ali')).toEqual([0, 14]);
    expect(wordStarts('ali', '')).toEqual([]);
  });
});
