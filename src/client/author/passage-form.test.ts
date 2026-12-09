import { describe, expect, it } from 'vitest';

import type { PassageEditorData } from '@/shared/model';
import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import {
  formOfPassage,
  newPassageForm,
  referenceOfForm,
  referenceProblems,
  validatePassageForm,
  versionOfPassageForm,
  withNoteDraft,
} from './passage-form';
import type { PassageForm } from './passage-form';

const verse = (patch: Partial<PassageForm> = {}): PassageForm => ({
  ...newPassageForm(),
  surah: '33',
  firstAyah: '9',
  lastAyah: '10',
  arabic: 'يا أيها الذين آمنوا',
  translation: 'O you who believe',
  ...patch,
});

const saved: PassageEditorData = {
  id: '00000000-0000-4000-8000-0000000000d1',
  readiness: 'ready',
  pin: null,
  revision: 2,
  version: {
    reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 9 },
    arabic: 'يا أيها الذين آمنوا',
    transliteration: 'ya ayyuha',
    translation: 'O you who believe',
    sourceId: null,
    note: null,
    eraKey: null,
  },
  links: [],
  noteDraft: null,
};

describe('the reference picker', () => {
  it('refuses an ayah past the end of the surah, naming how long the surah is', () => {
    // Al-Ahzab has 73 ayahs.
    expect(referenceProblems(verse({ firstAyah: '70', lastAyah: '74' }))).toEqual({
      lastAyah: 'The surah has only 73 ayahs.',
    });
    expect(referenceProblems(verse({ firstAyah: '74', lastAyah: '' }))).toEqual({
      firstAyah: 'The surah has only 73 ayahs.',
    });
    expect(referenceProblems(verse({ firstAyah: '73', lastAyah: '73' }))).toEqual({});
    expect(referenceOfForm(verse({ firstAyah: '70', lastAyah: '74' }))).toBeNull();
    expect(validatePassageForm(verse({ firstAyah: '70', lastAyah: '74' }), 0)).toMatchObject({
      lastAyah: 'The surah has only 73 ayahs.',
    });
  });

  it('refuses a range that runs backwards, a surah that does not exist, and numbers that are not numbers', () => {
    expect(referenceProblems(verse({ firstAyah: '10', lastAyah: '9' }))).toEqual({
      lastAyah: 'The last ayah is before the first.',
    });
    expect(referenceProblems(verse({ surah: '115' }))).toEqual({ surah: 'Choose a surah.' });
    expect(referenceProblems(verse({ surah: '' }))).toEqual({ surah: 'Choose a surah.' });
    expect(referenceProblems(verse({ firstAyah: '0' })).firstAyah).toBeDefined();
    expect(referenceProblems(verse({ firstAyah: '1.5' })).firstAyah).toBeDefined();
    expect(referenceProblems(verse({ firstAyah: '9', lastAyah: 'x' })).lastAyah).toBeDefined();
  });

  it('reads one ayah when the last is left empty, and a run otherwise', () => {
    expect(referenceOfForm(verse({ firstAyah: '9', lastAyah: '' }))).toEqual({
      kind: 'quran',
      surah: 33,
      firstAyah: 9,
      lastAyah: 9,
    });
    expect(referenceOfForm(verse())).toEqual({
      kind: 'quran',
      surah: 33,
      firstAyah: 9,
      lastAyah: 10,
    });
  });

  it('asks a hadith for a collection and a whole number', () => {
    const hadith = { ...newPassageForm('hadith'), arabic: 'x', translation: 'y' };
    expect(referenceProblems(hadith)).toEqual({
      collection: 'Choose a collection.',
      number: 'Enter the number, a whole number from 1.',
    });
    expect(referenceProblems({ ...hadith, collectionKey: 'bukhari', number: '3041' })).toEqual({});
    expect(
      referenceProblems({ ...hadith, collectionKey: 'bukhari', number: '30.4' }).number,
    ).toBeDefined();
    expect(referenceOfForm({ ...hadith, collectionKey: 'bukhari', number: '3041' })).toEqual({
      kind: 'hadith',
      collectionKey: 'bukhari',
      number: 3041,
    });
  });
});

describe('validating a passage', () => {
  it('needs the Arabic and the meaning, and accepts a complete passage', () => {
    expect(validatePassageForm(verse(), 0)).toEqual({});
    expect(validatePassageForm(verse({ arabic: '  ', translation: '' }), 0)).toEqual({
      arabic: 'Enter the Arabic text.',
      translation: 'Enter the meaning in your own words.',
    });
  });

  it('refuses an era for a passage that is linked to events (links or an era, not both)', () => {
    expect(validatePassageForm(verse({ eraKey: 'meccan-phase' }), 0)).toEqual({});
    expect(validatePassageForm(verse({ eraKey: '' }), 2)).toEqual({});
    expect(validatePassageForm(verse({ eraKey: 'meccan-phase' }), 1).placement).toBeDefined();
  });
});

describe('the version a form stands for', () => {
  it('trims, and makes what is blank none', () => {
    expect(
      versionOfPassageForm(
        verse({ arabic: ' نص ', transliteration: ' ', sourceId: '', eraKey: '' }),
      ),
    ).toEqual({
      reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
      arabic: 'نص',
      transliteration: null,
      translation: 'O you who believe',
      sourceId: null,
      note: null,
      eraKey: null,
    });
  });

  it('keeps no transliteration for a hadith, whatever was typed before the kind changed', () => {
    const hadith = versionOfPassageForm({
      ...newPassageForm('hadith'),
      collectionKey: 'bukhari',
      number: '3041',
      arabic: 'x',
      translation: 'y',
      transliteration: 'left over',
    });
    expect(hadith.transliteration).toBeNull();
  });

  it('is the form of a stored passage and back, with an ayah run or a single ayah', () => {
    const form = formOfPassage(saved);
    expect(form).toMatchObject({ kind: 'quran', surah: '33', firstAyah: '9', lastAyah: '' });
    expect(versionOfPassageForm(form)).toEqual(saved.version);
    const run = formOfPassage({
      ...saved,
      version: {
        ...saved.version,
        reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
      },
    });
    expect(run.lastAyah).toBe('10');
  });

  it('takes the note the author last left over the saved one', () => {
    const note = {
      schemaVersion: RICH_TEXT_SCHEMA_VERSION as 2,
      doc: {
        type: 'doc' as const,
        content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text: 'x' }] }],
      },
    };
    expect(withNoteDraft(formOfPassage(saved), saved).note).toBeNull();
    expect(
      withNoteDraft(formOfPassage(saved), { ...saved, noteDraft: { ...note, baseRevision: 2 } })
        .note,
    ).toEqual(note);
  });
});
