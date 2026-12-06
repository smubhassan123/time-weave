import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { foldSearchText } from '@/shared/helpers';

import { STARTER_HADITH_COLLECTIONS } from './hadith-collections';
import {
  ayahRangeProblem,
  comparePassageReferences,
  findSameReference,
  formatReference,
  parseReference,
  readingReference,
  referencesOverlap,
  passageReferenceSchema,
} from './passage-reference';
import type { PassageReference } from './passage-reference';
import { QURAN_SURAHS, surahOf } from './quran-surahs';

const collections = STARTER_HADITH_COLLECTIONS;

const quran = (surah: number, firstAyah: number, lastAyah = firstAyah): PassageReference => ({
  kind: 'quran',
  surah,
  firstAyah,
  lastAyah,
});
const hadith = (collectionKey: string, number: number): PassageReference => ({
  kind: 'hadith',
  collectionKey,
  number,
});

const validQuran = fc.integer({ min: 1, max: 114 }).chain((surah) => {
  const count = surahOf(surah)?.ayahCount ?? 1;
  return fc
    .integer({ min: 1, max: count })
    .chain((first) =>
      fc.integer({ min: first, max: count }).map((last) => quran(surah, first, last)),
    );
});
const validHadith = fc.record({
  kind: fc.constant('hadith' as const),
  collectionKey: fc.constantFrom(...collections.map((collection) => collection.key)),
  number: fc.integer({ min: 1, max: 99999 }),
});

describe('formatting a reference', () => {
  it('writes one ayah, a run of ayahs, and a hadith as the author would', () => {
    expect(formatReference(quran(33, 9), collections)).toBe('33:9');
    expect(formatReference(quran(33, 9, 10), collections)).toBe('33:9-10');
    expect(formatReference(hadith('bukhari', 3041), collections)).toBe('Bukhari 3041');
    expect(formatReference(hadith('ahmad', 7), collections)).toBe('Musnad Ahmad 7');
  });

  it('writes the key of a collection it has no name for', () => {
    expect(formatReference(hadith('daraqutni', 12), collections)).toBe('daraqutni 12');
  });
});

describe('parsing a reference', () => {
  it.each([
    ['33:9', quran(33, 9)],
    ['33:9-10', quran(33, 9, 10)],
    [' 33 : 9 – 10 ', quran(33, 9, 10)],
    ['1:1-7', quran(1, 1, 7)],
    ['Bukhari 3041', hadith('bukhari', 3041)],
    ['bukhari 3041', hadith('bukhari', 3041)],
    ['Abu Dawud 12', hadith('abu-dawud', 12)],
    ['abu-dawud 12', hadith('abu-dawud', 12)],
    ["Nasa'i 5", hadith('nasai', 5)],
    ['Nasai 5', hadith('nasai', 5)],
    ['Musnad Ahmad 7', hadith('ahmad', 7)],
    ['ahmad 7', hadith('ahmad', 7)],
  ])('reads %j', (text, expected) => {
    expect(parseReference(text, collections)).toEqual(expected);
  });

  it.each([
    '',
    '33',
    '33:',
    ':9',
    '33:9-',
    '33:0',
    '0:1',
    '33:10-9',
    '33:70-74',
    '115:1',
    '2:287',
    'Bukhari',
    'Bukhari 0',
    'Bukhari -3',
    'Nobody 12',
    'Bukhari 3041 3042',
    'Bukhari 99999999999',
  ])('refuses %j', (text) => {
    expect(parseReference(text, collections)).toBeNull();
  });

  it('reads a collection the author added, by its name or key', () => {
    const added = [...collections, { key: 'daraqutni', nameEn: 'Daraqutni' }];
    expect(parseReference('Daraqutni 12', added)).toEqual(hadith('daraqutni', 12));
    expect(parseReference('Daraqutni 12', collections)).toBeNull();
  });

  it('round-trips every reference the schema accepts', () => {
    fc.assert(
      fc.property(fc.oneof(validQuran, validHadith), (reference) => {
        expect(passageReferenceSchema.safeParse(reference).success).toBe(true);
        expect(parseReference(formatReference(reference, collections), collections)).toEqual(
          reference,
        );
      }),
    );
  });
});

