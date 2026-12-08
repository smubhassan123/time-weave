import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Author } from '@/server/auth/require-author';
import { AppError } from '@/server/http/errors';
import type * as RepoNamespace from '@/server/repo';
import type { PublicRepos } from '@/server/repo/public-reads';

import type { Preview } from './preview';

import { currentPreview, previewRepos } from './index';

const requireAuthor = vi.hoisted(() => vi.fn<() => Promise<Author>>());
vi.mock('@/server/auth/require-author', () => ({ requireAuthor: () => requireAuthor() }));
const readPreview = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<Preview>>());
vi.mock('./preview', () => ({ readPreview: (...args: unknown[]) => readPreview(...args) }));
const includeDraftsSetting = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('./include-drafts', () => ({
  includeDraftsSetting: () => includeDraftsSetting(),
  INCLUDE_DRAFTS_COOKIE: 'tw_preview_drafts',
  saveIncludeDrafts: vi.fn(),
}));
type RepoModule = typeof RepoNamespace;
const createRepositories = vi.hoisted(() => vi.fn());
vi.mock('@/server/repo', async (importOriginal) => ({
  ...(await importOriginal<RepoModule>()),
  createRepositories: (...args: unknown[]) => createRepositories(...args) as unknown,
  createServiceRoleAttachmentRepo: () => ({ download: vi.fn() }),
}));

const AUTHOR = { userId: 'user-1', db: {} } as unknown as Author;
const REPOS = { release: vi.fn() } as unknown as PublicRepos;
const READY: Preview = { status: 'ready', includeDrafts: true, updatedAt: 'now', repos: REPOS };

beforeEach(() => {
  requireAuthor.mockReset();
  readPreview.mockReset();
  includeDraftsSetting.mockReset();
  createRepositories.mockReset();
  createRepositories.mockReturnValue({ workspaceEdits: { listRecent: () => Promise.resolve([]) } });
  includeDraftsSetting.mockResolvedValue(true);
});

describe('the preview repositories', () => {
  it('refuse a visitor who is not signed in, and read nothing of the workspace', async () => {
    requireAuthor.mockRejectedValue(new AppError('unauthorized', 'Sign in.'));
    await expect(previewRepos()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(createRepositories).not.toHaveBeenCalled();
    expect(readPreview).not.toHaveBeenCalled();
  });

  it('refuse a signed-in user who is not the author', async () => {
    requireAuthor.mockRejectedValue(new AppError('forbidden', 'Not you.'));
    await expect(previewRepos()).rejects.toMatchObject({ code: 'forbidden' });
    expect(readPreview).not.toHaveBeenCalled();
  });

  it('are the plan’s for the author, with the author’s own drafts setting', async () => {
    requireAuthor.mockResolvedValue(AUTHOR);
    includeDraftsSetting.mockResolvedValue(false);
    readPreview.mockResolvedValue({ ...READY, includeDrafts: false });
    await expect(previewRepos()).resolves.toBe(REPOS);
    expect(createRepositories).toHaveBeenCalledWith(AUTHOR.db);
    expect(readPreview).toHaveBeenCalledWith(expect.anything(), false);
  });

  it('are refused as a conflict while the workspace is blocked, which the pages show instead', async () => {
    requireAuthor.mockResolvedValue(AUTHOR);
    readPreview.mockResolvedValue({
      status: 'blocked',
      includeDrafts: true,
      updatedAt: 'now',
      check: { status: 'invalid', problems: [], contradictions: [], pendingRuleIds: [] },
    });
    await expect(previewRepos()).rejects.toMatchObject({ code: 'conflict' });
  });
});

describe('the current preview', () => {
  it('uses the author it is given, and asks nobody again', async () => {
    readPreview.mockResolvedValue(READY);
    await expect(currentPreview(AUTHOR)).resolves.toBe(READY);
    expect(requireAuthor).not.toHaveBeenCalled();
  });

  it('keys the plan by the id of the newest workspace edit', async () => {
    requireAuthor.mockResolvedValue(AUTHOR);
    createRepositories.mockReturnValue({
      workspaceEdits: {
        listRecent: (limit: number) => Promise.resolve(limit === 1 ? [{ id: 'edit-9' }] : []),
      },
    });
    readPreview.mockResolvedValue(READY);
    await currentPreview();
    const [source] = readPreview.mock.calls[0] as [{ newestEdit: () => Promise<string | null> }];
    await expect(source.newestEdit()).resolves.toBe('edit-9');
  });
});
