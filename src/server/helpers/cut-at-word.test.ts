import { describe, expect, it } from 'vitest';

import { cutAtWord } from './cut-at-word';

describe('cutAtWord', () => {
  it('leaves a text that fits as it is, with its white space collapsed', () => {
    expect(cutAtWord('  In the name\n of God ', 40)).toBe('In the name of God');
    expect(cutAtWord('exactly ten', 11)).toBe('exactly ten');
  });

  it('cuts between words and adds an ellipsis', () => {
    expect(cutAtWord('one two three four', 10)).toBe('one two…');
    expect(cutAtWord('one two three four', 13)).toBe('one two three…');
  });

  it('keeps a word that ends exactly at the limit', () => {
    expect(cutAtWord('one two three', 7)).toBe('one two…');
  });

  it('drops the punctuation that would sit before the ellipsis', () => {
    expect(cutAtWord('Alas, said he, and left', 9)).toBe('Alas…');
  });

  it('cuts a single long word at the limit, never inside a character', () => {
    expect(cutAtWord('abcdefghij', 4)).toBe('abcd…');
    expect(cutAtWord('😀😀😀😀😀', 2)).toBe('😀😀…');
  });
});
