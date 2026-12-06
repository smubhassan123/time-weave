/** A letter that stands alone: not a modifier letter (ʿ ʾ), a mark, a digit or punctuation. */
const BASE_LETTER = /^[\p{Lu}\p{Ll}\p{Lt}\p{Lo}]$/u;

/**
 * The first letter of a name in upper case, skipping everything before it that is not a letter
 * of its own: the transliteration marks ʿ and ʾ, apostrophes, hyphens and spaces. "ʿUmayr" gives
 * "U" and "al-ʿAbbās" gives "A". An Arabic name gives its first Arabic letter. `''` when there
 * is no letter at all.
 */
export function initialOf(name: string): string {
  const letter = Array.from(name.normalize('NFC')).find((char) => BASE_LETTER.test(char));
  return letter === undefined ? '' : letter.toLocaleUpperCase();
}