describe('checking an ayah range', () => {
  it('accepts the whole surah and refuses a range past its end', () => {
    expect(ayahRangeProblem(33, 1, 73)).toBeNull();
    expect(ayahRangeProblem(33, 73, 73)).toBeNull();
    expect(ayahRangeProblem(33, 70, 74)).toBe('past_the_end');
    expect(ayahRangeProblem(1, 1, 8)).toBe('past_the_end');
    expect(ayahRangeProblem(2, 1, 286)).toBeNull();
  });

  it('refuses a backwards range and a surah that does not exist', () => {
    expect(ayahRangeProblem(33, 10, 9)).toBe('backwards');
    expect(ayahRangeProblem(0, 1, 1)).toBe('no_such_surah');
    expect(ayahRangeProblem(115, 1, 1)).toBe('no_such_surah');
  });

  it('is what the schema checks, so the last ayah of every surah is accepted and the next is not', () => {
    for (const surah of QURAN_SURAHS) {
      const last = quran(surah.number, surah.ayahCount, surah.ayahCount);
      expect(passageReferenceSchema.safeParse(last).success).toBe(true);
      expect(
        passageReferenceSchema.safeParse({ ...last, lastAyah: surah.ayahCount + 1 }).success,
      ).toBe(false);
    }
  });

  it('refuses an unknown key, an extra key, and a Quran reference with hadith fields', () => {
    expect(passageReferenceSchema.safeParse({ kind: 'sira', number: 1 }).success).toBe(false);
    expect(passageReferenceSchema.safeParse({ ...hadith('bukhari', 1), surah: 1 }).success).toBe(
      false,
    );
    expect(
      passageReferenceSchema.safeParse({ ...quran(1, 1), collectionKey: 'bukhari' }).success,
    ).toBe(false);
    expect(passageReferenceSchema.safeParse(hadith('Bukhari', 1)).success).toBe(false);
    expect(passageReferenceSchema.safeParse(hadith('bukhari', 0)).success).toBe(false);
  });
});

describe('the surahs', () => {
  it('are the 114 of the Quran, in order, with 6,236 ayahs', () => {
    expect(QURAN_SURAHS.map((surah) => surah.number)).toEqual(
      Array.from({ length: 114 }, (_, index) => index + 1),
    );
    expect(QURAN_SURAHS.reduce((sum, surah) => sum + surah.ayahCount, 0)).toBe(6236);
  });

  it("are 86 Meccan and 28 Medinan, as Tanzil's metadata classes them", () => {
    const count = (place: string) =>
      QURAN_SURAHS.filter((surah) => surah.revelation === place).length;
    expect(count('meccan')).toBe(86);
    expect(count('medinan')).toBe(28);
  });

  it('know a few well-known lengths and names', () => {
    expect(surahOf(1)).toMatchObject({ nameEn: 'Al-Fatihah', nameAr: 'الفاتحة', ayahCount: 7 });
    expect(surahOf(2)).toMatchObject({ nameEn: 'Al-Baqarah', ayahCount: 286 });
    expect(surahOf(33)).toMatchObject({ nameEn: 'Al-Ahzab', ayahCount: 73, revelation: 'medinan' });
    expect(surahOf(114)).toMatchObject({ nameEn: 'An-Nas', ayahCount: 6 });
    expect(surahOf(0)).toBeUndefined();
    expect(surahOf(115)).toBeUndefined();
  });

  it('have a reading name that is the plain name with its marks, ʿ and ʾ not apostrophes', () => {
    /** Letters only: the article, hyphens, ʿ ʾ and diacritics do not count. */
    const letters = (name: string) =>
      foldSearchText(name)
        .replace(/^(al|an|ar|as|ash|at|az|ad|adh)-/, '')
        .replaceAll(/[^a-z]/g, '');
    // Surah 3 is the one name the plain form spells differently ("Ali 'Imran").
    const differing = QURAN_SURAHS.filter(
      (surah) => letters(surah.readingName) !== letters(surah.nameEn),
    ).map((surah) => surah.number);
    expect(differing).toEqual([3]);
    expect(QURAN_SURAHS.filter((surah) => surah.readingName.includes("'"))).toEqual([]);
    expect(surahOf(3)?.readingName).toBe('Āl ʿImrān');
    expect(surahOf(8)?.readingName).toBe('al-Anfāl');
  });

  it('have names in Arabic script and in Latin letters', () => {
    for (const surah of QURAN_SURAHS) {
      expect(surah.nameAr).toMatch(/^[\p{Script=Arabic} ]+$/u);
      expect(surah.nameEn).toMatch(/^[A-Za-z' -]+$/);
    }
  });
});

const MIGRATIONS = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));

