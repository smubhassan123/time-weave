import { describe, expect, it } from 'vitest';

import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import type { TableRow } from '@/server/repo';
import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import { entityVersion, eventVersion, id, passageVersion } from '../workspace/testing/builders';

import { listPassageCatalogFrom, passageVersionOfRow } from './passage-catalog';
import { loadPassageEditor } from './passages';
import type { PassagePageRepos } from './passages';
import { authorRepositories } from './testing/author-repositories';

const [ALI, ALI_LIFE, BADR] = [id(1), id(2), id(11)] as const;
const [VERSE, OTHER_VERSE, HADITH, GONE] = [id(60), id(61), id(62), id(63)] as const;

function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.passage(VERSE, passageVersion(), [{ eventId: BADR, relation: 'revealed_during' }], {
    readiness: 'draft',
  });
  memory.passage(
    OTHER_VERSE,
    passageVersion({ reference: { kind: 'quran', surah: 8, firstAyah: 1, lastAyah: 4 } }),
  );
  memory.passage(
    HADITH,
    passageVersion({
      reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 },
      eraKey: 'medinan-phase',
    }),
  );
  memory.passage(GONE, passageVersion(), [], { archived: true });
  return memory;
}

/** The repositories the passage editor reads: the memory world, with the reads of one passage. */
function reposOf(memory: MemoryRelease, drafts: TableRow<'rich_text_working_copies'>[] = []) {
  const rows = <T>(table: string) => (memory.tables[table] ?? []) as T[];
  const base = authorRepositories(memory);
  return {
    ...base,
    workingCopies: {
      get: (targetType: string, targetId: string, field: string) =>
        Promise.resolve(
          drafts.find(
            (copy) =>
              copy.target_type === targetType &&
              copy.target_id === targetId &&
              copy.field === field,
          ) ?? null,
        ),
    },
    passages: {
      ...base.passages,
      get: (key: string) =>
        Promise.resolve(
          rows<TableRow<'passages'>>('passages').find((row) => row.id === key) ?? null,
        ),
      getCurrent: (key: string) =>
        Promise.resolve(
          rows<TableRow<'passage_versions'>>('passage_versions')
            .filter((row) => row.passage_id === key)
            .sort((a, b) => b.revision - a.revision)[0] ?? null,
        ),
      listLinks: (key: string, revision: number) =>
        Promise.resolve(
          rows<TableRow<'passage_links'>>('passage_links').filter(
            (row) => row.passage_id === key && row.passage_revision === revision,
          ),
        ),
    },
  } as unknown as PassagePageRepos;
}

describe('the passage catalog', () => {
  it('lists the passages that are not archived in reference order, with their current links', async () => {
    const catalog = await listPassageCatalogFrom(reposOf(world()));
    expect(catalog.passages.map((passage) => passage.id)).toEqual([OTHER_VERSE, VERSE, HADITH]);
    expect(catalog.passages[1]).toMatchObject({
      readiness: 'draft',
      arabic: expect.any(String) as string,
      links: [{ eventId: BADR, relation: 'revealed_during' }],
    });
    expect(catalog.passages[2]).toMatchObject({ eraKey: 'medinan-phase', links: [] });
    expect(catalog.collections).toContainEqual({
      key: 'bukhari',
      nameEn: 'Bukhari',
      nameAr: 'صحيح البخاري',
    });
  });

  it('reads a stored version into the model, and refuses a row that is not a reference', () => {
    const memory = world();
    const [row] = (memory.tables.passage_versions ?? []) as TableRow<'passage_versions'>[];
    if (row === undefined) {
      throw new Error('the world has no passage version');
    }
    expect(passageVersionOfRow(row)).toMatchObject({
      reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
      note: null,
      eraKey: null,
    });
    expect(() => passageVersionOfRow({ ...row, last_ayah: 999 })).toThrow(/cannot be read/);
  });
});

describe('the passage editor', () => {
  it('opens a saved passage with its links, and offers the pickers and the catalog', async () => {
    const page = await loadPassageEditor(reposOf(world()), VERSE);
    expect(page?.data).toMatchObject({
      id: VERSE,
      readiness: 'draft',
      revision: 1,
      version: { reference: { kind: 'quran', surah: 33 }, sourceId: null, eraKey: null },
      links: [{ eventId: BADR, relation: 'revealed_during' }],
      noteDraft: null,
    });
    expect(page?.options.events.map((event) => event.title)).toContain('The Battle of Badr');
    expect(page?.options.entities.map((entity) => entity.displayName)).toEqual(['Ali']);
    expect(page?.options.catalog.passages).toHaveLength(3);
  });

  it('opens a new one with no data', async () => {
    const page = await loadPassageEditor(reposOf(world()), null);
    expect(page?.data).toBeNull();
    expect(page?.options.catalog.passages).toHaveLength(3);
  });

  it('has nothing to open for a passage that is archived or not there', async () => {
    expect(await loadPassageEditor(reposOf(world()), GONE)).toBeNull();
    expect(await loadPassageEditor(reposOf(world()), id(99))).toBeNull();
  });

  it('restores the note kept as a working copy, only while it began at the saved revision (FU-188)', async () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Unsaved' }] }],
    };
    const copy = (baseRevision: number): TableRow<'rich_text_working_copies'> => ({
      target_type: 'passage',
      target_id: VERSE,
      field: 'note',
      doc,
      schema_version: RICH_TEXT_SCHEMA_VERSION,
      base_revision: baseRevision,
      updated_at: '2026-01-01T00:00:00Z',
    });
    const kept = await loadPassageEditor(reposOf(world(), [copy(1)]), VERSE);
    expect(kept?.data?.noteDraft).toEqual({
      schemaVersion: RICH_TEXT_SCHEMA_VERSION,
      doc,
      baseRevision: 1,
    });
    const stale = await loadPassageEditor(reposOf(world(), [copy(2)]), VERSE);
    expect(stale?.data?.noteDraft).toBeNull();
  });
});
