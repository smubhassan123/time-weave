import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import {
  getCurrentSuggestedWeaves,
  getReleaseSuggestedPeopleWeaves,
} from './current-suggested-weaves';

const mocks = vi.hoisted(() => ({
  currentNumber: vi.fn(),
  pinned: vi.fn(),
  suggested: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
  revalidateTag: vi.fn(),
}));
vi.mock('./release', () => ({ getCurrentReleaseNumber: mocks.currentNumber }));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./suggested-weaves', () => ({ getSuggestedWeaves: mocks.suggested }));

const notFound = () => new RepoError('not_found', { table: 'site_state', operation: 'x' }, 'none');

describe('the current suggested weaves', () => {
  beforeEach(() => {
    mocks.currentNumber.mockReset();
    mocks.pinned.mockReset();
    mocks.suggested.mockReset();
  });

  it('reads the suggested weaves of the live release, kept per release number', async () => {
    mocks.currentNumber.mockResolvedValue({ release: 4 });
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.suggested.mockResolvedValue({ release: 4 });
    expect(await getCurrentSuggestedWeaves()).toEqual({ release: 4 });
    expect(mocks.suggested).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['suggested-weaves', 'v1', 'local']);
  });

  it('keeps weave v2’s suggestions, people only, under their own key, and v1’s as they were', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.suggested.mockResolvedValue({ release: 4 });
    expect(await getReleaseSuggestedPeopleWeaves(4)).toEqual({ release: 4 });
    expect(mocks.suggested).toHaveBeenCalledWith('deps', 'release-4', ['person']);
    expect(mocks.keys).toContainEqual(['suggested-weaves', 'people', 'v1', 'local']);
    // v1 asks for no kind, and its key is the one the data cache already holds.
    mocks.currentNumber.mockResolvedValue({ release: 4 });
    await getCurrentSuggestedWeaves();
    expect(mocks.suggested).toHaveBeenLastCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['suggested-weaves', 'v1', 'local']);
  });

  it('is null before the first release is published', async () => {
    mocks.currentNumber.mockRejectedValue(notFound());
    expect(await getCurrentSuggestedWeaves()).toBeNull();
    expect(mocks.suggested).not.toHaveBeenCalled();
  });

  it('does not hide a failure that is not a missing release', async () => {
    mocks.currentNumber.mockRejectedValue(new Error('database is down'));
    await expect(getCurrentSuggestedWeaves()).rejects.toThrow('database is down');
  });
});
