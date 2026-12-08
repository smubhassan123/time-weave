import { beforeAll, describe, expect, it } from 'vitest';

import {
  ABU_BAKR,
  ALI,
  ALI_LIFE,
  BADR,
  DUELS,
  HIJRA,
  PASSAGE_ANFAL,
  PASSAGE_BADR,
  PASSAGE_INTENTIONS,
  PASSAGE_JUMUAH,
  PASSAGE_DRAFT,
  PERIOD,
  SOURCE,
  UNKNOWN_A,
  createScenario,
} from '@/server/public/testing/memory-public';
import type { Scenario } from '@/server/public/testing/memory-public';
import type { PublicContentRepo } from '@/server/repo/public-content';

import { previewOfScenario } from './testing/preview-scenario';

let scenario: Scenario;
let content: PublicContentRepo;
let release: Awaited<ReturnType<typeof previewOfScenario>>['release'];
beforeAll(async () => {
  scenario = await createScenario();
  const preview = await previewOfScenario(scenario);
  content = preview.deps.repos.content;
  release = preview.release;
});

const entityIds = (page: { items: readonly { entity_id: string }[] }) =>
  page.items.map((item) => item.entity_id);

describe('the participants of an event', () => {
  // Badr: Ali as a witness (order 1), Abu Bakr as a companion (order 1), Ali as a combatant (order 2).
  it('are paged in editorial order, then entity, with the total of the whole filtered list', async () => {
    const first = await content.participants(release, BADR, { limit: 2 });
    expect(entityIds(first)).toEqual([ALI, ABU_BAKR]);
    expect(first.total).toBe(3);
    const [, second] = first.items;
    const next = await content.participants(release, BADR, {
      limit: 2,
      after: {
        editorialOrder: second?.editorial_order ?? 0,
        entityId: second?.entity_id ?? '',
        participationId: second?.participation_id ?? '',
      },
    });
    expect(next.items.map((item) => item.role_key)).toEqual(['combatant']);
    expect(next.total).toBe(3);
  });

  it('leave one entity out, which the total does not count', async () => {
    const page = await content.participants(release, BADR, { limit: 10, exclude: ALI });
    expect(entityIds(page)).toEqual([ABU_BAKR]);
    expect(page.total).toBe(1);
  });

  it('keep one role, or the names and role labels that contain a text', async () => {
    const role = await content.participants(release, BADR, {
      limit: 10,
      filters: { role: 'witness' },
    });
    expect(role.items.map((item) => item.role_key)).toEqual(['witness']);
    const name = await content.participants(release, BADR, {
      limit: 10,
      filters: { query: 'abu' },
    });
    expect(entityIds(name)).toEqual([ABU_BAKR]);
    const label = await content.participants(release, BADR, {
      limit: 10,
      filters: { query: 'combat' },
    });
    expect(label.items.map((item) => item.role_key)).toEqual(['combatant']);
    expect(label.total).toBe(1);
  });

  it('are counted by role and kind of entity, in that order, not counting the one left out', async () => {
    expect(await content.participantCounts(release, BADR)).toEqual([
      { role_key: 'combatant', entity_type: 'person', n: 1, first_order: 2 },
      { role_key: 'companion', entity_type: 'person', n: 1, first_order: 1 },
      { role_key: 'witness', entity_type: 'person', n: 1, first_order: 1 },
    ]);
    expect(await content.participantCounts(release, BADR, ALI)).toEqual([
      { role_key: 'companion', entity_type: 'person', n: 1, first_order: 1 },
    ]);
  });
});

