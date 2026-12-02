/** Combining marks: Latin diacritics, Arabic harakat, and the superscript alef. */
const COMBINING_MARKS = /\p{M}/gu;

/**
 * The transliteration marks ʿ ʾ ʻ ʼ ' ’ ‘, and the Arabic tatweel that only stretches a word.
 * Hyphens stay, so "al-Siddiq" is still found by "al-siddiq".
 */
const IGNORED = /[ʿʾʻʼ'’‘ـ]/gu;

/** Alef forms with a hamza or wasla become a plain alef. Hamza above and below are marks. */
const ALEF_FORMS = /[أإآٱ]/gu;

/**
 * Text as the search index and the pickers compare it: lowercase, no diacritics or harakat, no
 * ʿ ʾ marks or apostrophes, one alef, single spaces. "ʿAlī" becomes "ali" and
 * "Abū Bakr al-Ṣiddīq" becomes "abu bakr al-siddiq".
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .normalize('NFKD')
    .replace(ALEF_FORMS, 'ا')
    .replace(COMBINING_MARKS, '')
    .replace(IGNORED, '')
    .replace(/\s+/gu, ' ')
    .trim();
}
