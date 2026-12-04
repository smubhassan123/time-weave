const LETTER = /[\p{L}\p{N}]/u;

/**
 * Where `word` starts a word of `text`: it is at the beginning or follows anything that is not
 * a letter or a digit (a space, a hyphen, a bracket, a comma), so "siddiq" starts a word of
 * "al-siddiq" and "ali" starts one of "(ali," but not of "khalid". Both are expected to be
 * normalized the same way, for example with `normalizeSearchText`. This is the one definition
 * of a word start, for ranking, matching, and highlighting alike.
 */
export function wordStarts(text: string, word: string): number[] {
  const starts: number[] = [];
  for (let at = word === '' ? -1 : text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    const before = text[at - 1];
    if (before === undefined || !LETTER.test(before)) {
      starts.push(at);
    }
  }
  return starts;
}

/** Whether `text` starts with `query` or has a word that does (`wordStarts`). */
export function startsWord(text: string, query: string): boolean {
  return query === '' || wordStarts(text, query).length > 0;
}
