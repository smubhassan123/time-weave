import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from '@/shared/helpers';

import { RESULTS_PER_GROUP, rankSearchDocuments } from './search-rank';
import type { SearchDocument } from './search-rank';

const doc = (
  type: SearchDocument['type'],
  id: string,
  label: string,
  names: readonly string[] = [label],
  body = '',
): SearchDocument => ({
  type,
  id,
  label,
  nameSearch: normalizeSearchText(names.join(' ')),
  bodySearch: normalizeSearchText(body),
});

const ids = (documents: readonly SearchDocument[], query: string) => {
  const groups = rankSearchDocuments(documents, query);
  return {
    entity: groups.entity.map(({ document }) => document.id),
    event: groups.event.map(({ document }) => document.id),
    place: groups.place.map(({ document }) => document.id),
    reading_path: groups.reading_path.map(({ document }) => document.id),
  };
};

const documents = [
  doc('entity', 'abu-bakr', 'Abu Bakr', ['Abu Bakr', 'Abū Bakr', 'al-Ṣiddīq', 'أبو بكر']),
  doc('entity', 'aisha', 'ʿĀʾishah', ['ʿĀʾishah', 'bint al-Ṣiddīq']),
  doc('entity', 'ali', 'ʿAlī', ['ʿAlī', 'ʿAlī ibn Abī Ṭālib']),
  doc('entity', 'khalid', 'Khālid', ['Khālid']),
  doc(
    'event',
    'night-journey',
    'The Night Journey',
    ['The Night Journey'],
    'Where he earned the name al-Ṣiddīq',
  ),
  doc('event', 'badr', 'Battle of Badr', ['Battle of Badr'], 'ʿAlī carried the banner'),
  doc('place', 'mecca', 'Mecca', ['Mecca', 'مكة']),
  doc(
    'reading_path',
    'caliphs',
    'The four caliphs',
    ['The four caliphs'],
    'Begins with Abu Bakr al-Ṣiddīq',
  ),
];

describe('ranking the search documents', () => {
  it('groups the answers into lives, events, places, and reading paths', () => {
    expect(ids(documents, 'siddiq')).toEqual({
      entity: ['abu-bakr', 'aisha'],
      event: ['night-journey'],
      place: [],
      reading_path: ['caliphs'],
    });
  });

  it('puts the label itself first, then a word of a name, then a name, then only the text', () => {
    const found = [
      doc('event', 'e-text', 'Zeta', ['Zeta'], 'Abu told of Siddiq'),
      doc('event', 'e-name', 'Alpha', ['Alpha', 'Siddiq', 'Abu']),
      doc('event', 'e-word', 'Beta', ['Beta', 'Abu Siddiq the elder']),
      doc('event', 'e-label', 'Abu Siddiq', ['Abu Siddiq']),
    ];
    const ranked = rankSearchDocuments(found, 'abu siddiq').event;
    expect(ranked.map(({ document, level }) => [document.id, level])).toEqual([
      ['e-label', 'label'],
      ['e-word', 'name-word'],
      ['e-name', 'name'],
      ['e-text', 'text'],
    ]);
  });

  it('breaks a tie by label, then id', () => {
    const found = [
      doc('entity', '2', 'Umar', ['Umar']),
      doc('entity', '1', 'Umar', ['Umar']),
      doc('entity', '3', 'Abd', ['Abd', 'Umar']),
    ];
    expect(ids(found, 'umar').entity).toEqual(['1', '2', '3']);
  });

  it('needs every word of the query, in the names or the text', () => {
    expect(ids(documents, 'badr banner').event).toEqual(['badr']);
    expect(ids(documents, 'badr moon').event).toEqual([]);
  });

  it('matches the start of a word only, so "ali" does not find "Khalid" or "Salih"', () => {
    const found = [
      doc('entity', 'khalid', 'Khālid', ['Khālid']),
      doc('entity', 'salih', 'Salih', ['Salih'], 'A friend of Khalid'),
      doc('event', 'story', 'A story', ['A story'], 'He spoke to Khalid and Salih'),
    ];
    expect(ids(found, 'ali')).toEqual({ entity: [], event: [], place: [], reading_path: [] });
  });

  it('finds "ali" in every form of "ʿAlī", in the names and in text with punctuation', () => {
    const found = [
      doc('entity', 'plain', 'ʿAlī', ['ʿAlī']),
      doc('entity', 'hyphen', 'Ibn Abi Talib', ['Ibn Abi Talib', 'al-ʿAlī']),
      doc(
        'event',
        'bracket',
        'Battle',
        ['Battle'],
        'The banner (ʿAlī) was raised.\nʿAlī, son of Abu Talib',
      ),
    ];
    expect(ids(found, 'ali')).toEqual({
      entity: ['plain', 'hyphen'],
      event: ['bracket'],
      place: [],
      reading_path: [],
    });
  });

  it('lists at most RESULTS_PER_GROUP in a group', () => {
    const many = Array.from({ length: RESULTS_PER_GROUP + 4 }, (_, index) =>
      doc('entity', String(index).padStart(2, '0'), `Ali ${String(index).padStart(2, '0')}`),
    );
    expect(rankSearchDocuments(many, 'ali').entity).toHaveLength(RESULTS_PER_GROUP);
  });

  it('answers nothing to a query with no word in it', () => {
    expect(ids(documents, '  -  ')).toEqual({ entity: [], event: [], place: [], reading_path: [] });
  });
});

describe('the name forms of one person', () => {
  const people = [
    doc('entity', 'abu-bakr', 'Abu Bakr', ['Abu Bakr', 'Abū Bakr', 'al-Ṣiddīq', 'أبو بكر']),
    doc('entity', 'umar', 'ʿUmar', ['ʿUmar', 'ʿUmar ibn al-Khaṭṭāb', 'al-Fārūq', 'عمر']),
  ];

  it.each(['Abū Bakr', 'Abu Bakr', 'al-Ṣiddīq', 'أبو بكر', 'أَبُو بَكْر', 'ابو بكر'])(
    '%s finds Abu Bakr alone',
    (query) => {
      expect(ids(people, query).entity).toEqual(['abu-bakr']);
    },
  );
});
