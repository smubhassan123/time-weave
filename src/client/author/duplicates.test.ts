import { describe, expect, it } from 'vitest';

import type { EntityType, SimilarEntityCandidate } from '@/shared/model';

import { findPossibleDuplicates, identifyingForms, nameSimilarity } from './duplicates';

let counter = 0;
function candidate(
  displayName: string,
  names: Record<string, string> = {},
  options: {
    entityType?: EntityType;
    aliases?: string[];
    readiness?: 'ready' | 'draft';
  } = {},
): SimilarEntityCandidate {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    entityType: options.entityType ?? 'person',
    readiness: options.readiness ?? 'ready',
    displayName,
    aliases: options.aliases ?? [],
    names: { version: 1, english: displayName, ...names },
    summary: null,
    honorificKey: null,
    imageryPolicy: 'default',
  };
}

const ABU_BAKR = candidate('Abu Bakr', {
  ism: 'ʿAbd Allāh',
  nasab: 'ibn ʿUthmān ibn ʿĀmir',
  kunya: 'Abū Bakr',
  laqab: 'al-Ṣiddīq',
  nisba: 'al-Taymī al-Qurashī',
  arabic: 'أبو بكر',
});

const typed = (
  displayName: string,
  names: Record<string, string> = {},
  aliases: string[] = [],
) => ({
  entityType: 'person' as const,
  displayName,
  aliases,
  names: { version: 1, english: displayName, ...names },
});

describe('identifyingForms', () => {
  it('normalizes the display name, aliases, and identifying parts, once each', () => {
    expect(identifyingForms({ ...ABU_BAKR, aliases: ['al-ʿAtīq', 'Abū Bakr'] })).toEqual([
      'abu bakr',
      'al-atiq',
      'ابو بكر',
      'al-siddiq',
    ]);
  });

  it('leaves out lineage, affiliation, and given name, which relatives share', () => {
    const forms = identifyingForms(ABU_BAKR);
    expect(forms.join(' ')).not.toMatch(/abd allah|uthman|taymi|qurashi/);
  });
});

describe('nameSimilarity', () => {
  it('is 1 for the same name written with or without diacritics', () => {
    expect(nameSimilarity(typed('Abū Bakr'), typed('Abu Bakr'))).toBe(1);
    expect(nameSimilarity(typed('ʿAlī'), typed('Ali'))).toBe(1);
  });

  it('is the share of words two names have in common', () => {
    expect(nameSimilarity(typed('Abu Bakr'), typed('Abu Bakr al-Siddiq'))).toBeCloseTo(2 / 3);
    expect(nameSimilarity(typed('Abu Bakr'), typed('Abu Hurayra'))).toBeCloseTo(1 / 3);
    expect(nameSimilarity(typed('Abu Bakr'), typed('Khalid ibn al-Walid'))).toBe(0);
  });

  it('compares every form, so a laqab or alias can match', () => {
    expect(
      nameSimilarity(
        typed('Abu Bakr'),
        typed('The Truthful', { laqab: 'al-Ṣiddīq' }, ['Abu Bakr']),
      ),
    ).toBe(1);
    expect(nameSimilarity(typed('Atiq', {}, ['al-Ṣiddīq']), ABU_BAKR)).toBe(1);
  });
});

describe('findPossibleDuplicates', () => {
  const others = [
    ABU_BAKR,
    candidate('Abu Hurayra'),
    candidate('Abu Bakr ibn Abi Dawud', {}, { readiness: 'draft' }),
    candidate('Umar ibn al-Khattab'),
    candidate('Abu Bakr', {}, { entityType: 'group' }),
  ];

  it('suggests the people whose names are similar, most alike first', () => {
    const found = findPossibleDuplicates(typed('Abū Bakr al-Ṣiddīq'), others);
    expect(found.map((other) => other.displayName)).toEqual(['Abu Bakr']);
  });

  it('suggests a similar name found in another form, with its state', () => {
    const found = findPossibleDuplicates(typed('Abu Bakr ibn Abi Dawud al-Sijistani'), others);
    expect(found).toEqual([
      expect.objectContaining({ displayName: 'Abu Bakr ibn Abi Dawud', readiness: 'draft' }),
    ]);
  });

  it('never suggests the entity itself, and only entities of the same type', () => {
    const self = { ...typed('Abu Bakr'), id: ABU_BAKR.id };
    expect(findPossibleDuplicates(self, others).map((other) => other.id)).toEqual([]);
    expect(findPossibleDuplicates(typed('Abu Bakr'), others).map((other) => other.id)).toEqual([
      ABU_BAKR.id,
    ]);
  });

  it('suggests nothing for a different name, an empty name, or an empty workspace', () => {
    expect(findPossibleDuplicates(typed('Khadija bint Khuwaylid'), others)).toEqual([]);
    expect(findPossibleDuplicates(typed(''), others)).toEqual([]);
    expect(findPossibleDuplicates(typed('Abu Bakr'), [])).toEqual([]);
  });

  it('suggests at most three', () => {
    const many = Array.from({ length: 6 }, () => candidate('Abu Bakr'));
    expect(findPossibleDuplicates(typed('Abu Bakr'), many)).toHaveLength(3);
  });
});
