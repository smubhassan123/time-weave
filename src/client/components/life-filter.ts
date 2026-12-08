import { searchWords, startsEveryWord } from '@/shared/editor';

/** How many rows of the page of all lives show before the reader asks for more. */
export const LIVES_PER_PAGE = 60;

/** What the filter looks through: the name, the Arabic name, and the other names of a life. */
export interface FilterableLife {
  readonly name: string;
  readonly arabic: string | undefined;
  readonly aliases: readonly string[];
}

/**
 * The rows to show for a tab of lives. With no query, the first `revealed` of them; with one, every
 * life that has a name where each word of the query starts a word (as search matches), however
 * many are revealed. `total` is how many lives the query leaves, to know whether more can be revealed.
 */
export function visibleLives<L extends FilterableLife>(
  lives: readonly L[],
  query: string,
  revealed: number,
): { readonly shown: readonly L[]; readonly total: number } {
  const words = searchWords(query);
  if (words.length === 0) {
    return { shown: lives.slice(0, revealed), total: lives.length };
  }
  const matches = lives.filter(({ name, arabic, aliases }) =>
    startsEveryWord(words, [name, arabic ?? '', ...aliases]),
  );
  return { shown: matches, total: matches.length };
}
