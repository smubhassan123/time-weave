import { beforeAll, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo/errors';
import type { PublicLinksRepo, Trail } from '@/server/repo/public-links';
import { id } from '@/server/workspace/testing/builders';

import type { PublicDeps } from './deps';
import { noticeOf, resolveLink } from './links';
import type { LinkRef } from './links';
import { ABU_BAKR, ALI, BADR, HIJRA, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

/** An item that was merged away, one that was retired alone, and one nobody ever released. */
const MERGED = id(900);
const RETIRED = id(901);
const UNRELEASED = id(902);
const MERGED_TWICE = id(903);

/** What the repositories know of old links: slugs, a merge, a retired item, and old titles. */
const TRAILS: Record<string, Trail | null> = {
  [`entity:${ALI}`]: { id: ALI, archived: false, pinned: ALI },
  [`entity:${ABU_BAKR}`]: { id: ABU_BAKR, archived: false, pinned: ABU_BAKR },
  'entity:ali': { id: ALI, archived: false, pinned: ALI },
  [`entity:${MERGED}`]: { id: MERGED, archived: true, pinned: ABU_BAKR },
  'entity:old-name': { id: MERGED, archived: true, pinned: ABU_BAKR },
  [`entity:${RETIRED}`]: { id: RETIRED, archived: true, pinned: null },
  [`entity:${UNRELEASED}`]: { id: UNRELEASED, archived: false, pinned: null },
  [`event:${HIJRA}`]: { id: HIJRA, archived: false, pinned: HIJRA },
  [`event:${BADR}`]: { id: BADR, archived: false, pinned: BADR },
  [`event:${MERGED_TWICE}`]: { id: MERGED_TWICE, archived: true, pinned: BADR },
  [`event:${RETIRED}`]: { id: RETIRED, archived: true, pinned: null },
};
const TITLES: Record<string, string> = {
  [`entity:${MERGED}`]: 'Siege of Medina',
  [`event:${MERGED_TWICE}`]: 'Digging of the ditch',
  [`entity:${RETIRED}`]: 'The Lost Tribe',
};

const links: PublicLinksRepo = {
  pinnedAmong: (_release, type, ids) =>
    Promise.resolve(
      new Set(ids.filter((itemId) => TRAILS[`${type}:${itemId}`]?.pinned === itemId)),
    ),
  trail: (_release, type, ref) =>
    Promise.resolve(TRAILS[`${type}:${'id' in ref ? ref.id : ref.slug}`] ?? null),
  lastTitle: (type, itemId) => Promise.resolve(TITLES[`${type}:${itemId}`] ?? null),
};

const notFound = () => new RepoError('not_found', { table: 'releases', operation: 'x' }, 'none');

function withReleases(retired: number[] = [], noCurrent = false): PublicDeps {
  const { repos } = scenario.deps;
  return {
    ...scenario.deps,
    repos: {
      ...repos,
      links,
      release: (number) =>
        retired.includes(number)
          ? Promise.reject(notFound())
          : repos.release(1).then((r) => ({ ...r, number })),
      currentRelease: () => (noCurrent ? Promise.reject(notFound()) : repos.currentRelease()),
    },
  };
}

const life = (ref: string): LinkRef => ({ type: 'entity', ref });
const event = (ref: string, lenient = false): LinkRef => ({
  type: 'event',
  ref,
  ...(lenient ? { lenient: true as const } : {}),
});

describe('where an address leads', () => {
  it('is nowhere new when the release has the items by their ids', async () => {
    const resolved = await resolveLink(withReleases(), {
      release: 1,
      refs: [life(ALI), event(HIJRA)],
    });
    expect(resolved).toMatchObject({ kind: 'open', ids: [ALI, HIJRA] });
  });

  it('follows only the items the release does not have by their ids', async () => {
    const trail = vi.spyOn(links, 'trail');
    await resolveLink(withReleases(), { release: 1, refs: [life(ALI), event(HIJRA), life('ali')] });
    expect(trail).toHaveBeenCalledTimes(1);
    trail.mockRestore();
  });

  describe('edition fallback', () => {
    it('is the latest release, when the one asked for is retired', async () => {
      const resolved = await resolveLink(withReleases([4]), { release: 4, refs: [life(ALI)] });
      expect(resolved).toEqual({ kind: 'retired', current: 1 });
    });

    it('is a 404 when there is no release at all', async () => {
      const resolved = await resolveLink(withReleases([4], true), {
        release: 4,
        refs: [life(ALI)],
      });
      expect(resolved).toEqual({ kind: 'unknown' });
    });

    it('does not hide a failure that is not a missing release', async () => {
      const deps = withReleases();
      const failing: PublicDeps = {
        ...deps,
        repos: { ...deps.repos, release: () => Promise.reject(new Error('the database is down')) },
      };
      await expect(resolveLink(failing, { release: 4, refs: [] })).rejects.toThrow('database');
    });
  });

  describe('slug redirects', () => {
    it('maps a slug to the id of the item', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [life('ali')] })).toEqual({
        kind: 'redirect',
        release: 1,
        ids: [ALI],
        moved: null,
      });
    });

    it('maps every slug of an address and leaves the ids as they are', async () => {
      expect(
        await resolveLink(withReleases(), { release: 1, refs: [life('ali'), life(ABU_BAKR)] }),
      ).toMatchObject({ kind: 'redirect', ids: [ALI, ABU_BAKR], moved: null });
    });

    it('is a 404 for a slug no item has', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [life('nobody')] })).toEqual({
        kind: 'unknown',
      });
    });

    it('is a 404 for a name that is neither an id nor a slug', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [life('Not A Slug')] })).toEqual(
        {
          kind: 'unknown',
        },
      );
    });
  });

  describe('merged items', () => {
    it('leads to the item it was merged into, and names the one that was asked for', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [life(MERGED)] })).toEqual({
        kind: 'redirect',
        release: 1,
        ids: [ABU_BAKR],
        moved: { type: 'entity', id: MERGED },
      });
      expect(
        await resolveLink(withReleases(), { release: 1, refs: [event(MERGED_TWICE)] }),
      ).toEqual({
        kind: 'redirect',
        release: 1,
        ids: [BADR],
        moved: { type: 'event', id: MERGED_TWICE },
      });
    });

    it('names the slug of a merged item the same way', async () => {
      expect(
        await resolveLink(withReleases(), { release: 1, refs: [life('old-name')] }),
      ).toMatchObject({ kind: 'redirect', ids: [ABU_BAKR], moved: { type: 'entity', id: MERGED } });
    });

    it('names the first merge of an address with several', async () => {
      const resolved = await resolveLink(withReleases(), {
        release: 1,
        refs: [life(ALI), life(MERGED), event(MERGED_TWICE)],
      });
      expect(resolved).toEqual({
        kind: 'redirect',
        release: 1,
        ids: [ALI, ABU_BAKR, BADR],
        moved: { type: 'entity', id: MERGED },
      });
    });
  });

  describe('retired items', () => {
    it('say so, with the name they had, instead of a missing page', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [life(RETIRED)] })).toEqual({
        kind: 'archived',
        type: 'entity',
        title: 'The Lost Tribe',
      });
    });

    it('are a 404 when no release ever had them, or they were never retired', async () => {
      expect(await resolveLink(withReleases(), { release: 1, refs: [event(RETIRED)] })).toEqual({
        kind: 'unknown',
      });
      expect(await resolveLink(withReleases(), { release: 1, refs: [life(UNRELEASED)] })).toEqual({
        kind: 'unknown',
      });
    });
  });

  describe('items a page can do without', () => {
    it('stay as written when the release has not got them', async () => {
      expect(
        await resolveLink(withReleases(), {
          release: 1,
          refs: [life(ALI), event(RETIRED, true), event(id(950), true)],
        }),
      ).toMatchObject({ kind: 'open', ids: [ALI, RETIRED, id(950)] });
    });

    it('still follow a merge, and still refuse a name that is no id', async () => {
      expect(
        await resolveLink(withReleases(), {
          release: 1,
          refs: [life(ALI), event(MERGED_TWICE, true)],
        }),
      ).toMatchObject({ kind: 'redirect', ids: [ALI, BADR] });
      expect(
        await resolveLink(withReleases(), {
          release: 1,
          refs: [life(ALI), event('nothing', true)],
        }),
      ).toEqual({ kind: 'unknown' });
    });
  });
});

