/**
 * The hadith collections every workspace starts with: the six books, Muwatta, and Musnad
 * Ahmad (M52). The English name is also how a reference reads ("Bukhari 3041"). The author can
 * add more rows to `hadith_collections`; a reference to one of them is read and written with
 * the rows the workspace has. This list is the one copy of the starter rows: the migration
 * that seeds the table repeats it, and a test holds the two together.
 */

export interface HadithCollection {
  /** A lowercase key, such as `abu-dawud`. */
  readonly key: string;
  readonly nameEn: string;
  /** Null for a collection the author added without one. */
  readonly nameAr: string | null;
}

/** A starter row also has the form a reader sees; it is not in the migration's seed. */
interface StarterHadithCollection extends HadithCollection {
  readonly readingName: string;
}

export const STARTER_HADITH_COLLECTIONS = [
  { key: 'bukhari', nameEn: 'Bukhari', nameAr: 'صحيح البخاري', readingName: 'Bukhārī' },
  { key: 'muslim', nameEn: 'Muslim', nameAr: 'صحيح مسلم', readingName: 'Muslim' },
  { key: 'abu-dawud', nameEn: 'Abu Dawud', nameAr: 'سنن أبي داود', readingName: 'Abū Dāwūd' },
  { key: 'tirmidhi', nameEn: 'Tirmidhi', nameAr: 'جامع الترمذي', readingName: 'Tirmidhī' },
  { key: 'nasai', nameEn: "Nasa'i", nameAr: 'سنن النسائي', readingName: 'Nasāʾī' },
  { key: 'ibn-majah', nameEn: 'Ibn Majah', nameAr: 'سنن ابن ماجه', readingName: 'Ibn Mājah' },
  { key: 'muwatta', nameEn: 'Muwatta', nameAr: 'موطأ مالك', readingName: 'Muwaṭṭaʾ' },
  { key: 'ahmad', nameEn: 'Musnad Ahmad', nameAr: 'مسند أحمد', readingName: 'Musnad Aḥmad' },
] as const satisfies readonly StarterHadithCollection[];

/**
 * The name a reader sees for a collection: the scholarly spelling for a starter ("Bukhārī"),
 * else the name the author gave it.
 */
export function collectionReadingName(
  collection: Pick<HadithCollection, 'key' | 'nameEn'>,
): string {
  const starter: StarterHadithCollection | undefined = STARTER_HADITH_COLLECTIONS.find(
    ({ key }) => key === collection.key,
  );
  return starter?.readingName ?? collection.nameEn;
}
