import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import {
  citedLine,
  citedSources,
  uncitedSources,
  withCitation,
  withoutCitation,
} from './source-citations';

const sources = [
  { id: 'a', title: 'Al-Ṭabarī' },
  { id: 'b', title: 'Ibn Hishām' },
  { id: 'c', title: 'al-Wāqidī' },
];

describe('citing sources', () => {
  it('names each cited source by its title, in the order cited', () => {
    expect(citedSources(['c', 'a'], sources)).toEqual([
      { id: 'c', title: 'al-Wāqidī' },
      { id: 'a', title: 'Al-Ṭabarī' },
    ]);
  });

  it('says so when a cited source is no longer listed, and keeps the citation', () => {
    expect(citedSources(['gone'], sources)).toEqual([
      { id: 'gone', title: strings.author.citations.unlisted },
    ]);
  });

  it('offers only the sources not cited yet', () => {
    expect(uncitedSources(['b'], sources).map((source) => source.id)).toEqual(['a', 'c']);
  });

  it('cites a source once, and removes only the one asked', () => {
    expect(withCitation(['a'], 'b')).toEqual(['a', 'b']);
    expect(withCitation(['a'], 'a')).toEqual(['a']);
    expect(withoutCitation(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('puts the cited titles in one line, or none', () => {
    expect(citedLine(['a', 'b'], sources)).toBe('Cited: Al-Ṭabarī, Ibn Hishām');
    expect(citedLine([], sources)).toBeNull();
  });
});
