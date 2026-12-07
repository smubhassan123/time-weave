import { compareText, normalizeSearchText, startsWord } from '@/shared/helpers';
import { matchLevelSchema } from '@/shared/model';
import type { MatchLevel } from '@/shared/model';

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
export const MATCH_LEVELS = matchLevelSchema.options;
export type { MatchLevel };

export interface RankedDocument<D extends SearchDocument> {
  readonly document: D;
  readonly level: MatchLevel;
  /** Whether the query starts a word of the label itself, not only of another name or alias. */
  readonly inLabel: boolean;
}

/** How many results a group of the search page lists. */
export const RESULTS_PER_GROUP = 8;

/** Null when the document does not answer the query: every word must start a word of its names or its text. */
function rankOf<D extends SearchDocument>(
  document: D,
  query: string,
  words: readonly string[],
): RankedDocument<D> | null {
  if (
    !words.every(
      (word) => startsWord(document.nameSearch, word) || startsWord(document.bodySearch, word),
    )
  ) {
    return null;
  }
  const label = normalizeSearchText(document.label);
  const inLabel = startsWord(label, query);
  if (label === query) {
    return { document, level: 'label', inLabel };
  }
  if (inLabel || startsWord(document.nameSearch, query)) {
    return { document, level: 'name-word', inLabel };
  }
  const level = words.every((word) => startsWord(document.nameSearch, word)) ? 'name' : 'text';
  return { document, level, inLabel };
}

/** Better first: the level, then a match in the label over one found only in another name. */
function compareRanks(a: Pick<RankedDocument<SearchDocument>, 'level' | 'inLabel'>, b: typeof a) {
  return (
    MATCH_LEVELS.indexOf(a.level) - MATCH_LEVELS.indexOf(b.level) ||
    Number(b.inLabel) - Number(a.inLabel)
  );
}

/**
 * The documents that answer the query, in groups (lives, events, places, reading paths, passages), each
 * ordered by what matched (the label itself, then a word of a name, then a name, then only the
 * text), a match in the label before one in another name, and then by label, and cut at `RESULTS_PER_GROUP`. A group with no answer is empty.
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
      : documents.flatMap((document) => rankOf(document, normalized, words) ?? []);
  const inGroup = (group: SearchGroup) =>
    ranked
      .filter(({ document }) => document.type === group)
      .sort(
        (a, b) =>
          compareRanks(a, b) ||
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

type Ranked<D extends SearchDocument> = Record<SearchGroup, readonly RankedDocument<D>[]>;

/** Whether a result matched a name (its label or another), as a best match must. */
const isNameLevel = (level: MatchLevel) => level !== 'text';

/**
 * The result that matches best whatever its kind (plan 6.7): the first of each group, compared by
 * level, then a match in the label over one through an alias, then the order of the groups. A
 * match in the text alone is never the best, so `null` when every group's first is one.
 */
export function bestMatch<D extends SearchDocument>(
  groups: Ranked<D>,
): { readonly group: SearchGroup; readonly id: string } | null {
  const firsts = SEARCH_GROUPS.flatMap((group) => {
    const [first] = groups[group];
    return first !== undefined && isNameLevel(first.level) ? [{ group, first }] : [];
  });
  // The sort is stable, so equal ranks keep the order of the groups.
  const [best] = firsts.sort((a, b) => compareRanks(a.first, b.first));
  return best === undefined ? null : { group: best.group, id: best.first.document.id };
}

/**
 * The groups that have answers, in the order the page lists them: those whose best is a name match
 * first, then those with only text matches, each in the fixed order of `SEARCH_GROUPS`.
 */
export function groupOrder<D extends SearchDocument>(groups: Ranked<D>): SearchGroup[] {
  const answered = SEARCH_GROUPS.filter((group) => groups[group].length > 0);
  const named = (group: SearchGroup) => {
    const [first] = groups[group];
    return first !== undefined && isNameLevel(first.level);
  };
  return [...answered.filter(named), ...answered.filter((group) => !named(group))];
}
