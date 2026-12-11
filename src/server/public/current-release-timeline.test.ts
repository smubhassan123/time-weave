import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getReleaseTimeline } from './current-release-timeline';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  timeline: vi.fn(),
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
vi.mock('./release-timeline', () => ({ readReleaseTimeline: mocks.timeline }));

describe('the timeline of a release', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.timeline.mockReset();
  });

  it('reads the timeline of the release with that number, kept per release under its own key', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.timeline.mockResolvedValue({ release: 4, events: [], names: {} });
    expect(await getReleaseTimeline(4)).toEqual({ release: 4, events: [], names: {} });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.timeline).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['release-timeline', 'v1', 'local']);
  });
});
