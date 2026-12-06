import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from '@/shared/helpers';

import {
  accountOf,
  beforeRule,
  entityVersion,
  eventVersion,
  id,
  mentionNode,
  passageVersion,
  textNode,
} from '../workspace/testing/builders';

import { buildRelease } from './build';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';
import type { BuildOutcome } from './types';
import { checkWorkspace } from './workspace-check';

const REQUEST = { parentReleaseId: null, notes: null };
const [ABU_BAKR, ABU_BAKR_LIFE] = [id(1), id(2)] as const;
const [HIJRA, BADR, DRAFT_EVENT, ARCHIVED_EVENT, MECCAN] = [id(10), id(11), id(12), id(13), id(14)];
const [RULE, SOURCE, PASSAGE, OTHER] = [id(20), id(40), id(60), id(61)] as const;

const quran = (surah: number, firstAyah: number, lastAyah = firstAyah) =>
  ({ kind: 'quran', surah, firstAyah, lastAyah }) as const;

function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.rule(RULE, beforeRule(HIJRA, BADR));
  return memory;
}

function problemsOf(outcome: BuildOutcome) {
  if (outcome.status !== 'blocked' || outcome.reason !== 'validation') {
    throw new Error(`expected a validation block, got ${JSON.stringify(outcome).slice(0, 300)}`);
  }
  return outcome.problems;
}

function built(outcome: BuildOutcome) {
  if (outcome.status !== 'built') {
    throw new Error(`expected a built release, got ${JSON.stringify(outcome).slice(0, 400)}`);
  }
  return outcome;
}

describe('which passages a release holds', () => {
  it('leaves out a passage that is not ready, or is archived, and says nothing', async () => {
    const memory = world();
    memory.passage(PASSAGE, passageVersion(), [{ eventId: BADR, relation: 'revealed_during' }]);
    memory.passage(
      OTHER,
      passageVersion({ reference: quran(8, 9) }),
      [{ eventId: BADR, relation: 'revealed_during' }],
      { readiness: 'draft' },
    );
    memory.passage(id(62), passageVersion({ reference: quran(8, 10) }), [], { archived: true });

    built(await buildRelease(memory.deps, REQUEST));
    const pinned = memory.items.filter((item) => item.item_type === 'passage');
    expect(pinned.map((item) => [item.item_id, item.revision])).toEqual([[PASSAGE, 1]]);
    expect(memory.searchDocuments.filter((doc) => doc.target_type === 'passage')).toHaveLength(1);
  });

  it('pins a ready passage that is placed nowhere: it just has no events', async () => {
    const memory = world();
    memory.passage(PASSAGE, passageVersion(), []);
    built(await buildRelease(memory.deps, REQUEST));
    expect(memory.items.filter((item) => item.item_type === 'passage')).toHaveLength(1);
  });

  it('pins the source of a passage, and does not publish a draft passage’s', async () => {
    const memory = world();
    memory.source(SOURCE, 'Ibn Hisham');
    memory.source(id(41), 'Only in a draft');
    memory.passage(PASSAGE, passageVersion({ sourceId: SOURCE }), []);
    memory.passage(OTHER, passageVersion({ reference: quran(8, 9), sourceId: id(41) }), [], {
      readiness: 'draft',
    });
    built(await buildRelease(memory.deps, REQUEST));
    expect(
      memory.items.filter((item) => item.item_type === 'source').map((item) => item.item_id),
    ).toEqual([SOURCE]);
  });
});

