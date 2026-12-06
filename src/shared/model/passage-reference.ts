import { z } from 'zod';

import { compareText, normalizeSearchText } from '@/shared/helpers';

import { collectionReadingName } from './hadith-collections';
import type { HadithCollection } from './hadith-collections';
import { surahOf } from './quran-surahs';

/**
 * Where a passage comes from (M52): a Quran verse or run of verses (surah, first and last
 * ayah) or a hadith (collection and number). One module reads and writes the text form
 * ("33:9-10", "Bukhari 3041") and checks an ayah range against the surah's length, so the
 * editor, the import, and the edit service agree.
 */

export const passageKindSchema = z.enum(['quran', 'hadith']);
export type PassageKind = z.infer<typeof passageKindSchema>;

/** Why a run of ayahs is not one: the surah does not exist, the range is backwards, or it passes the surah's end. */
export type AyahRangeProblem = 'no_such_surah' | 'backwards' | 'past_the_end';

export function ayahRangeProblem(
  surah: number,
  firstAyah: number,
  lastAyah: number,
): AyahRangeProblem | null {
  const found = surahOf(surah);
  if (found === undefined) {
    return 'no_such_surah';
  }
  if (lastAyah < firstAyah) {
    return 'backwards';
  }
  return lastAyah > found.ayahCount ? 'past_the_end' : null;
}

const RANGE_MESSAGES = {
  no_such_surah: 'There is no such surah',
  backwards: 'The last ayah is before the first',
  past_the_end: 'The range runs past the end of the surah',
} as const satisfies Record<AyahRangeProblem, string>;

const quranReferenceSchema = z
  .strictObject({
    kind: z.literal('quran'),
    surah: z.int().min(1),
    firstAyah: z.int().min(1),
    lastAyah: z.int().min(1),
  })
  .superRefine((reference, context) => {
    const problem = ayahRangeProblem(reference.surah, reference.firstAyah, reference.lastAyah);
    if (problem !== null) {
      context.addIssue({
        code: 'custom',
        message: RANGE_MESSAGES[problem],
        path: [problem === 'no_such_surah' ? 'surah' : 'lastAyah'],
      });
    }
  });

/** The largest hadith number the database's `integer` holds. */
const MAX_HADITH_NUMBER = 2_147_483_647;

/** The key of a row of `hadith_collections`: lowercase words joined by hyphens. */
export const collectionKeySchema = z.string().regex(/^[a-z]+(-[a-z]+)*$/);

const hadithReferenceSchema = z.strictObject({
  kind: z.literal('hadith'),
  /** A row of `hadith_collections`; the edit service checks it exists. */
  collectionKey: collectionKeySchema,
  number: z.int().min(1).max(MAX_HADITH_NUMBER),
});

export const passageReferenceSchema = z.discriminatedUnion('kind', [
  quranReferenceSchema,
  hadithReferenceSchema,
]);
export type PassageReference = z.infer<typeof passageReferenceSchema>;

/** The rows of `hadith_collections` a reference is read and written with. */
export type CollectionNames = readonly Pick<HadithCollection, 'key' | 'nameEn'>[];

/** "33:9" for one ayah, "33:9-10" for a run. A collection that is not listed reads as its key. */
export function formatReference(reference: PassageReference, collections: CollectionNames): string {
  if (reference.kind === 'quran') {
    const { surah, firstAyah, lastAyah } = reference;
    return lastAyah === firstAyah
      ? `${String(surah)}:${String(firstAyah)}`
      : `${String(surah)}:${String(firstAyah)}-${String(lastAyah)}`;
  }
  const name =
    collections.find((collection) => collection.key === reference.collectionKey)?.nameEn ??
    reference.collectionKey;
  return `${name} ${String(reference.number)}`;
}

/** The collections with the names a reader sees ("Bukhārī"); `formatReference` writes them. */
export const readingCollections = (collections: CollectionNames): CollectionNames =>
  collections.map((collection) => ({
    key: collection.key,
    nameEn: collectionReadingName(collection),
  }));

