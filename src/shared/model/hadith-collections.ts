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

export const STARTER_HADITH_COLLECTIONS = [
  { key: 'bukhari', nameEn: 'Bukhari', nameAr: 'صحيح البخاري' },
  { key: 'muslim', nameEn: 'Muslim', nameAr: 'صحيح مسلم' },
  { key: 'abu-dawud', nameEn: 'Abu Dawud', nameAr: 'سنن أبي داود' },
  { key: 'tirmidhi', nameEn: 'Tirmidhi', nameAr: 'جامع الترمذي' },
  { key: 'nasai', nameEn: "Nasa'i", nameAr: 'سنن النسائي' },
  { key: 'ibn-majah', nameEn: 'Ibn Majah', nameAr: 'سنن ابن ماجه' },
  { key: 'muwatta', nameEn: 'Muwatta', nameAr: 'موطأ مالك' },
  { key: 'ahmad', nameEn: 'Musnad Ahmad', nameAr: 'مسند أحمد' },
] as const satisfies readonly HadithCollection[];
