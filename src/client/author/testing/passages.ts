import type {
  PassageEditorData,
  PassageEditorOptions,
  PassageOption,
  EventListItem,
} from '@/shared/model';

/** The passages of the tests: a verse linked to an event, a hadith, and a verse placed in a phase. */
export const PASSAGE_ID = '00000000-0000-4000-8000-0000000000a1';
export const HADITH_ID = '00000000-0000-4000-8000-0000000000a2';
export const PLACED_ID = '00000000-0000-4000-8000-0000000000a3';
export const TRENCH_ID = '00000000-0000-4000-8000-0000000000d1';
export const BADR_ID = '00000000-0000-4000-8000-0000000000d2';

const event = (id: string, title: string): EventListItem => ({
  id,
  title,
  titleAr: null,
  kind: 'duration',
  displayClass: 'event',
  readiness: 'ready',
  lifespanOf: null,
  participantIds: [],
});

export const COLLECTIONS = [
  { key: 'bukhari', nameEn: 'Bukhari', nameAr: null },
  { key: 'muslim', nameEn: 'Muslim', nameAr: null },
];

/** 33:9-10, linked to the Trench. */
export const verse: PassageOption = {
  id: PASSAGE_ID,
  reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
  arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
  translation: 'Remember the favour of God upon you.',
  eraKey: null,
  readiness: 'ready',
  links: [{ eventId: TRENCH_ID, relation: 'revealed_during' }],
};

/** Bukhari 3041, linked to nothing. */
export const hadith: PassageOption = {
  id: HADITH_ID,
  reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 },
  arabic: 'حَدَّثَنَا',
  translation: 'It was narrated to us.',
  eraKey: null,
  readiness: 'draft',
  links: [],
};

/** 96:1-5, placed in the Meccan phase. */
export const placed: PassageOption = {
  id: PLACED_ID,
  reference: { kind: 'quran', surah: 96, firstAyah: 1, lastAyah: 5 },
  arabic: 'اقْرَأْ',
  translation: 'Read.',
  eraKey: 'meccan-phase',
  readiness: 'ready',
  links: [],
};

export function passageOptions(patch: Partial<PassageEditorOptions> = {}): PassageEditorOptions {
  return {
    entities: [],
    events: [event(TRENCH_ID, 'The Battle of the Trench'), event(BADR_ID, 'The Battle of Badr')],
    sources: [{ id: '00000000-0000-4000-8000-0000000000b1', title: 'Sahih al-Bukhari' }],
    catalog: { passages: [verse, hadith, placed], collections: COLLECTIONS },
    ...patch,
  };
}

/** The saved verse (33:9-10) with its link. */
export function savedPassage(patch: Partial<PassageEditorData> = {}): PassageEditorData {
  return {
    id: PASSAGE_ID,
    readiness: 'draft',
    pin: null,
    revision: 2,
    version: {
      reference: verse.reference,
      arabic: verse.arabic,
      transliteration: 'Ya ayyuha',
      translation: verse.translation,
      sourceId: null,
      note: null,
      eraKey: null,
    },
    links: verse.links,
    noteDraft: null,
    ...patch,
  };
}
