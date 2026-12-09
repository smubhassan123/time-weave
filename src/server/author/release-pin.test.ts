import { describe, expect, it } from 'vitest';

import { publish } from '@/server/release/publish';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import { entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';

import { readEditorPin } from './release-pin';
import { authorRepositories } from './testing/author-repositories';

const [ALI, ALI_LIFE, HIJRA, BADR] = [id(1), id(2), id(10), id(11)] as const;

function world() {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  return memory;
}

describe("the editor's hold of the live release", () => {
  it('is none before the first publish, and for a new item', async () => {
    const repos = authorRepositories(world());
    expect(await readEditorPin(repos, 'event', HIJRA)).toBeNull();
    expect(await readEditorPin(repos, 'event', null)).toBeNull();
  });

  it('says which release readers see, and whether the item differs from it', async () => {
    const memory = world();
    expect((await publish(memory.publishDeps, { notes: null })).status).toBe('published');
    const repos = authorRepositories(memory);
    expect(await readEditorPin(repos, 'event', HIJRA)).toEqual({ release: 1, changed: false });
    expect(await readEditorPin(repos, 'entity', ALI)).toEqual({ release: 1, changed: false });

    memory.revise('event_versions', HIJRA, { title: 'The Migration' });
    expect(await readEditorPin(repos, 'event', HIJRA)).toEqual({ release: 1, changed: true });

    // A draft the release never held has no pin, and a draft the release holds is still pinned.
    memory.event(BADR, eventVersion(BADR, 'Badr'), { readiness: 'draft' });
    expect(await readEditorPin(repos, 'event', BADR)).toBeNull();
    memory.update('events', HIJRA, { readiness: 'draft' });
    expect(await readEditorPin(repos, 'event', HIJRA)).toEqual({ release: 1, changed: true });
  });
});
