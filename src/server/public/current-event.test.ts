import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getReleaseEvent } from './current-event';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  event: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
  revalidateTag: vi.fn(),
}));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./events', () => ({ getEvent: mocks.event }));

describe('the cached reader of an event', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.event.mockReset();
  });

  it('reads the event of the release as no one in particular, kept per release', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.event.mockResolvedValue({ release: 4 });
    expect(await getReleaseEvent(4, 'event-1')).toEqual({ release: 4 });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-4', 'event-1', undefined);
    expect(mocks.keys).toContainEqual(['event', 'v1', 'local']);
  });

  it('does not hide an event that is not in the release', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.event.mockRejectedValue(new Error('not_found'));
    await expect(getReleaseEvent(4, 'event-1')).rejects.toThrow('not_found');
  });
});
