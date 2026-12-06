import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import {
  citedLine,
  citedSources,
  emptyNewSourceForm,
  locatorError,
  planNewSource,
  uncitedSources,
  withCitation,
  withLocator,
  withNewSources,
  withoutCitation,
} from './source-citations';

const sources = [
  { id: 'a', title: 'Al-Ṭabarī' },
  { id: 'b', title: 'Ibn Hishām' },
  { id: 'c', title: 'al-Wāqidī' },
];
const cite = (...ids: string[]) => ids.map((sourceId) => ({ sourceId }));

describe('citing sources', () => {
  it('names each cited source by its title, in the order cited', () => {
    expect(citedSources(cite('c', 'a'), sources)).toEqual([
      { id: 'c', title: 'al-Wāqidī', locator: undefined },
      { id: 'a', title: 'Al-Ṭabarī', locator: undefined },
    ]);
  });

  it('says so when a cited source is no longer listed, and keeps the citation', () => {
    expect(citedSources(cite('gone'), sources)).toEqual([
      { id: 'gone', title: strings.author.citations.unlisted, locator: undefined },
    ]);
  });

  it('offers only the sources not cited yet', () => {
    expect(uncitedSources(cite('b'), sources).map((source) => source.id)).toEqual(['a', 'c']);
  });

  it('cites a source once, and removes only the one asked', () => {
    expect(withCitation(cite('a'), 'b')).toEqual(cite('a', 'b'));
    expect(withCitation(cite('a'), 'a')).toEqual(cite('a'));
    expect(withoutCitation(cite('a', 'b'), 'a')).toEqual(cite('b'));
  });

  it('puts the cited titles and where they are cited in one line, or none', () => {
    expect(citedLine(cite('a', 'b'), sources)).toBe('Cited: Al-Ṭabarī; Ibn Hishām');
    expect(citedLine([{ sourceId: 'a', locator: 'vol. 2, p. 12' }], sources)).toBe(
      'Cited: Al-Ṭabarī, vol. 2, p. 12',
    );
    expect(citedLine([], sources)).toBeNull();
  });
});

describe('where in a source a citation points', () => {
  it('keeps the locator as typed, so a space before the next word survives, and clears it when blank', () => {
    expect(withLocator(cite('a'), 'a', 'p. ')).toEqual([{ sourceId: 'a', locator: 'p. ' }]);
    const set = withLocator(cite('a', 'b'), 'a', 'p. 12');
    expect(set).toEqual([{ sourceId: 'a', locator: 'p. 12' }, { sourceId: 'b' }]);
    expect(withLocator(set, 'a', '   ')).toEqual(cite('a', 'b'));
  });

  it('keeps a locator that is too long as typed, and says it is too long', () => {
    const long = 'x'.repeat(201);
    expect(withLocator(cite('a'), 'a', long)).toEqual([{ sourceId: 'a', locator: long }]);
    expect(locatorError(long)).toBe(strings.author.citations.locatorTooLong);
    expect(locatorError('p. 12')).toBeUndefined();
  });
});

describe('a source made from a cite control', () => {
  const fresh = { id: 'new', kind: 'book' as const, title: 'Sīra', author: null };
  const edit = {
    summary: 'Saved',
    operations: [
      {
        op: 'save_rule' as const,
        ruleId: 'r1',
        rule: { kind: 'date' as const },
        citations: [{ sourceId: 'new', locator: 'p. 3' }],
      },
    ],
  };

  it('is saved first in the very edit that cites it', () => {
    const written = withNewSources(edit as never, [fresh]);
    expect(written.operations.map((operation) => operation.op)).toEqual([
      'save_source',
      'save_rule',
    ]);
    expect(written.operations[0]).toMatchObject({ sourceId: 'new', version: { title: 'Sīra' } });
  });

  it('is not saved when nothing in the edit cites it any more', () => {
    expect(withNewSources(edit as never, [{ ...fresh, id: 'other' }])).toEqual(edit);
  });

  it('is saved first when the passage that has it for its source is saved', () => {
    const passageEdit = {
      summary: 'Saved',
      operations: [{ op: 'save_passage' as const, passageId: 'p1', version: { sourceId: 'new' } }],
    };
    expect(
      withNewSources(passageEdit as never, [fresh]).operations.map((operation) => operation.op),
    ).toEqual(['save_source', 'save_passage']);
    const without = {
      ...passageEdit,
      operations: [{ op: 'save_passage', version: { sourceId: null } }],
    };
    expect(withNewSources(without as never, [fresh])).toEqual(without);
  });

  it('needs a title, and takes a blank author as none', () => {
    expect(planNewSource(emptyNewSourceForm(), 'x').ok).toBe(false);
    expect(planNewSource({ kind: 'web', title: ' Site ', author: ' ' }, 'x')).toEqual({
      ok: true,
      source: { id: 'x', kind: 'web', title: 'Site', author: null },
    });
  });
});