describe('what a passage points at', () => {
  it('blocks a link to an event the release does not have, naming the passage and the event', async () => {
    const memory = world();
    memory.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    memory.passage(PASSAGE, passageVersion({ reference: quran(48, 1) }), [
      { eventId: DRAFT_EVENT, relation: 'revealed_during' },
    ]);
    const problems = problemsOf(await buildRelease(memory.deps, REQUEST));
    expect(problems).toEqual([
      expect.objectContaining({
        code: 'draft',
        item: { type: 'passage', id: PASSAGE },
        refers: { type: 'event', id: DRAFT_EVENT },
        message: expect.stringContaining(
          'Passage “48:1” is linked to event “The Truce”, which is a draft',
        ) as string,
      }),
    ]);
    expect(memory.log).toEqual([]);
  });

  it('blocks a link to an archived event (FU-190)', async () => {
    const memory = world();
    memory.event(ARCHIVED_EVENT, eventVersion(ARCHIVED_EVENT, 'The Truce'), { archived: true });
    memory.passage(PASSAGE, passageVersion(), [{ eventId: ARCHIVED_EVENT, relation: 'about' }]);
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'passage', id: PASSAGE },
        refers: { type: 'event', id: ARCHIVED_EVENT },
      }),
    ]);
  });

  it('blocks a source that was archived after the passage was saved (FU-190)', async () => {
    const memory = world();
    memory.source(SOURCE, 'Ibn Hisham', { archived: true });
    memory.passage(PASSAGE, passageVersion({ sourceId: SOURCE }), []);
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'passage', id: PASSAGE },
        refers: { type: 'source', id: SOURCE },
        message: expect.stringContaining('Passage “33:9-10” cites source “Ibn Hisham”') as string,
      }),
    ]);
  });

  it('blocks a note that mentions an archived person or links a draft event (FU-190)', async () => {
    const memory = world();
    memory.entity(id(5), id(6), { version: entityVersion(id(5), 'Umar'), archived: true });
    memory.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    memory.passage(
      PASSAGE,
      passageVersion({
        note: accountOf(mentionNode(id(5)), {
          type: 'text',
          text: ' before the truce',
          marks: [{ type: 'eventRef', attrs: { eventId: DRAFT_EVENT } }],
        }),
      }),
      [],
    );
    const problems = problemsOf(await buildRelease(memory.deps, REQUEST));
    expect(problems).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'passage', id: PASSAGE },
        refers: { type: 'entity', id: id(5) },
        message: expect.stringContaining('The note of passage “33:9-10” mentions') as string,
      }),
      expect.objectContaining({ code: 'draft', refers: { type: 'event', id: DRAFT_EVENT } }),
    ]);
  });

  it('the workspace check reports the same, and a draft passage’s problems wait until it is ready', async () => {
    const memory = world();
    memory.source(SOURCE, 'Ibn Hisham', { archived: true });
    memory.passage(PASSAGE, passageVersion({ sourceId: SOURCE }), [], { readiness: 'draft' });
    expect((await checkWorkspace(memory.deps.repos)).status).toBe('consistent');
    memory.update('passages', PASSAGE, { readiness: 'ready' });
    const check = await checkWorkspace(memory.deps.repos);
    expect(check.status).toBe('invalid');
    expect(check.problems).toEqual([
      expect.objectContaining({ code: 'archived', item: { type: 'passage', id: PASSAGE } }),
    ]);
  });
});

describe('the era of a passage', () => {
  const placedIn = (eraKey: 'meccan-phase' | 'medinan-phase') =>
    passageVersion({ reference: quran(96, 1, 5), eraKey });

  it('blocks a passage placed in an era the release does not define', async () => {
    const memory = world();
    memory.passage(PASSAGE, placedIn('meccan-phase'));
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'missing',
        item: { type: 'passage', id: PASSAGE },
        refers: null,
        message: expect.stringContaining(
          'Passage “96:1-5” is placed in the Meccan phase',
        ) as string,
      }),
    ]);
  });

  it('is defined by a period event with the era’s key as its slug, and by nothing else', async () => {
    const memory = world();
    memory.passage(PASSAGE, placedIn('meccan-phase'));
    // The right slug, but not a period: it does not define the era.
    memory.event(MECCAN, eventVersion(MECCAN, 'The Meccan phase'), { slug: 'meccan-phase' });
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toHaveLength(1);

    const defined = world();
    defined.passage(PASSAGE, placedIn('meccan-phase'));
    defined.event(MECCAN, eventVersion(MECCAN, 'The Meccan phase', 'period'), {
      slug: 'meccan-phase',
    });
    built(await buildRelease(defined.deps, REQUEST));

    // A period event that is a draft is not in the release, so it does not define it either.
    const draft = world();
    draft.passage(PASSAGE, placedIn('meccan-phase'));
    draft.event(MECCAN, eventVersion(MECCAN, 'The Meccan phase', 'period'), {
      slug: 'meccan-phase',
      readiness: 'draft',
    });
    expect(problemsOf(await buildRelease(draft.deps, REQUEST))).toHaveLength(1);
  });
});

