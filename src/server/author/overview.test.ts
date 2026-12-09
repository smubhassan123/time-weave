import { describe, expect, it } from 'vitest';

import { publish } from '@/server/release/publish';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { endpointDateAt, instant } from '@/server/release/testing/rules';

import { readingPathItemRows } from '../workspace/rows';
import {
  beforeRule,
  entityVersion,
  eventVersion,
  id,
  passageVersion,
} from '../workspace/testing/builders';

import { loadOverviewFrom } from './overview';
import { authorRepositories } from './testing/author-repositories';

const [ALI, ALI_LIFE] = [id(1), id(2)] as const;
const [HIJRA, BADR, TRUCE] = [id(10), id(11), id(12)] as const;

function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.rule(id(20), beforeRule(HIJRA, BADR));
  return memory;
}

const overviewOf = (memory: MemoryRelease) => loadOverviewFrom(authorRepositories(memory));

describe('the workspace overview', () => {
  it('counts ready items and drafts, and has no live release before the first publish', async () => {
    const memory = world();
    memory.event(TRUCE, eventVersion(TRUCE, 'The Truce'), { readiness: 'draft' });
    const overview = await overviewOf(memory);

    expect(overview.check.status).toBe('consistent');
    // The person and the two events; the person's lifespan follows the person.
    expect(overview).toMatchObject({ ready: 3, drafts: 1, attention: [], releases: [] });
    expect(overview.changes.since).toBeNull();
    expect(overview.changes.draftCounts).toEqual({
      entity: 0,
      event: 1,
      passage: 0,
      reading_path: 0,
      featured_comparison: 0,
    });
    expect(overview.changes.items.map((row) => [row.title, row.what])).toEqual([
      ['Ali', 'new'],
      ['The Battle of Badr', 'new'],
      ['The Hijra', 'new'],
      ['The Truce', 'new'],
    ]);
  });

  it('counts only the ready changes: none once the release holds every ready item, one after a new revision', async () => {
    const memory = world();
    memory.event(TRUCE, eventVersion(TRUCE, 'The Truce'), { readiness: 'draft' });
    expect((await publish(memory.publishDeps, { notes: 'First' })).status).toBe('published');
    memory.clock.ms += 1000;
    expect(await overviewOf(memory)).toMatchObject({ ready: 0, drafts: 1 });

    memory.revise('event_versions', BADR, { title: 'Badr' });
    expect((await overviewOf(memory)).ready).toBe(1);

    // A new ready event counts; a new draft and an item moved back to draft do not.
    memory.event(id(13), eventVersion(id(13), 'The Treaty'));
    memory.event(id(14), eventVersion(id(14), 'The Pact'), { readiness: 'draft' });
    memory.update('events', HIJRA, { readiness: 'draft' });
    const overview = await overviewOf(memory);
    expect(overview.ready).toBe(2);
    expect(overview.changes.items.map((row) => [row.title, row.what])).toEqual([
      ['Badr', 'changed'],
      ['The Hijra', 'removed'],
      ['The Pact', 'new'],
      ['The Treaty', 'new'],
      ['The Truce', 'new'],
    ]);
  });

  it('lists what changed since the live release, and the history newest first', async () => {
    const memory = world();
    const first = await publish(memory.publishDeps, { notes: 'First' });
    expect(first.status).toBe('published');
    memory.clock.ms += 1000;
    memory.revise('event_versions', BADR, { title: 'Badr' });
    memory.event(TRUCE, eventVersion(TRUCE, 'The Truce'), { readiness: 'draft' });
    const second = await publish(memory.publishDeps, { notes: 'Second' });
    expect(second.status).toBe('published');
    memory.revise('event_versions', HIJRA, { title: 'The Migration' });
    memory.update('events', BADR, { readiness: 'draft' });

    const overview = await overviewOf(memory);
    expect(overview.changes.since).toBe(2);
    expect(overview.changes.items.map((row) => [row.title, row.what, row.readiness])).toEqual([
      ['The Migration', 'changed', 'ready'],
      ['Badr', 'removed', 'draft'],
      ['The Truce', 'new', 'draft'],
    ]);
    expect(overview.releases.map((release) => [release.number, release.notes])).toEqual([
      [2, 'Second'],
      [1, 'First'],
    ]);
  });

  it('does not list an item whose newer revision holds what the release holds, as after a discard', async () => {
    const memory = world();
    expect((await publish(memory.publishDeps, { notes: 'First' })).status).toBe('published');
    memory.clock.ms += 1000;

    memory.revise('event_versions', BADR, { title: 'Badr' });
    expect((await overviewOf(memory)).changes.items.map((row) => [row.title, row.what])).toEqual([
      ['Badr', 'changed'],
    ]);

    // The discard writes a new revision that copies the one the release pins.
    memory.revise('event_versions', BADR, { title: 'The Battle of Badr' });
    const overview = await overviewOf(memory);
    expect(overview.changes.items).toEqual([]);
    expect(overview.ready).toBe(0);
  });

  it('puts a contradiction in the attention list, and counts the check the same way', async () => {
    const memory = world();
    memory.rule(id(21), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('0')));
    memory.rule(id(22), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('100')));
    const overview = await overviewOf(memory);
    expect(overview.check.status).toBe('contradiction');
    expect(overview.attention.map((row) => row.kind)).toEqual(['clash']);
    expect(overview.check.contradictions).toHaveLength(1);
  });

  it('says what changed in a reading path, and lists a featured comparison', async () => {
    const memory = world();
    const [PATH, COMPARISON] = [id(50), id(51)];
    memory.path(PATH, [{ eventId: HIJRA }, { eventId: BADR }], { title: 'The road to Badr' });
    memory.comparison(COMPARISON, [ALI]);
    expect((await publish(memory.publishDeps, { notes: 'First' })).status).toBe('published');
    memory.clock.ms += 1000;

    // The next revision of the path swaps its two steps; the comparison is left alone.
    const first = memory.tables.reading_path_items ?? [];
    memory.revise('reading_path_versions', PATH, {});
    memory.tables.reading_path_items?.push(
      ...readingPathItemRows(
        PATH,
        2,
        first.map((row, index) => ({
          itemId: String(row.item_id),
          position: 1 - index,
          eventId: String(row.event_id),
          endpoint: null,
          narrative: null,
          perspectiveEntityId: null,
        })),
        [null, null],
      ),
    );
    memory.event(TRUCE, eventVersion(TRUCE, 'The Truce'), { readiness: 'draft' });

    const { changes } = await overviewOf(memory);
    expect(changes.items.map((row) => [row.type, row.title, row.what, row.detail])).toEqual([
      ['reading_path', 'The road to Badr', 'changed', '1 step reordered'],
      ['event', 'The Truce', 'new', null],
    ]);

    memory.update('featured_comparisons', COMPARISON, { readiness: 'draft' });
    expect(
      (await overviewOf(memory)).changes.items.map((row) => [row.type, row.what]),
    ).toContainEqual(['featured_comparison', 'removed']);
  });

  it('counts passages and lists them in what changed, by reference, with their readiness (M54)', async () => {
    const memory = world();
    const [DRAFT, READY] = [id(60), id(61)];
    memory.passage(DRAFT, passageVersion(), [{ eventId: BADR, relation: 'revealed_during' }], {
      readiness: 'draft',
    });
    memory.passage(
      READY,
      passageVersion({ reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 } }),
      [{ eventId: BADR, relation: 'about' }],
      { readiness: 'ready' },
    );
    const before = await overviewOf(memory);
    // The person and the two events, and the one ready passage.
    expect(before).toMatchObject({ ready: 4, drafts: 1 });
    expect(before.changes.items.map((row) => [row.type, row.title, row.what])).toEqual(
      expect.arrayContaining([
        ['passage', 'Qur’an 33:9-10', 'new'],
        ['passage', 'Bukhari 3041', 'new'],
      ]),
    );

    expect((await publish(memory.publishDeps, { notes: 'First' })).status).toBe('published');
    memory.clock.ms += 1000;
    // The ready passage went out with the release; the draft one still waits.
    expect(
      (await overviewOf(memory)).changes.items
        .filter((row) => row.type === 'passage')
        .map((row) => row.title),
    ).toEqual(['Qur’an 33:9-10']);
    memory.revise('passage_versions', READY, { translation: 'He said it again' });
    memory.update('passages', READY, { readiness: 'draft' });
    const after = await overviewOf(memory);
    expect(
      after.changes.items
        .filter((row) => row.type === 'passage')
        .map((row) => [row.title, row.what]),
    ).toEqual([
      ['Bukhari 3041', 'removed'],
      ['Qur’an 33:9-10', 'new'],
    ]);
  });
});