describe('what the plan holds of the rest', () => {
  it('puts an event inside another only by an authored containment rule', async () => {
    expect(await content.subEventIds(release, BADR)).toEqual([DUELS]);
    expect(await content.subEventIds(release, HIJRA)).toEqual([]);
  });

  it('lists the events of a display class', async () => {
    expect(await content.eventIdsOfClass(release, 'period')).toEqual([PERIOD]);
  });

  it('finds an entity’s lifespan owner, and nothing for an event that is no life', async () => {
    const owners = await content.lifespanOwners(release, [ALI_LIFE, HIJRA]);
    expect(owners.map((owner) => owner.id)).toEqual([ALI]);
  });

  it('cites the sources a revision is linked to, with the source as the plan holds it', async () => {
    const cited = await content.sourcesOf(release, [
      { type: 'event', id: HIJRA, revision: 1 },
      { type: 'event', id: BADR, revision: 1 },
      { type: 'event', id: UNKNOWN_A, revision: 1 },
    ]);
    expect(cited.get(`event:${HIJRA}`)).toEqual([
      expect.objectContaining({ source_id: SOURCE, title: 'Sira', citation_locator: null }),
    ]);
    expect(cited.has(`event:${UNKNOWN_A}`)).toBe(false);
  });

  it('reads the date rules of the events asked for, and only date rules', async () => {
    const rules = await content.dateRules(release, [HIJRA, BADR]);
    expect(rules.map((rule) => [rule.kind, rule.event_a_id])).toEqual([
      ['occurrence_window', HIJRA],
    ]);
  });

  it('holds the released passages, narrowed by kind, surah and collection, with no draft', async () => {
    const ids = async (filter: Parameters<PublicContentRepo['releasedPassages']>[1]) =>
      (await content.releasedPassages(release, filter)).map((passage) => passage.passage_id).sort();
    expect(await ids({})).toHaveLength(4);
    expect(await ids({})).not.toContain(PASSAGE_DRAFT);
    expect(await ids({ kind: 'hadith' })).toEqual([PASSAGE_INTENTIONS]);
    expect(await ids({ surah: 8 })).toEqual([PASSAGE_BADR, PASSAGE_ANFAL].sort());
    expect(await ids({ collectionKey: 'bukhari' })).toEqual([PASSAGE_INTENTIONS]);
    expect(await ids({ ids: [PASSAGE_JUMUAH] })).toEqual([PASSAGE_JUMUAH]);
    expect(await ids({ ids: [] })).toEqual([]);
  });

  it('counts the Quran passages of each surah that has one', async () => {
    expect([...(await content.surahCounts(release))]).toEqual([
      [8, 2],
      [62, 1],
    ]);
  });

  it('links passages to events either way, and reads a note only at the revision it is held at', async () => {
    const byPassage = await content.passageLinks(release, { passageIds: [PASSAGE_ANFAL] });
    expect(byPassage.map((link) => [link.event_id, link.relation])).toEqual(
      expect.arrayContaining([
        [BADR, 'about'],
        [UNKNOWN_A, 'revealed_during'],
      ]),
    );
    const byEvent = await content.passageLinks(release, { eventIds: [HIJRA] });
    expect(byEvent.map((link) => link.passage_id).sort()).toEqual(
      [PASSAGE_ANFAL, PASSAGE_INTENTIONS].sort(),
    );
    expect(await content.passageLinks(release, { eventIds: [] })).toEqual([]);
    expect((await content.passageNote(PASSAGE_BADR, 1))?.note).not.toBeNull();
    expect(await content.passageNote(PASSAGE_BADR, 2)).toBeNull();
    expect(await content.passageNote(PASSAGE_DRAFT, 1)).toBeNull();
  });

  it('names the hadith collections asked for', async () => {
    const names = await content.hadithCollections(['bukhari', 'nobody']);
    expect(names.map((collection) => collection.key)).toEqual(['bukhari']);
  });

  it('finds documents by name first, then by text, each once', async () => {
    const found = await content.searchDocuments(release, ['ali']);
    expect(new Set(found.map((document) => `${document.type}:${document.id}`)).size).toBe(
      found.length,
    );
    expect(found.map((document) => document.id)).toContain(ALI);
    expect(await content.searchDocuments(release, [])).toEqual([]);
    expect(await content.searchDocuments(release, ['zzzzzz'])).toEqual([]);
  });
});
