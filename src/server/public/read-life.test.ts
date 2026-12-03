import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import { getLifeContents, getLifeEvent } from './read-life';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  contents: vi.fn(),
  event: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
}));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./reading', () => ({
  getReadingContents: mocks.contents,
  getReadingEvent: mocks.event,
}));

const notFound = () => new RepoError('not_found', { table: 'releases', operation: 'x' }, 'none');

describe('the reading data of a release', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.contents.mockReset();
    mocks.event.mockReset();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
  });

  it('reads the contents of a life in the pinned release, kept per release', async () => {
    mocks.contents.mockResolvedValue({ release: 3 });
    expect(await getLifeContents(3, 'life', 'telling')).toEqual({ release: 3 });
    expect(mocks.pinned).toHaveBeenCalledWith(3);
    expect(mocks.contents).toHaveBeenCalledWith('deps', 'release-3', 'life', 'telling');
    expect(mocks.keys).toContainEqual(['reading-contents']);
  });

  it('reads one event of a life in the pinned release, kept per release', async () => {
    mocks.event.mockResolvedValue({ release: 3 });
    expect(await getLifeEvent(3, 'life', 'event')).toEqual({ release: 3 });
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-3', 'life', 'event');
    expect(mocks.keys).toContainEqual(['reading-event']);
  });

  it('is null for a release, life, or event that is not there', async () => {
    mocks.pinned.mockRejectedValue(notFound());
    expect(await getLifeContents(9, 'life', 'time')).toBeNull();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
    mocks.event.mockRejectedValue(notFound());
    expect(await getLifeEvent(3, 'life', 'event')).toBeNull();
  });

  it('does not hide a failure that is not a missing item', async () => {
    mocks.contents.mockRejectedValue(new Error('database is down'));
    await expect(getLifeContents(3, 'life', 'time')).rejects.toThrow('database is down');
  });
});
