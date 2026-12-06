import { describe, expect, it } from 'vitest';

import { initialOf } from './initial-of';

describe('initialOf', () => {
  it('upper-cases the first letter of a lowercase name', () => {
    expect(initialOf('al-ʿAbbās')).toBe('A');
    expect(initialOf('ibn Isḥāq')).toBe('I');
  });

  it('skips ʿ, ʾ and other marks before the first letter', () => {
    expect(initialOf('ʿUmayr')).toBe('U');
    expect(initialOf('ʾUbayy')).toBe('U');
    expect(initialOf('’Amr')).toBe('A');
    expect(initialOf('-ʿAlī')).toBe('A');
  });

  it('keeps a diacritic letter whole', () => {
    expect(initialOf('Ḥamzah')).toBe('Ḥ');
    expect(initialOf('ḥamzah')).toBe('Ḥ');
  });

  it('gives the first letter of an Arabic name, past its marks', () => {
    expect(initialOf('علي')).toBe('ع');
    expect(initialOf('ٱلعباس')).toBe('ٱ');
    expect(initialOf('َعمر')).toBe('ع');
  });

  it('gives nothing when there is no letter', () => {
    expect(initialOf('')).toBe('');
    expect(initialOf('ʿʾ')).toBe('');
  });
});
