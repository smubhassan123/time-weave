/**
 * Whether `text` starts with `query` or has a word that does, where words are split at spaces
 * and hyphens ("siddiq" starts a word of "al-siddiq"). Both are expected to be normalized the
 * same way, for example with `normalizeSearchText`.
 */
export function startsWord(text: string, query: string): boolean {
  return text.startsWith(query) || text.includes(` ${query}`) || text.includes(`-${query}`);
}
