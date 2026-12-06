import { compareText, normalizeSearchText, startsWord } from '@/shared/helpers';

import { searchWords } from './find-matches';

/**
 * Which search documents answer a query, and in what order (plan 6.7, 11.2). A document is what
 * the release stores for one item: its label, and its names and its text as the index
 * normalizes them. The database narrows the rows with the same words (`searchWords`), and this
 * ranks what it found, so the order does not depend on the database.
 */

export const SEARCH_GROUPS = ['entity', 'event', 'place', 'reading_path', 'passage'] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export interface SearchDocument {
  readonly type: SearchGroup;
  readonly id: string;
  readonly label: string;
  /** Normalized names, aliases, and titles. */
  readonly nameSearch: string;
  /** Normalized text, with the names of the people it mentions. */
  readonly bodySearch: string;
}

/** What a result matched, best first: the label itself, a word of a name, a name, only the text. */
export const MATCH_LEVELS = ['label', 'name-word', 'name', 'text'] as const;
export type MatchLevel = (typeof MATCH_LEVELS)[number];

export interface RankedDocument<D extends SearchDocument> {
  readonly document: D;
  readonly level: MatchLevel;
}

/** How many results a group of the search page lists. */
export const RESULTS_PER_GROUP = 8;

/** Null when the document does not answer the query: every word must start a word of its names or its text. */
function levelOf(
  document: SearchDocument,
  query: string,
  words: readonly string[],
): MatchLevel | null {
  if (
    !words.every(
      (word) => startsWord(document.nameSearch, word) || startsWord(document.bodySearch, word),
    )
  ) {
    return null;
  }
  const label = normalizeSearchText(document.label);
  if (label === query) {
    return 'label';
  }
  if (startsWord(label, query) || startsWord(document.nameSearch, query)) {
    return 'name-word';
  }
  return words.every((word) => startsWord(document.nameSearch, word)) ? 'name' : 'text';
}

/**
 * The documents that answer the query, in groups (lives, events, places, reading paths, passages), each
 * ordered by what matched (the label itself, then a word of a name, then a name, then only the
 * text) and then by label, and cut at `RESULTS_PER_GROUP`. A group with no answer is empty.
 */
export function rankSearchDocuments<D extends SearchDocument>(
  documents: readonly D[],
  query: string,
): Record<SearchGroup, RankedDocument<D>[]> {
  const normalized = normalizeSearchText(query);
  const words = searchWords(query);
  const ranked =
    words.length === 0
      ? []
      : documents.flatMap((document) => {
          const level = levelOf(document, normalized, words);
          return level === null ? [] : [{ document, level }];
        });
  const inGroup = (group: SearchGroup) =>
    ranked
      .filter(({ document }) => document.type === group)
      .sort(
        (a, b) =>
          MATCH_LEVELS.indexOf(a.level) - MATCH_LEVELS.indexOf(b.level) ||
          compareText(a.document.label, b.document.label) ||
          compareText(a.document.id, b.document.id),
      )
      .slice(0, RESULTS_PER_GROUP);
  return {
    entity: inGroup('entity'),
    event: inGroup('event'),
    place: inGroup('place'),
    reading_path: inGroup('reading_path'),
    passage: inGroup('passage'),
  };
}
