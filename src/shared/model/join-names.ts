import { fillTemplate } from '@/shared/helpers';

/** The words that join a list of names: `join` has `{from}` and `{to}`, `more` has `{names}` and `{count}`. */
export interface NameListWords {
  readonly join: string;
  readonly more: string;
}

/**
 * Names in one line, at most `limit` of them: "A → B → C", and "A → B → C and 2 more" when there
 * are others. An empty list gives `null`. The words come from `src/shared/strings`.
 */
export function joinNames(
  names: readonly string[],
  limit: number,
  words: NameListWords,
): string | null {
  if (names.length === 0) {
    return null;
  }
  const joined = names.slice(0, limit).reduce((from, to) => fillTemplate(words.join, { from, to }));
  const count = names.length - limit;
  return count > 0 ? fillTemplate(words.more, { names: joined, count }) : joined;
}
