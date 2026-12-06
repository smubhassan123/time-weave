import { describe, expect, it } from 'vitest';

import {
  collectionParamSchema,
  hadithResponseSchema,
  passageEntrySchema,
  passageResponseSchema,
  quranResponseSchema,
  surahParamSchema,
  surahResponseSchema,
} from './public-passages';
import { QURAN_SURAHS } from './quran-surahs';
import type { QuranSurah } from './quran-surahs';

const ID = '00000000-0000-4000-8000-000000000001';
const bounds = { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false };
const event = {
  id: ID,
  title: 'The Battle of Badr',
  kind: 'momentary',
  displayClass: 'event',
  timing: {
    start: bounds,
    end: bounds,
    status: 'bounded',
    basis: 'source',
    explanationId: null,
  },
} as const;
const entry = {
  id: ID,
  slug: 'anfal-9',
  kind: 'quran',
  reference: { kind: 'quran', surah: 8, firstAyah: 9, lastAyah: 9 },
  referenceText: '8:9',
  arabic: 'x',
  transliteration: null,
  translation: 'When you sought help',
  events: [{ relation: 'revealed_during', note: null, event }],
  era: null,
} as const;

/** A surah as the public API words it: the name a reader sees is its `nameEn`. */
const summary = (surah: QuranSurah) => ({
  number: surah.number,
  nameAr: surah.nameAr,
  nameEn: surah.readingName,
  ayahCount: surah.ayahCount,
  revelation: surah.revelation,
});

describe('the Quran and hadith responses', () => {
  it('parse what the service builds, and refuse a field they do not name', () => {
    expect(passageEntrySchema.parse(entry)).toEqual(entry);
    expect(passageEntrySchema.safeParse({ ...entry, displayDate: '624 CE' }).success).toBe(false);
    const detail = {
      release: 1,
      passage: { ...entry, source: null, noteHtml: null, noteSources: [] },
    };
    expect(passageResponseSchema.parse(detail)).toEqual(detail);
    const anfal = QURAN_SURAHS.find((candidate) => candidate.number === 8);
    if (anfal === undefined) {
      throw new Error('surah 8 is missing');
    }
    const surah = { ...summary(anfal), passageCount: 1 };
    expect(surahResponseSchema.parse({ release: 1, surah, passages: [entry] }).surah.number).toBe(
      8,
    );
    const hadith = {
      release: 1,
      collection: { key: 'bukhari', nameEn: 'Bukhari', nameAr: null },
      passages: [],
    };
    expect(hadithResponseSchema.parse(hadith)).toEqual(hadith);
  });

  it('give a passage placed in an era the era and no events', () => {
    const era = { key: 'meccan-phase', name: 'Meccan phase', event: null };
    expect(passageEntrySchema.parse({ ...entry, events: [], era }).era).toEqual(era);
    expect(
      passageEntrySchema.safeParse({ ...entry, era: { ...era, key: 'rashidun-era' } }).success,
    ).toBe(false);
  });

  it('list exactly the 114 surahs', () => {
    const surahs = QURAN_SURAHS.map((surah) => ({ ...summary(surah), passageCount: 0 }));
    expect(quranResponseSchema.safeParse({ release: 1, surahs }).success).toBe(true);
    expect(quranResponseSchema.safeParse({ release: 1, surahs: surahs.slice(1) }).success).toBe(
      false,
    );
  });

  it('read a surah number as digits, and a collection as its key', () => {
    expect(surahParamSchema.parse('8')).toBe(8);
    expect(surahParamSchema.parse('114')).toBe(114);
    for (const bad of ['', 'eight', '1.5', '-1', '1000']) {
      expect(surahParamSchema.safeParse(bad).success, bad).toBe(false);
    }
    expect(collectionParamSchema.parse('abu-dawud')).toBe('abu-dawud');
    for (const bad of ['Bukhari', 'abu_dawud', '-x', '']) {
      expect(collectionParamSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});
