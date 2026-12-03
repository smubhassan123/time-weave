import { describe, expect, it } from 'vitest';

import { publish } from '@/server/release/publish';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { endpointDateAt, instant } from '@/server/release/testing/rules';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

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
    expect(overview.changes.items.map((row) => [row.title, row.what])).toEqual([
      ['Ali', 'new'],
      ['The Battle of Badr', 'new'],
      ['The Hijra', 'new'],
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

  it('puts a contradiction in the attention list, and counts the check the same way', async () => {
    const memory = world();
    memory.rule(id(21), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('0')));
    memory.rule(id(22), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('100')));
    const overview = await overviewOf(memory);
    expect(overview.check.status).toBe('contradiction');
    expect(overview.attention.map((row) => row.kind)).toEqual(['clash']);
    expect(overview.check.contradictions).toHaveLength(1);
  });
});