describe('the rules the database cannot hold (FU-191)', () => {
  it('blocks a passage with event links and an era', async () => {
    const memory = world();
    memory.event(MECCAN, eventVersion(MECCAN, 'The Meccan phase', 'period'), {
      slug: 'meccan-phase',
    });
    memory.passage(PASSAGE, passageVersion({ eraKey: 'meccan-phase' }), [
      { eventId: BADR, relation: 'revealed_during' },
    ]);
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'invalid_data',
        item: { type: 'passage', id: PASSAGE },
        message: expect.stringContaining('not both') as string,
      }),
    ]);
  });

  it('blocks a relation that does not fit the kind: a Quran verse said during, a hadith revealed during', async () => {
    const memory = world();
    memory.passage(PASSAGE, passageVersion(), [{ eventId: BADR, relation: 'said_during' }]);
    memory.passage(
      OTHER,
      passageVersion({ reference: { kind: 'hadith', collectionKey: 'bukhari', number: 1 } }),
      [{ eventId: HIJRA, relation: 'revealed_during' }],
    );
    const problems = problemsOf(await buildRelease(memory.deps, REQUEST));
    expect(problems.map((problem) => problem.message)).toEqual([
      expect.stringContaining('A Quran passage is revealed during an event, not said during it'),
      expect.stringContaining('A hadith is said during an event, not revealed during it'),
    ]);
    expect(problems.every((problem) => problem.code === 'invalid_data')).toBe(true);
  });

  it('blocks a hadith of a collection that does not exist', async () => {
    const memory = world();
    memory.passage(
      PASSAGE,
      passageVersion({ reference: { kind: 'hadith', collectionKey: 'unheard-of', number: 5 } }),
      [],
    );
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'invalid_data',
        message: expect.stringContaining('hadith collection “unheard-of”') as string,
      }),
    ]);
  });

  it('blocks a passage whose columns do not read as a reference', async () => {
    const memory = world();
    memory.passage(PASSAGE, passageVersion(), []);
    memory.revise('passage_versions', PASSAGE, { surah: 999 });
    expect(problemsOf(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'invalid_data',
        item: { type: 'passage', id: PASSAGE },
        message: expect.stringContaining(`Passage ${PASSAGE} cannot be read`) as string,
      }),
    ]);
  });
});

describe('search documents of passages', () => {
  it('are found by the reference, the Arabic with its marks left out, the translation, and the note', async () => {
    const memory = world();
    memory.passage(
      PASSAGE,
      passageVersion({
        arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
        translation: 'O you who believe',
        transliteration: 'ya ayyuha',
        note: accountOf(textNode('Revealed in the days of the Trench.')),
      }),
      [{ eventId: BADR, relation: 'revealed_during' }],
    );
    memory.passage(
      OTHER,
      passageVersion({ reference: { kind: 'hadith', collectionKey: 'nasai', number: 12 } }),
      [{ eventId: HIJRA, relation: 'said_during' }],
    );
    built(await buildRelease(memory.deps, REQUEST));
    const documents = memory.searchDocuments.filter((doc) => doc.target_type === 'passage');
    const quranDoc = documents.find((doc) => doc.target_id === PASSAGE);
    const hadithDoc = documents.find((doc) => doc.target_id === OTHER);

    expect(quranDoc).toMatchObject({ label: '33:9-10' });
    // The reference, then the name of the surah in both scripts.
    expect(quranDoc?.name_search).toBe(normalizeSearchText('33:9-10 Al-Ahzab الأحزاب'));
    expect(quranDoc?.body_search).toBe(
      normalizeSearchText(
        'يا ايها الذين امنوا ya ayyuha O you who believe Revealed in the days of the Trench.',
      ),
    );
    expect(quranDoc?.body_search).not.toMatch(/[ً-ْ]/u);
    expect(hadithDoc).toMatchObject({ label: "Nasa'i 12" });
    expect(hadithDoc?.name_search).toContain(normalizeSearchText('سنن النسائي'));
  });
});
