import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { findMatches, searchWords, snippetOf, startsEveryWord } from './find-matches';

const marked = (text: string, query: string) =>
  findMatches(text, query).map(({ start, end }) => text.slice(start, end));

describe('the words of a query', () => {
  it('are normalized and split at everything but letters, digits, and hyphens', () => {
    expect(searchWords('  Abū  Bakr, al-Ṣiddīq ')).toEqual(['abu', 'bakr', 'al-siddiq']);
    expect(searchWords('50% (a_b)')).toEqual(['50', 'a', 'b']);
    expect(searchWords('أبو بكر')).toEqual(['ابو', 'بكر']);
  });

  it('are none for a query with no letter in it', () => {
    expect(searchWords('  - ,; ')).toEqual([]);
    expect(findMatches('anything', '  ')).toEqual([]);
  });
});

describe('filtering rows by the names they carry', () => {
  const names = ['Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق'];
  const matches = (query: string) => startsEveryWord(searchWords(query), names);

  it('needs every word of the query to start a word of some name, as search does', () => {
    expect(matches('abu bakr')).toBe(true);
    expect(matches('siddiq abu')).toBe(true);
    expect(matches('الصديق')).toBe(true);
    expect(matches('abu omar')).toBe(false);
    expect(matches('iddiq')).toBe(false);
  });

  it('matches everything for a query with no words', () => {
    expect(matches('')).toBe(true);
    expect(matches(' - ')).toBe(true);
  });
});

describe('finding a query in the original text', () => {
  it('"Ali" highlights "ʿAlī", mark and all', () => {
    expect(marked('Then ʿAlī rode out.', 'Ali')).toEqual(['ʿAlī']);
    expect(marked('Then ʿAlī rode out.', 'ʿalī')).toEqual(['ʿAlī']);
    expect(marked('Then ʿAlī rode out.', 'ALI')).toEqual(['ʿAlī']);
  });

  it('finds a word that starts after a hyphen, and the same word in another spelling', () => {
    expect(marked('Abū Bakr al-Ṣiddīq spoke.', 'siddiq')).toEqual(['Ṣiddīq']);
    expect(marked('Qur’ān and Quran', 'quran')).toEqual(['Qur’ān', 'Quran']);
  });

  it('finds Arabic through the same folding, with harakat and alef forms', () => {
    expect(marked('قال أَبُو بَكْرٍ', 'ابو')).toEqual(['أَبُو']);
    expect(marked('قال أبو بكر', 'أبو بكر')).toEqual(['أبو', 'بكر']);
  });

  it('finds a mark written apart from its letter (decomposed text)', () => {
    expect(marked('Alī came', 'ali')).toEqual(['Alī']);
  });

  it('does not match in the middle of a word', () => {
    expect(marked('Khalid and Salim', 'ali')).toEqual([]);
  });

  it('finds a word after punctuation and a line break', () => {
    expect(marked('He met (ʿAlī), then\nAli, and so,ali', 'ali')).toEqual(['ʿAlī', 'Ali', 'ali']);
  });

  it('matches each word of the query on its own and merges what touches', () => {
    expect(marked('Abu Bakr and Ali', 'ali abu')).toEqual(['Abu', 'Ali']);
    expect(findMatches('ali', 'ali ali')).toEqual([{ start: 0, end: 3 }]);
  });

  it('gives ranges that are always inside the text, in order', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: 'grapheme' }),
        fc.string({ unit: 'grapheme' }),
        (text, query) => {
          const ranges = findMatches(text, query);
          let end = 0;
          for (const range of ranges) {
            expect(range.start).toBeGreaterThanOrEqual(end);
            expect(range.end).toBeGreaterThan(range.start);
            expect(range.end).toBeLessThanOrEqual(text.length);
            end = range.end;
          }
        },
      ),
    );
  });
});

describe('a snippet', () => {
  const long = `${'Early words go on and on. '.repeat(8)}Then ʿAlī rode out to meet them. ${'Late words follow. '.repeat(8)}`;

  it('shows the original text around the first match, cut at spaces, with the match marked', () => {
    const segments = snippetOf(long, findMatches(long, 'ali'));
    expect(segments[0]).toEqual({ text: '…', match: false });
    expect(segments.at(-1)).toEqual({ text: '…', match: false });
    expect(segments.filter((segment) => segment.match)).toEqual([{ text: 'ʿAlī', match: true }]);
    const text = segments.map((segment) => segment.text).join('');
    expect(text.length).toBeLessThan(200);
    expect(text).toContain('Then ʿAlī rode out');
  });

  it('is the beginning of a text with no match, and the whole of a short one', () => {
    expect(snippetOf('A short text.', [])).toEqual([{ text: 'A short text.', match: false }]);
    expect(snippetOf(long, []).map((segment) => segment.match)).not.toContain(true);
    expect(snippetOf(long, [])[0]?.text.startsWith('Early')).toBe(true);
  });

  it('marks every match inside the part it shows', () => {
    const text = 'Ali met Ali again.';
    expect(snippetOf(text, findMatches(text, 'ali'))).toEqual([
      { text: 'Ali', match: true },
      { text: ' met ', match: false },
      { text: 'Ali', match: true },
      { text: ' again.', match: false },
    ]);
  });
});
