import { normalizeSearchText } from '@/shared/helpers';

/**
 * The editor's name matching (plan 7.9): the people picker and the "Make this a mention" hint.
 * Both compare text as the search index does (`normalizeSearchText`), so typing "siddiq" finds
 * Abu Bakr through "al-Ṣiddīq". The caller says which texts name each entity; the module does
 * not know where names are kept.
 */

/** Something a mention can point at, with every text that names it, in any script. */
export interface MentionTarget {
  readonly id: string;
  readonly forms: readonly string[];
}

export interface MentionIndex<T extends MentionTarget> {
  readonly entries: readonly { readonly target: T; readonly forms: readonly string[] }[];
  /** The longest name, in words: how far the hint looks for one. */
  readonly maxWords: number;
  /** Each name long enough for the hint, with the ids of the targets it names. */
  readonly owners: ReadonlyMap<string, ReadonlySet<string>>;
}

/** A name shorter than this is too common to be offered as a mention of plain text. */
const MIN_HINT_LENGTH = 3;

/** Words are split at spaces and hyphens, so "siddiq" starts a word of "al-siddiq". */
const wordCount = (form: string): number => form.split(/[\s-]+/u).length;

export function createMentionIndex<T extends MentionTarget>(
  targets: readonly T[],
): MentionIndex<T> {
  const entries = targets.map((target) => ({
    target,
    forms: [...new Set(target.forms.map(normalizeSearchText).filter((form) => form !== ''))],
  }));
  const maxWords = Math.max(1, ...entries.flatMap((entry) => entry.forms.map(wordCount)));
  const owners = new Map<string, Set<string>>();
  for (const { target, forms } of entries) {
    for (const form of forms.filter((name) => name.length >= MIN_HINT_LENGTH)) {
      owners.set(form, (owners.get(form) ?? new Set()).add(target.id));
    }
  }
  return { entries, maxWords, owners };
}

/** 3 a name that is the query, 2 one that starts with it, 1 one with a word that starts with it. */
function score(forms: readonly string[], query: string): number {
  let best = 0;
  for (const form of forms) {
    if (form === query) {
      return 3;
    }
    if (form.startsWith(query)) {
      best = Math.max(best, 2);
    } else if (form.includes(` ${query}`) || form.includes(`-${query}`)) {
      best = Math.max(best, 1);
    }
  }
  return best;
}

/**
 * The targets a typed query finds: every one with a name form that starts with it or has a word
 * that does, best match first and otherwise in the order given. An empty query finds the first
 * `limit` targets.
 */
export function matchMentions<T extends MentionTarget>(
  index: MentionIndex<T>,
  query: string,
  limit = 8,
): T[] {
  const wanted = normalizeSearchText(query);
  const found = index.entries.map((entry) => ({
    target: entry.target,
    score: wanted === '' ? 1 : score(entry.forms, wanted),
  }));
  return found
    .filter((entry) => entry.score > 0)
    .map((entry, position) => ({ ...entry, position }))
    .sort((a, b) => b.score - a.score || a.position - b.position)
    .slice(0, limit)
    .map((entry) => entry.target);
}

/** Plain text that is exactly the name of one known target: where the hint is shown. */
export interface PossibleMention {
  readonly from: number;
  readonly to: number;
  readonly id: string;
}

/** What a word of text is, for finding names: anything but spaces and punctuation around it. */
const WORD = /[^\s.,;:!?()[\]{}"“”«»]+/gu;

/**
 * The places in a text that read exactly as the name of one target ("Make this a mention").
 * A name two targets share is left out: the author chooses between them in the picker. Longer
 * names win over shorter ones that start the same way. Offsets are into `text`.
 */
export function findPossibleMentions<T extends MentionTarget>(
  index: MentionIndex<T>,
  text: string,
): PossibleMention[] {
  const { owners } = index;
  const words = [...text.matchAll(WORD)].map((word) => ({
    start: word.index,
    end: word.index + word[0].length,
  }));
  const found: PossibleMention[] = [];
  let at = 0;
  while (at < words.length) {
    let matched = 0;
    for (
      let count = Math.min(index.maxWords, words.length - at);
      count >= 1 && matched === 0;
      count--
    ) {
      const first = words[at];
      const last = words[at + count - 1];
      if (first === undefined || last === undefined) {
        continue;
      }
      const ids = owners.get(normalizeSearchText(text.slice(first.start, last.end)));
      const [only] = ids ?? [];
      if (ids?.size === 1 && only !== undefined) {
        found.push({ from: first.start, to: last.end, id: only });
        matched = count;
      }
    }
    at += Math.max(1, matched);
  }
  return found;
}
