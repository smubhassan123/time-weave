import { describe, expect, it } from 'vitest';

import {
  entityVersion,
  eventVersion,
  id,
  mentionNode,
  passageVersion,
  storyOf,
  textNode,
} from '@/server/workspace/testing/builders';
import { rankSearchDocuments } from '@/shared/editor';
import type { SearchDocument } from '@/shared/editor';

import { buildRelease } from './build';
import { createMemoryRelease } from './testing/memory-release';

const [ABU_BAKR, ABU_BAKR_LIFE, UMAR, UMAR_LIFE] = [1, 2, 3, 4].map(id) as [
  string,
  string,
  string,
  string,
];
const [HIJRA, BADR, TRENCH] = [10, 11, 12].map(id) as [string, string, string];
const [AHZAB, INTENTIONS] = [70, 71].map(id) as [string, string];

/** What the release writes to `release_search_documents`, as the search ranks it. */
async function searchOf(): Promise<SearchDocument[]> {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, {
    version: {
      ...entityVersion(ABU_BAKR, 'Abu Bakr'),
      names: {
        version: 1,
        english: 'Abu Bakr',
        transliteration: 'Abū Bakr',
        laqab: 'al-Ṣiddīq',
        arabic: 'أبو بكر',
      },
      aliases: ['ʿAbd Allāh ibn Abī Quḥāfa'],
    },
  });
  world.entity(UMAR, UMAR_LIFE, {
    version: {
      ...entityVersion(UMAR, 'ʿUmar'),
      names: { version: 1, english: 'ʿUmar', laqab: 'al-Fārūq', arabic: 'عمر' },
    },
  });
  // Neither text has the letters "siddiq": the first names Abu Bakr only by a mention.
  world.event(HIJRA, {
    ...eventVersion(HIJRA, 'The Hijra'),
    body: storyOf(textNode('Left Mecca with '), mentionNode(ABU_BAKR), textNode('.')),
  });
  world.event(BADR, eventVersion(BADR, 'Battle of Badr'));
  world.event(TRENCH, eventVersion(TRENCH, 'Battle of the Trench'));
  world.passage(AHZAB, passageVersion({ translation: 'Remember the favour when armies came' }), [
    { eventId: TRENCH, relation: 'revealed_during' },
  ]);
  world.passage(
    INTENTIONS,
    passageVersion({
      reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 },
      arabic: 'إنما الأعمال بالنيات',
      translation: 'Deeds are by intentions',
    }),
    [{ eventId: BADR, relation: 'said_during' }],
  );
  const outcome = await buildRelease(world.deps, { parentReleaseId: null, notes: null });
  if (outcome.status !== 'built') {
    throw new Error('the release did not build');
  }
  return world.searchDocuments
    .filter((document) => document.release_id === outcome.releaseId)
    .flatMap((document) =>
      document.target_type === 'entity' ||
      document.target_type === 'event' ||
      document.target_type === 'place' ||
      document.target_type === 'reading_path' ||
      document.target_type === 'passage'
        ? [
            {
              type: document.target_type,
              id: document.target_id,
              label: document.label,
              nameSearch: document.name_search,
              bodySearch: document.body_search,
            },
          ]
        : [],
    );
}

const found = (documents: readonly SearchDocument[], query: string) => {
  const groups = rankSearchDocuments(documents, query);
  return {
    lives: groups.entity.map(({ document }) => document.label),
    events: groups.event.map(({ document }) => document.label),
  };
};

/** The passages that answer a query, by reference. */
const passagesFound = (documents: readonly SearchDocument[], query: string) =>
  rankSearchDocuments(documents, query).passage.map(({ document }) => document.label);

describe('searching the documents a release writes', () => {
  it('"siddiq" finds a text that names Abu Bakr only by a mention, through his aliases', async () => {
    const documents = await searchOf();
    const hijra = documents.find((document) => document.id === HIJRA);
    expect(hijra?.bodySearch).toContain('abu bakr');
    expect(hijra?.bodySearch).toContain('al-siddiq');
    expect(hijra?.bodySearch).toContain('ابو بكر');
    expect(found(documents, 'siddiq')).toEqual({ lives: ['Abu Bakr'], events: ['The Hijra'] });
    // The Arabic spelling, with its harakat, finds the same two, and not ʿUmar.
    expect(found(documents, 'أَبُو بَكْر')).toEqual({ lives: ['Abu Bakr'], events: ['The Hijra'] });
  });

  it('maps "Abū Bakr", "Abu Bakr", "al-Ṣiddīq", and "أبو بكر" to the same person', async () => {
    const documents = await searchOf();
    for (const query of ['Abū Bakr', 'Abu Bakr', 'al-Ṣiddīq', 'أبو بكر', 'Quhafa']) {
      expect(found(documents, query).lives, query).toEqual(['Abu Bakr']);
    }
    expect(found(documents, 'al-Fārūq').lives).toEqual(['ʿUmar']);
  });

  it('ranks the name above a text that only mentions it', async () => {
    const documents = await searchOf();
    // The lifespan event of a life is an event too, and its title is the name.
    expect(found(documents, 'abu bakr')).toEqual({
      lives: ['Abu Bakr'],
      events: ['Life of Abu Bakr', 'The Hijra'],
    });
    expect(found(documents, 'badr')).toEqual({ lives: [], events: ['Battle of Badr'] });
  });

  it('finds a passage by its reference, the name of its surah, its Arabic, and its translation', async () => {
    const documents = await searchOf();
    for (const query of ['33:9-10', '33:9', '33:10', 'Ahzab', 'الأحزاب', 'favour', 'armies came']) {
      expect(passagesFound(documents, query), query).toEqual(['33:9-10']);
    }
    for (const query of [
      'Bukhari 3041',
      'bukhari',
      'صحيح البخاري',
      'الأعمال بالنيات',
      'intentions',
    ]) {
      expect(passagesFound(documents, query), query).toEqual(['Bukhari 3041']);
    }
    expect(passagesFound(documents, '33:19')).toEqual([]);
    expect(passagesFound(documents, 'Bukhari 304')).toEqual(['Bukhari 3041']);
  });
});
