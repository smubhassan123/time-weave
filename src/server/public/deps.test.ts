import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ previewRepos: vi.fn(), publicRepos: vi.fn() }));
vi.mock('@/server/preview', () => ({ previewRepos: () => mocks.previewRepos() as unknown }));
vi.mock('@/server/repo/public-reads', () => ({
  publicRepos: () => mocks.publicRepos() as unknown,
}));
vi.mock('@/server/env', () => ({ serverEnv: () => ({ supabaseServiceRoleKey: 'service-key' }) }));

const { pinnedRelease, releaseDeps } = await import('./deps');

const PUBLISHED = { release: vi.fn(), name: 'published' };
const PREVIEW = { release: vi.fn(), name: 'preview' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.publicRepos.mockReturnValue(PUBLISHED);
  mocks.previewRepos.mockResolvedValue(PREVIEW);
});

describe('the repositories of a release', () => {
  it('are the published ones for a published release, without building the preview', async () => {
    expect((await releaseDeps(4)).repos).toBe(PUBLISHED);
    expect(mocks.previewRepos).not.toHaveBeenCalled();
  });

  it('are the preview’s for release 0, which is refused for anyone but the author', async () => {
    expect((await releaseDeps(0)).repos).toBe(PREVIEW);
    expect(mocks.publicRepos).not.toHaveBeenCalled();
    mocks.previewRepos.mockRejectedValue(new Error('UNAUTHENTICATED'));
    await expect(releaseDeps(0)).rejects.toThrow('UNAUTHENTICATED');
    await expect(pinnedRelease(0)).rejects.toThrow('UNAUTHENTICATED');
  });

  it('sign cursors with one key for both', async () => {
    expect((await releaseDeps(0)).cursorKey).toEqual((await releaseDeps(4)).cursorKey);
  });

  it('give the release the same repositories read', async () => {
    const release = { number: 0 };
    PREVIEW.release.mockResolvedValue(release);
    const pinned = await pinnedRelease(0);
    expect(pinned.release).toBe(release);
    expect(PREVIEW.release).toHaveBeenCalledWith(0);
  });
});
