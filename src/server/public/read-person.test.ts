import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import { getLifePerson, getLifeUndated } from './read-person';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  person: vi.fn(),
  undated: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
}));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./person', () => ({ getPerson: mocks.person }));
vi.mock('./undated', () => ({ getUndated: mocks.undated }));

const notFound = () => new RepoError('not_found', { table: 'releases', operation: 'x' }, 'none');

describe('the person pages’ data of a release', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.person.mockReset();
    mocks.undated.mockReset();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
  });

  it('reads a person in the pinned release, kept per release', async () => {
    mocks.person.mockResolvedValue({ release: 3 });
    expect(await getLifePerson(3, 'life')).toEqual({ release: 3 });
    expect(mocks.pinned).toHaveBeenCalledWith(3);
    expect(mocks.person).toHaveBeenCalledWith('deps', 'release-3', 'life');
    expect(mocks.keys).toContainEqual(['person', 'local']);
  });

  it('reads the undated events of a life in the pinned release, kept per release', async () => {
    mocks.undated.mockResolvedValue({ release: 3 });
    expect(await getLifeUndated(3, 'life')).toEqual({ release: 3 });
    expect(mocks.undated).toHaveBeenCalledWith('deps', 'release-3', 'life');
    expect(mocks.keys).toContainEqual(['undated', 'local']);
  });

  it('is null for a release or a life that is not there', async () => {
    mocks.pinned.mockRejectedValue(notFound());
    expect(await getLifePerson(9, 'life')).toBeNull();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
    mocks.undated.mockRejectedValue(notFound());
    expect(await getLifeUndated(3, 'life')).toBeNull();
  });

  it('does not hide a failure that is not a missing item', async () => {
    mocks.person.mockRejectedValue(new Error('database is down'));
    await expect(getLifePerson(3, 'life')).rejects.toThrow('database is down');
  });
});
