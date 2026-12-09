import { describe, expect, it } from 'vitest';

import type { TableRow } from '@/server/repo';

import { listSourcesFrom, loadSourceEditor, sourceVersionOfRow } from './sources';
import type { SourcePageRepos } from './sources';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AT = '2026-01-01T00:00:00Z';

const version = (
  n: number,
  title: string,
  patch: Partial<TableRow<'source_versions'>> = {},
): TableRow<'source_versions'> => ({
  source_id: id(n),
  revision: 1,
  kind: 'book',
  title,
  author: null,
  locator: null,
  asset_id: null,
  url: null,
  note: null,
  created_at: AT,
  ...patch,
});

const identity = (n: number, archived = false): TableRow<'sources'> => ({
  id: id(n),
  current_revision: 1,
  archived_at: archived ? AT : null,
  created_at: AT,
});

function repos(
  rows: TableRow<'sources'>[],
  versions: TableRow<'source_versions'>[],
  files: Partial<TableRow<'assets'>>[] = [],
): SourcePageRepos {
  return {
    sources: {
      list: () => Promise.resolve(rows.filter((row) => row.archived_at === null)),
      get: (key) => Promise.resolve(rows.find((row) => row.id === key) ?? null),
      getCurrent: (key) =>
        Promise.resolve(versions.find((candidate) => candidate.source_id === key) ?? null),
      getCurrentMany: (keys) =>
        Promise.resolve(versions.filter((candidate) => keys.includes(candidate.source_id))),
    },
    assets: { listByStatus: () => Promise.resolve(files as TableRow<'assets'>[]) },
  };
}

describe('the sources list', () => {
  it('lists the sources that are not archived, by title', async () => {
    const list = await listSourcesFrom(
      repos(
        [identity(1), identity(2), identity(3, true)],
        [version(1, 'Ṭabaqāt'), version(2, 'al-Sīra'), version(3, 'Gone')],
      ),
    );
    expect(list.map((source) => source.title)).toEqual(['al-Sīra', 'Ṭabaqāt']);
  });
});

describe('the source editor', () => {
  it('opens a source with its where-in locator and the PDF it points at', async () => {
    const page = await loadSourceEditor(
      repos([identity(1)], [version(1, 'Sira', { locator: 'vol. 2', asset_id: id(9) })]),
      id(1),
    );
    expect(page?.data).toMatchObject({
      id: id(1),
      revision: 1,
      version: { title: 'Sira', locator: 'vol. 2', assetId: id(9) },
    });
  });

  it('opens a new one with nothing, and has nothing to open for an archived or missing source', async () => {
    const world = repos([identity(1, true)], [version(1, 'Sira')]);
    expect((await loadSourceEditor(world, null))?.data).toBeNull();
    expect(await loadSourceEditor(world, id(1))).toBeNull();
    expect(await loadSourceEditor(world, id(2))).toBeNull();
  });

  it('reads a stored row into the model, and refuses a kind it does not know', () => {
    expect(sourceVersionOfRow(version(1, 'Sira')).kind).toBe('book');
    expect(() => sourceVersionOfRow(version(1, 'Sira', { kind: 'tweet' }))).toThrow();
  });
});
