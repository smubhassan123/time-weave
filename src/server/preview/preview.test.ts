import { describe, expect, it, vi } from 'vitest';

import { createMemoryRelease } from '@/server/release/testing/memory-release';
import { beforeRule, entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';

import { readPreview } from './preview';
import type { PreviewSource } from './preview';

const [ALI, ALI_LIFE, HIJRA, BADR, DRAFT] = [id(1), id(2), id(10), id(11), id(12)] as const;

/** A workspace with a ready core and a draft event, read through a source that counts its plans. */
function source(newestEdit: () => Promise<string | null>) {
  const world = createMemoryRelease();
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.event(DRAFT, eventVersion(DRAFT, 'A draft'), { readiness: 'draft' });
  world.rule(id(20), beforeRule(HIJRA, BADR));
  const plans = vi.fn();
  const { repos } = world.deps;
  const counted: PreviewSource = {
    repos: {
      ...repos,
      entities: {
        ...repos.entities,
        list: (options) => {
          plans();
          return repos.entities.list(options);
        },
      },
    },
    newestEdit,
    files: { download: () => Promise.resolve(null) },
  };
  return { world, source: counted, plans };
}

/** Each test has editions of its own, because the cache is one per server instance. */
let edition = 0;
const nextEdit = () => `test-edit-${String((edition += 1))}`;

describe('reading the preview', () => {
  it('plans once for the newest edit, however many pages and calls ask', async () => {
    const edit = nextEdit();
    const { source: workspace, plans } = source(() => Promise.resolve(edit));
    const first = await readPreview(workspace, true);
    const second = await readPreview(workspace, true);
    expect(second).toBe(first);
    expect(plans).toHaveBeenCalledTimes(1);
    expect(first.status).toBe('ready');
  });

  it('plans again after a save, which is a new edit', async () => {
    let edit = nextEdit();
    const { source: workspace, plans } = source(() => Promise.resolve(edit));
    await readPreview(workspace, true);
    edit = nextEdit();
    await readPreview(workspace, true);
    await readPreview(workspace, true);
    expect(plans).toHaveBeenCalledTimes(2);
  });

  it('holds a plan for each drafts setting, and the drafts only in the one that includes them', async () => {
    const edit = nextEdit();
    const { source: workspace, plans } = source(() => Promise.resolve(edit));
    const withDrafts = await readPreview(workspace, true);
    const without = await readPreview(workspace, false);
    expect(plans).toHaveBeenCalledTimes(2);
    expect(withDrafts).toMatchObject({ status: 'ready', includeDrafts: true });
    expect(without).toMatchObject({ status: 'ready', includeDrafts: false });
    if (withDrafts.status !== 'ready' || without.status !== 'ready') {
      throw new Error('both are ready');
    }
    const release = await withDrafts.repos.release(0);
    const titles = async (preview: typeof withDrafts) =>
      (await preview.repos.content.eventSummaries(release, [HIJRA, DRAFT])).map((e) => e.title);
    expect(await titles(withDrafts)).toEqual(['The Hijra', 'A draft']);
    expect(await titles(without)).toEqual(['The Hijra']);
  });

  it('stamps the plan with the time it was made', async () => {
    const { source: workspace } = source(() => Promise.resolve(nextEdit()));
    const preview = await readPreview(workspace, true, () => '2026-12-08T10:15:30.000Z');
    expect(preview.updatedAt).toBe('2026-12-08T10:15:30.000Z');
  });

  it('answers a workspace the check blocks with its problems, and asks again next time', async () => {
    const edit = nextEdit();
    const { world, source: workspace, plans } = source(() => Promise.resolve(edit));
    // A rule whose second event is a draft: the release would be missing it.
    world.rule(id(21), beforeRule(HIJRA, DRAFT));
    const blocked = await readPreview(workspace, false);
    expect(blocked.status).toBe('blocked');
    if (blocked.status === 'blocked') {
      expect(blocked.check.status).toBe('invalid');
      expect(blocked.check.problems.length).toBeGreaterThan(0);
    }
    await readPreview(workspace, false);
    expect(plans).toHaveBeenCalledTimes(2);
    // With drafts the same workspace is fine, and that plan is kept.
    expect((await readPreview(workspace, true)).status).toBe('ready');
  });

  it('unblocks when what blocked it is fixed, even if no edit was saved', async () => {
    const edit = nextEdit();
    const { world, source: workspace } = source(() => Promise.resolve(edit));
    world.rule(id(21), beforeRule(HIJRA, DRAFT));
    expect((await readPreview(workspace, false)).status).toBe('blocked');
    world.update('events', DRAFT, { readiness: 'ready' });
    expect((await readPreview(workspace, false)).status).toBe('ready');
  });

  it('reads the roles of the workspace as they stand when the plan is made', async () => {
    const { world, source: workspace } = source(() => Promise.resolve(nextEdit()));
    world.tables.roles = [
      { key: 'knight', label: 'Knight', timing_property: 'exists_during', archived_at: null },
    ];
    const preview = await readPreview(workspace, true);
    if (preview.status !== 'ready') {
      throw new Error('ready');
    }
    const roles = await preview.repos.content.roles(['knight', 'nobody']);
    expect([...roles]).toEqual([['knight', { label: 'Knight', timingProperty: 'exists_during' }]]);
  });
});
