import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from './normalize-search-text';

describe('normalizeSearchText', () => {
  it.each([
    ['ʿAlī', 'ali'],
    ['Abū Bakr al-Ṣiddīq', 'abu bakr al-siddiq'],
    ['ʾUmar ibn al-Khaṭṭāb', 'umar ibn al-khattab'],
    ["Qur'an", 'quran'],
    ['Qur’ān', 'quran'],
    ['  Badr \n\t al-Kubrā  ', 'badr al-kubra'],
    ['', ''],
  ])('%s becomes %s', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it('removes harakat and tatweel from Arabic', () => {
    expect(normalizeSearchText('أَبُو بَكْرٍ')).toBe(normalizeSearchText('ابو بكر'));
    expect(normalizeSearchText('عَلِيّ')).toBe('علي');
    expect(normalizeSearchText('الصِّدِّيقـــ')).toBe('الصديق');
  });

  it('unifies the alef forms', () => {
    for (const alef of ['أ', 'إ', 'آ', 'ٱ']) {
      expect(normalizeSearchText(`${alef}بو`)).toBe('ابو');
    }
  });

  it('keeps hyphens and other letters', () => {
    expect(normalizeSearchText('al-Siddiq')).toBe('al-siddiq');
    expect(normalizeSearchText('Ibn Hishām')).toBe('ibn hisham');
  });

  it('is idempotent', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (value) => {
        const once = normalizeSearchText(value);
        expect(normalizeSearchText(once)).toBe(once);
      }),
      { numRuns: 2000 },
    );
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), (value) => {
        const once = normalizeSearchText(value);
        expect(normalizeSearchText(once)).toBe(once);
      }),
    );
  });

  it('never leaves doubled, leading, or trailing whitespace', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (value) => {
        const result = normalizeSearchText(value);
        expect(result).toBe(result.trim());
        expect(result).not.toMatch(/\s\s/u);
      }),
    );
  });
});
