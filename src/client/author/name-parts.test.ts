import { describe, expect, it } from 'vitest';

import { entityNamesV1Schema } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import {
  emptyNameValues,
  nameFieldsOf,
  nameValuesOf,
  namesPayload,
  validateNameParts,
} from './name-parts';
import type { NameValues } from './name-parts';

const text = strings.author.entity.editor.names.errors;

const ABU_BAKR: NameValues = {
  ism: 'ʿAbd Allāh',
  nasab: 'ibn ʿUthmān ibn ʿĀmir',
  kunya: 'Abū Bakr',
  laqab: 'al-Ṣiddīq',
  nisba: 'al-Taymī al-Qurashī',
  transliteration: 'Abū Bakr al-Ṣiddīq',
  arabic: 'أبو بكر الصديق',
  english: 'Abu Bakr',
};

const person = (patch: Partial<NameValues>): NameValues => ({ ...ABU_BAKR, ...patch });

describe('name parts of each entity type', () => {
  it('give a person the five Arabic name parts and everyone the common ones', () => {
    expect(nameFieldsOf('person')).toEqual([
      'ism',
      'nasab',
      'kunya',
      'laqab',
      'nisba',
      'transliteration',
      'arabic',
      'english',
    ]);
    expect(nameFieldsOf('polity')).toEqual(['transliteration', 'arabic', 'english']);
    expect(nameFieldsOf('group')).toEqual(['transliteration', 'arabic', 'english']);
  });
});

describe('namesPayload', () => {
  it('keeps the filled parts, trimmed, and leaves the blank ones out', () => {
    const payload = namesPayload(
      person({ ism: '  ʿAbd Allāh ', nasab: '   ', laqab: '', english: ' Abu Bakr ' }),
      'person',
    );
    expect(payload).toEqual({
      version: 1,
      ism: 'ʿAbd Allāh',
      kunya: 'Abū Bakr',
      nisba: 'al-Taymī al-Qurashī',
      transliteration: 'Abū Bakr al-Ṣiddīq',
      arabic: 'أبو بكر الصديق',
      english: 'Abu Bakr',
    });
    expect(entityNamesV1Schema.safeParse(payload).success).toBe(true);
  });

  it('leaves the person-only parts out of a polity or group', () => {
    expect(namesPayload(person({}), 'polity')).toEqual({
      version: 1,
      transliteration: 'Abū Bakr al-Ṣiddīq',
      arabic: 'أبو بكر الصديق',
      english: 'Abu Bakr',
    });
  });

  it('round-trips through the stored names', () => {
    expect(nameValuesOf(namesPayload(ABU_BAKR, 'person'))).toEqual(ABU_BAKR);
    expect(nameValuesOf({ version: 1, english: 'Quraysh' })).toEqual({
      ...emptyNameValues(),
      english: 'Quraysh',
    });
  });
});

describe('validateNameParts', () => {
  it('accepts the Abu Bakr example, and a polity with only a common name', () => {
    expect(validateNameParts(ABU_BAKR, 'person')).toEqual({});
    expect(validateNameParts({ ...emptyNameValues(), english: 'Quraysh' }, 'group')).toEqual({});
  });

  it('asks for the name readers see when it is blank', () => {
    expect(validateNameParts(person({ english: '   ' }), 'person')).toEqual({
      english: text.required,
    });
    expect(validateNameParts(emptyNameValues(), 'polity')).toEqual({ english: text.required });
  });

  it.each([
    ['ism', 'ʿAbd Allāh ﷺ'],
    ['kunya', 'Abū Bakr (ra)'],
    ['english', 'Abu Bakr, may God be pleased with him'],
    ['transliteration', 'Abū Bakr رضي الله عنه'],
  ] as const)('tells the author to leave an honorific out of the %s', (field, value) => {
    expect(validateNameParts(person({ [field]: value }), 'person')).toEqual({
      [field]: text.honorific,
    });
  });

  it('asks for Arabic script in the Arabic name', () => {
    expect(validateNameParts(person({ arabic: 'Abu Bakr' }), 'person')).toEqual({
      arabic: text.notArabic,
    });
  });

  it('reports each part with a problem once, and only the parts with a problem', () => {
    expect(
      validateNameParts(person({ arabic: 'Abu Bakr', english: '', ism: 'ʿAbd Allāh ﷺ' }), 'person'),
    ).toEqual({ arabic: text.notArabic, english: text.required, ism: text.honorific });
  });

  it('ignores a person-only part on a polity', () => {
    expect(
      validateNameParts({ ...emptyNameValues(), english: 'Quraysh', ism: 'x ﷺ' }, 'polity'),
    ).toEqual({});
  });
});
