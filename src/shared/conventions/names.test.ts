import { describe, expect, it } from 'vitest';

import { entityNamesV1Schema, nameTexts } from './names';

const ABU_BAKR = {
  version: 1,
  ism: 'ʿAbd Allāh',
  nasab: 'ibn ʿUthmān ibn ʿĀmir',
  kunya: 'Abū Bakr',
  laqab: 'al-Ṣiddīq',
  nisba: 'al-Taymī al-Qurashī',
  arabic: 'أبو بكر الصديق',
  transliteration: 'Abū Bakr al-Ṣiddīq',
  english: 'Abu Bakr',
};

const accepts = (input: unknown) => entityNamesV1Schema.safeParse(input).success;

describe('entity names schema', () => {
  it('accepts the Abu Bakr example', () => {
    expect(entityNamesV1Schema.parse(ABU_BAKR)).toEqual(ABU_BAKR);
  });

  it('accepts a polity with only the common name parts', () => {
    expect(
      accepts({ version: 1, english: 'Quraysh', arabic: 'قريش', transliteration: 'Quraysh' }),
    ).toBe(true);
    expect(accepts({ version: 1, english: 'Umayyad Caliphate' })).toBe(true);
  });

  it.each([
    ['a missing version', { ...ABU_BAKR, version: undefined }],
    ['a wrong version', { ...ABU_BAKR, version: 2 }],
    ['an unknown key', { ...ABU_BAKR, honorific: 'companion' }],
    ['a missing english form', { ...ABU_BAKR, english: undefined }],
    ['a blank english form', { ...ABU_BAKR, english: '   ' }],
    ['a blank optional part', { ...ABU_BAKR, kunya: '' }],
    ['an arabic form in Latin letters', { ...ABU_BAKR, arabic: 'Abu Bakr al-Siddiq' }],
    ['a non-string part', { ...ABU_BAKR, ism: 7 }],
    ['not an object', 'Abu Bakr'],
  ])('rejects %s', (_label, input) => {
    expect(accepts(input)).toBe(false);
  });

  const HONORIFICS = [
    'ﷺ',
    '(pbuh)',
    '(PBUH)',
    'رضي الله عنه',
    'peace be upon him',
    'Peace Be Upon Him',
  ];

  describe.each([
    'english',
    'ism',
    'nasab',
    'kunya',
    'laqab',
    'nisba',
    'arabic',
    'transliteration',
  ])('the %s field', (field) => {
    it.each(HONORIFICS)('rejects the honorific %s', (honorific) => {
      const result = entityNamesV1Schema.safeParse({
        ...ABU_BAKR,
        [field]: `Abu Bakr ${honorific}`,
      });
      expect(result.success).toBe(false);
    });
  });

  it('says why an honorific is rejected', () => {
    const result = entityNamesV1Schema.safeParse({ ...ABU_BAKR, english: 'Muhammad ﷺ' });
    expect(result.error?.issues[0]?.message).toMatch(/never contain an honorific/);
    expect(result.error?.issues[0]?.path).toEqual(['english']);
  });
});

describe('nameTexts', () => {
  it('reads every text form of an entity name once', () => {
    expect(nameTexts('Abu Bakr', ['Atiq', 'Abu Bakr'], { version: 1, arabic: 'أبو بكر' })).toEqual([
      'Abu Bakr',
      'Atiq',
      'أبو بكر',
    ]);
  });
});