/** The `insert into public.<table> (...) values` rows of every migration, read as text. */
function seededRows(table: string): { columns: string; rows: string[][] }[] {
  const sql = readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => readFileSync(`${MIGRATIONS}${file}`, 'utf8'))
    .join('\n');
  const inserts = [
    ...sql.matchAll(
      new RegExp(`insert into public\\.${table} \\(([^)]*)\\) values([\\s\\S]*?);`, 'g'),
    ),
  ];
  return inserts.map(([, columns, values]) => ({
    columns: (columns ?? '').replace(/\s/g, ''),
    rows: [...(values ?? '').matchAll(/\(((?:'(?:[^']|'')*'|[^()'])*)\)/g)].map(([, row]) =>
      [...(row ?? '').matchAll(/'((?:[^']|'')*)'|(\d+)/g)].map(
        ([, text, number]) => text?.replaceAll("''", "'") ?? number ?? '',
      ),
    ),
  }));
}

describe('the migration that seeds the reference tables', () => {
  it('holds the surahs of this file, in order', () => {
    const [seed, ...others] = seededRows('quran_surahs');
    expect(others).toEqual([]);
    expect(seed?.columns).toBe('number,name_ar,name_en,ayah_count,revelation');
    expect(seed?.rows).toEqual(
      QURAN_SURAHS.map((surah) => [
        String(surah.number),
        surah.nameAr,
        surah.nameEn,
        String(surah.ayahCount),
        surah.revelation,
      ]),
    );
  });

  it('holds the starter hadith collections of this file, in order', () => {
    const [seed, ...others] = seededRows('hadith_collections');
    expect(others).toEqual([]);
    expect(seed?.columns).toBe('key,name_en,name_ar');
    expect(seed?.rows).toEqual(
      STARTER_HADITH_COLLECTIONS.map((collection) => [
        collection.key,
        collection.nameEn,
        collection.nameAr,
      ]),
    );
  });
});

describe('a reference as a reader sees it', () => {
  it('names the surah after a Quran verse or run, and the collection before a hadith', () => {
    expect(readingReference(quran(8, 9), collections)).toBe('Qurʾān 8:9 · al-Anfāl');
    expect(readingReference(quran(8, 1, 4), collections)).toBe('Qurʾān 8:1-4 · al-Anfāl');
    expect(readingReference(quran(3, 59), collections)).toBe('Qurʾān 3:59 · Āl ʿImrān');
    expect(readingReference(hadith('bukhari', 3992), collections)).toBe('Bukhārī 3992');
    expect(readingReference(hadith('abu-dawud', 5), collections)).toBe('Abū Dāwūd 5');
  });

  it('keeps the name an author gave a collection of their own, and the key of an unlisted one', () => {
    const own = [{ key: 'riyad', nameEn: 'Riyāḍ al-Ṣāliḥīn' }];
    expect(readingReference(hadith('riyad', 1), own)).toBe('Riyāḍ al-Ṣāliḥīn 1');
    expect(readingReference(hadith('riyad', 1), [])).toBe('riyad 1');
  });

  it('leaves the text an author types back unchanged', () => {
    expect(formatReference(quran(8, 9), collections)).toBe('8:9');
    expect(formatReference(hadith('bukhari', 3992), collections)).toBe('Bukhari 3992');
  });
});

