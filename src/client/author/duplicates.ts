import { compareText, normalizeSearchText } from '@/shared/helpers';
import type { EntityListItem, EntityType, SimilarEntityCandidate } from '@/shared/model';

/**
 * Possible duplicates by similar names (plan 7.1). The author is only told; merging is always
 * an explicit action of their own.
 */

/** Two names are similar when at least this share of their words are the same. */
export const SIMILARITY_THRESHOLD = 0.5;

/** At most this many suggestions are shown. */
const MAX_SUGGESTIONS = 3;

/**
 * The name forms that identify one entity. A lineage (nasab), an affiliation (nisba), and a
 * given name (ism) are shared by many people, so they are left out: two Qurashīs are not
 * duplicates.
 */
const IDENTIFYING_FORMS = ['english', 'transliteration', 'arabic', 'kunya', 'laqab'] as const;

export interface NamedEntity {
  readonly displayName: string;
  readonly aliases: readonly string[];
  readonly names: Readonly<Record<string, unknown>>;
}

/** The normalized forms of a name that identify its entity ("Abū Bakr" is "abu bakr"). */
export function identifyingForms(entity: NamedEntity): string[] {
  const forms = [entity.displayName, ...entity.aliases];
  for (const key of IDENTIFYING_FORMS) {
    const value = entity.names[key];
    if (typeof value === 'string') {
      forms.push(value);
    }
  }
  return [...new Set(forms.map(normalizeSearchText).filter((form) => form !== ''))];
}

const wordsOf = (form: string): Set<string> => new Set(form.split(' '));

/** The share of words two forms have in common, from 0 to 1. */
function sharedWords(a: string, b: string): number {
  if (a === b) {
    return 1;
  }
  const first = wordsOf(a);
  const second = wordsOf(b);
  const common = [...first].filter((word) => second.has(word)).length;
  return common / (first.size + second.size - common);
}

/** How alike two sets of normalized forms are: the best match among all of them. */
export function bestSimilarity(a: readonly string[], b: readonly string[]): number {
  return Math.max(0, ...a.flatMap((form) => b.map((other) => sharedWords(form, other))));
}

/** How alike two entities' names are: the best match among all their forms. */
export function nameSimilarity(a: NamedEntity, b: NamedEntity): number {
  return bestSimilarity(identifyingForms(a), identifyingForms(b));
}

/** What `mostAlike` ranks: something found by a name, with how alike it is. */
export interface Scored<T> {
  readonly item: T;
  readonly score: number;
  /** The name shown for it, which breaks a tie in score. */
  readonly name: string;
}

/** The items alike enough to be mentioned, most alike first, and at most a few of them. */
export function mostAlike<T>(scored: readonly Scored<T>[]): T[] {
  return scored
    .filter(({ score }) => score >= SIMILARITY_THRESHOLD)
    .sort((a, b) => b.score - a.score || compareText(a.name, b.name))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ item }) => item);
}

export type SimilarEntity = Pick<EntityListItem, 'id' | 'displayName' | 'readiness'>;

/**
 * The other entities of the same type whose names look like this one's, most alike first. An
 * entity is never its own duplicate (`candidates` may include it).
 */
export function findPossibleDuplicates(
  entity: NamedEntity & { readonly id?: string; readonly entityType: EntityType },
  candidates: readonly SimilarEntityCandidate[],
): SimilarEntity[] {
  return mostAlike(
    candidates
      .filter((other) => other.id !== entity.id && other.entityType === entity.entityType)
      .map((other) => ({
        item: { id: other.id, displayName: other.displayName, readiness: other.readiness },
        score: nameSimilarity(entity, other),
        name: other.displayName,
      })),
  );
}
