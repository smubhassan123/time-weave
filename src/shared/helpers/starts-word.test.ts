import { describe, expect, it } from 'vitest';

import { startsWord } from './starts-word';

describe('startsWord', () => {
  it('finds a query that starts the text or one of its words', () => {
    expect(startsWord('abu bakr', 'abu')).toBe(true);
    expect(startsWord('abu bakr', 'bakr')).toBe(true);
    expect(startsWord('abu bakr al-siddiq', 'siddiq')).toBe(true);
  });

  it('does not find a query in the middle of a word', () => {
    expect(startsWord('abu bakr', 'kr')).toBe(false);
    expect(startsWord('khalid', 'ali')).toBe(false);
  });
});