describe('the order passages are found in', () => {
  const sorted = (references: PassageReference[]) =>
    [...references]
      .sort(comparePassageReferences)
      .map((reference) => formatReference(reference, collections));

  it('puts the Quran first, by surah, then first ayah, then last ayah', () => {
    expect(
      sorted([hadith('bukhari', 1), quran(33, 9, 10), quran(8, 9), quran(8, 1, 4), quran(33, 9)]),
    ).toEqual(['8:1-4', '8:9', '33:9', '33:9-10', 'Bukhari 1']);
  });

  it('puts hadith by collection, then number (not as text)', () => {
    expect(
      sorted([
        hadith('muslim', 2),
        hadith('bukhari', 10),
        hadith('bukhari', 9),
        hadith('abu-dawud', 5),
      ]),
    ).toEqual(['Abu Dawud 5', 'Bukhari 9', 'Bukhari 10', 'Muslim 2']);
  });

  it('is a total order that never contradicts itself', () => {
    const reference = fc.oneof(
      fc.record({
        kind: fc.constant('quran' as const),
        surah: fc.integer({ min: 1, max: 114 }),
        firstAyah: fc.integer({ min: 1, max: 5 }),
        lastAyah: fc.integer({ min: 1, max: 5 }),
      }),
      fc.record({
        kind: fc.constant('hadith' as const),
        collectionKey: fc.constantFrom('bukhari', 'muslim'),
        number: fc.integer({ min: 1, max: 5 }),
      }),
    );
    fc.assert(
      fc.property(reference, reference, (a, b) => {
        expect(
          Math.sign(comparePassageReferences(a, b)) + Math.sign(comparePassageReferences(b, a)),
        ).toBe(0);
      }),
    );
  });
});

describe('a reference that is already here (M54)', () => {
  it('flags the same hadith, and not another number or another book', () => {
    expect(referencesOverlap(hadith('bukhari', 3041), hadith('bukhari', 3041))).toBe(true);
    expect(referencesOverlap(hadith('bukhari', 3041), hadith('bukhari', 3042))).toBe(false);
    expect(referencesOverlap(hadith('bukhari', 3041), hadith('muslim', 3041))).toBe(false);
  });

  it('flags ayahs that share an ayah of the same surah: equal, inside, and crossing', () => {
    expect(referencesOverlap(quran(33, 9, 10), quran(33, 9, 10))).toBe(true);
    expect(referencesOverlap(quran(33, 9), quran(33, 9, 10))).toBe(true);
    expect(referencesOverlap(quran(33, 9, 10), quran(33, 10, 12))).toBe(true);
    expect(referencesOverlap(quran(33, 9, 10), quran(33, 11, 12))).toBe(false);
    expect(referencesOverlap(quran(33, 9, 10), quran(34, 9, 10))).toBe(false);
  });

  it('never mixes the Quran with hadith', () => {
    expect(referencesOverlap(quran(1, 1), hadith('bukhari', 1))).toBe(false);
    expect(referencesOverlap(hadith('bukhari', 1), quran(1, 1))).toBe(false);
  });

  it('is symmetric', () => {
    fc.assert(
      fc.property(validQuran, validQuran, (a, b) => {
        expect(referencesOverlap(a, b)).toBe(referencesOverlap(b, a));
      }),
    );
  });

  it('lists the other passages with that reference, never the one being edited', () => {
    const here = [
      { id: 'a', reference: quran(33, 9, 10) },
      { id: 'b', reference: quran(33, 10) },
      { id: 'c', reference: quran(33, 20) },
      { id: 'd', reference: hadith('bukhari', 3041) },
    ];
    expect(findSameReference(quran(33, 9, 10), here, null).map((p) => p.id)).toEqual(['a', 'b']);
    expect(findSameReference(quran(33, 9, 10), here, 'a').map((p) => p.id)).toEqual(['b']);
    expect(findSameReference(hadith('muslim', 1), here, null)).toEqual([]);
  });
});