/**
 * A reference as a reader sees it: "Qurʾān 8:9 · al-Anfāl" with the surah's name, and "Bukhārī
 * 3992" with the collection's. Where the reference is written for the author to type back, use
 * `formatReference`.
 */
export function readingReference(
  reference: PassageReference,
  collections: CollectionNames,
): string {
  if (reference.kind === 'hadith') {
    return formatReference(reference, readingCollections(collections));
  }
  const surah = surahOf(reference.surah);
  const verses = `Qurʾān ${formatReference(reference, collections)}`;
  return surah === undefined ? verses : `${verses} · ${surah.readingName}`;
}

/**
 * The order a reader finds passages in: the Quran before hadith; the Quran by surah, then first
 * ayah, then last ayah; hadith by collection, then number.
 */
export function comparePassageReferences(a: PassageReference, b: PassageReference): number {
  if (a.kind === 'quran' && b.kind === 'quran') {
    return a.surah - b.surah || a.firstAyah - b.firstAyah || a.lastAyah - b.lastAyah;
  }
  if (a.kind === 'hadith' && b.kind === 'hadith') {
    return compareText(a.collectionKey, b.collectionKey) || a.number - b.number;
  }
  return a.kind === 'quran' ? -1 : 1;
}

/**
 * Whether two references are the same text: the same hadith (collection and number), or Quran
 * ayahs of one surah that share at least one ayah ("33:9" is inside "33:9-10"). A Quran
 * reference is never a hadith.
 */
export function referencesOverlap(a: PassageReference, b: PassageReference): boolean {
  if (a.kind === 'quran' && b.kind === 'quran') {
    return a.surah === b.surah && a.firstAyah <= b.lastAyah && b.firstAyah <= a.lastAyah;
  }
  return (
    a.kind === 'hadith' &&
    b.kind === 'hadith' &&
    a.collectionKey === b.collectionKey &&
    a.number === b.number
  );
}

/**
 * The passages that already hold this reference ("Is this already here?", M54): the ones that
 * overlap it, other than the passage being edited. The author is warned, never stopped.
 */
export function findSameReference<
  T extends { readonly id: string; readonly reference: PassageReference },
>(reference: PassageReference, passages: readonly T[], exceptId: string | null): T[] {
  return passages.filter(
    (passage) => passage.id !== exceptId && referencesOverlap(passage.reference, reference),
  );
}

const QURAN_TEXT = /^(\d{1,3})\s*:\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/;
const HADITH_TEXT = /^(.+?)\s+(\d{1,10})$/;

/** A collection's name as it is compared: "Nasa'i", "Nasai" and "nasai" are one name. */
const compact = (name: string): string => normalizeSearchText(name).replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Reads "33:9", "33:9-10", or a collection and a number ("Bukhari 3041", by its English name or
 * its key, in any case). Answers `null` for text that is not a reference, and for an ayah range
 * that is not in the Quran, so what it returns is a reference the schema accepts.
 */
export function parseReference(
  text: string,
  collections: CollectionNames,
): PassageReference | null {
  const trimmed = text.trim();
  const quran = QURAN_TEXT.exec(trimmed);
  if (quran !== null) {
    const [, surah, first, last] = quran;
    const firstAyah = Number(first);
    const found = passageReferenceSchema.safeParse({
      kind: 'quran',
      surah: Number(surah),
      firstAyah,
      lastAyah: last === undefined ? firstAyah : Number(last),
    });
    return found.success ? found.data : null;
  }
  const hadith = HADITH_TEXT.exec(trimmed);
  if (hadith === null) {
    return null;
  }
  const [, name, number] = hadith;
  const wanted = compact(name ?? '');
  const collection = collections.find(
    (candidate) => compact(candidate.key) === wanted || compact(candidate.nameEn) === wanted,
  );
  if (collection === undefined) {
    return null;
  }
  const found = passageReferenceSchema.safeParse({
    kind: 'hadith',
    collectionKey: collection.key,
    number: Number(number),
  });
  return found.success ? found.data : null;
}
