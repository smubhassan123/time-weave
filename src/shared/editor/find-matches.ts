import { foldSearchText, normalizeSearchText, startsWord, wordStarts } from '@/shared/helpers';

/**
 * Where a search query matches a text (plan 10.10), with the index's own normalization, so
 * "Ali" matches "ʿAlī" in a snippet and in the article alike. The caller sees ranges in the
 * original string, never in a normalized copy.
 */

/** A stretch of the original text, `start` to `end` as for `String.slice`. */
export interface MatchRange {
  readonly start: number;
  readonly end: number;
}

/** A piece of a snippet: plain text, or text a query matched. */
export interface Segment {
  readonly text: string;
  readonly match: boolean;
}

const LETTER = /[\p{L}\p{N}]/u;

/**
 * The words of a query as the index compares them: normalized, and split at everything that is
 * not a letter, a digit, or a hyphen. A word is only letters, so it is safe to put in a filter.
 */
export function searchWords(query: string): string[] {
  return normalizeSearchText(query)
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((word) => LETTER.test(word));
}

/**
 * Whether every word of a query (from `searchWords`) starts a word of the texts, the names of
 * one row to filter, compared as the index does. No words match everything.
 */
export function startsEveryWord(words: readonly string[], texts: readonly string[]): boolean {
  const text = normalizeSearchText(texts.join(' '));
  return words.every((word) => startsWord(text, word));
}

/**
 * Every place a word of the query starts a word of the text, in order, without overlaps. A
 * leading ʿ or ʾ is part of the match, and so is a mark that follows its letter.
 */
export function findMatches(text: string, query: string): MatchRange[] {
  const words = searchWords(query);
  if (words.length === 0) {
    return [];
  }
  // The text folded one character at a time, with where each folded unit came from.
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let ignoredAt: number | undefined;
  let offset = 0;
  for (const char of text) {
    const next = offset + char.length;
    const piece = /\s/u.test(char) ? ' ' : foldSearchText(char);
    if (piece === '') {
      if (/\p{M}/u.test(char) && ends.length > 0) {
        ends[ends.length - 1] = next;
      } else {
        ignoredAt ??= offset;
      }
    } else {
      starts.push(
        ...Array<number>(piece.length).fill(piece === ' ' ? offset : (ignoredAt ?? offset)),
      );
      ends.push(...Array<number>(piece.length).fill(next));
      folded += piece;
      ignoredAt = undefined;
    }
    offset = next;
  }

  const found: MatchRange[] = [];
  for (const word of words) {
    for (const at of wordStarts(folded, word)) {
      const start = starts[at];
      const end = ends[at + word.length - 1];
      if (start !== undefined && end !== undefined) {
        found.push({ start, end });
      }
    }
  }
  return found
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .reduce<MatchRange[]>((merged, range) => {
      const last = merged[merged.length - 1];
      if (last !== undefined && range.start <= last.end) {
        merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, range.end) };
      } else {
        merged.push(range);
      }
      return merged;
    }, []);
}

/** How much of the text a snippet shows, and how much of it comes before the first match. */
const SNIPPET_LENGTH = 160;
const SNIPPET_LEAD = 50;

/**
 * A short stretch of the original text around its first match, cut at spaces, in pieces that
 * say which part matched. Text with no match gives its beginning. A cut end is marked with "…".
 */
export function snippetOf(text: string, ranges: readonly MatchRange[]): Segment[] {
  const first = ranges[0];
  let from = Math.max(0, (first?.start ?? 0) - SNIPPET_LEAD);
  if (from > 0) {
    const space = text.indexOf(' ', from);
    from = space !== -1 && space < (first?.start ?? 0) ? space + 1 : from;
  }
  let to = Math.min(text.length, from + SNIPPET_LENGTH);
  if (to < text.length) {
    const space = text.lastIndexOf(' ', to);
    const shown = ranges.filter((range) => range.start < to);
    const lastShown = shown[shown.length - 1]?.end ?? from;
    to = space > Math.max(from, lastShown) ? space : Math.max(to, lastShown);
  }
  const segments: Segment[] = from > 0 ? [{ text: '…', match: false }] : [];
  let at = from;
  for (const range of ranges.filter(
    (candidate) => candidate.start >= from && candidate.start < to,
  )) {
    if (range.start > at) {
      segments.push({ text: text.slice(at, range.start), match: false });
    }
    segments.push({ text: text.slice(range.start, range.end), match: true });
    at = range.end;
  }
  if (at < to) {
    segments.push({ text: text.slice(at, to), match: false });
  }
  return to < text.length ? [...segments, { text: '…', match: false }] : segments;
}
