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
 * Letters as the search index compares them: lowercase, no diacritics or harakat, no ʿ ʾ marks
 * or apostrophes, one alef. Spaces are left alone, so a caller can fold a text piece by piece
 * and still know which part of it each folded character came from (`findMatches`).
 */
export function foldSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .normalize('NFKD')
    .replace(ALEF_FORMS, 'ا')
    .replace(COMBINING_MARKS, '')
    .replace(IGNORED, '');
}

/**
 * Text as the search index and the pickers compare it: folded, with single spaces. "ʿAlī"
 * becomes "ali" and "Abū Bakr al-Ṣiddīq" becomes "abu bakr al-siddiq".
 */
export function normalizeSearchText(value: string): string {
  return foldSearchText(value).replace(/\s+/gu, ' ').trim();
}