describe('the notice of a redirect', () => {
  const noticeFor = (query: Record<string, unknown>) =>
    noticeOf(withReleases(), scenario.release, query);

  it('says the edition was retired', async () => {
    expect(await noticeFor({ notice: 'edition' })).toEqual({ edition: true, moved: null });
  });

  it('names the old item, in its last title, and the one it was merged into, linked', async () => {
    expect(await noticeFor({ moved: `entity:${MERGED}` })).toEqual({
      edition: false,
      moved: {
        from: 'Siege of Medina',
        to: { title: 'Abu Bakr', href: `/r/1/lives/${ABU_BAKR}` },
      },
    });
    expect(await noticeFor({ moved: `event:${MERGED_TWICE}`, notice: 'edition' })).toEqual({
      edition: true,
      moved: {
        from: 'Digging of the ditch',
        to: { title: 'The Battle of Badr', href: `/r/1/events/${BADR}` },
      },
    });
  });

  it('shows nothing for a notice the data does not bear out', async () => {
    // Still in this release, never released, retired alone, or not an id at all.
    for (const moved of [`entity:${ALI}`, `entity:${id(990)}`, `entity:${RETIRED}`, 'entity:ali']) {
      expect(await noticeFor({ moved })).toBeNull();
    }
  });

  it('is nothing when the address carries no notice, and ignores everything else in it', async () => {
    expect(await noticeFor({})).toBeNull();
    expect(await noticeFor({ zoom: '3', notice: 'something', entities: [ALI] })).toBeNull();
  });
});
