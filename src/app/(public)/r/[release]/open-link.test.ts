import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LinkNotice } from '@/shared/model';

import { openLink } from './open-link';

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  notice: vi.fn(),
  deps: vi.fn(),
  author: vi.fn(),
}));
vi.mock('@/server/auth', () => ({ requireAuthorPage: () => mocks.author() as unknown }));
vi.mock('@/server/public/links', () => ({ resolveLink: mocks.resolve, noticeOf: mocks.notice }));
vi.mock('@/server/public/deps', () => ({
  releaseDeps: (release: number) => mocks.deps(release) as unknown,
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  permanentRedirect: (to: string) => {
    throw new Error(`PERMANENT ${to}`);
  },
}));

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const OLD = '00000000-0000-4000-8000-00000000000c';

/** A page at `/r/{release}/lives/{id}` with a query of its own. */
const open = (query: Record<string, string | string[] | undefined>, release = '7') =>
  openLink({
    release,
    query,
    refs: [{ type: 'entity', ref: 'ali' }],
    address: (to, [id]) => ({ pathname: `/r/${String(to)}/lives/${id}`, query }),
  });

beforeEach(() => {
  mocks.resolve.mockReset();
  mocks.notice.mockReset();
  mocks.deps.mockReset();
  mocks.author.mockReset();
  mocks.deps.mockReturnValue({});
});

describe('opening a link', () => {
  it('reads the release and the ids it resolved, with the notice the address carries', async () => {
    const notice: LinkNotice = { edition: true, moved: null };
    mocks.resolve.mockResolvedValue({ kind: 'open', release: { number: 7 }, ids: [A] });
    mocks.notice.mockResolvedValue(notice);
    await expect(open({ notice: 'edition' })).resolves.toEqual({
      kind: 'open',
      release: 7,
      ids: [A],
      notice,
    });
    expect(mocks.resolve).toHaveBeenCalledWith(
      {},
      { release: 7, refs: [{ type: 'entity', ref: 'ali' }] },
    );
    expect(mocks.notice).toHaveBeenCalledWith({}, { number: 7 }, { notice: 'edition' });
  });

  it('reads the preview through the dependencies of release 0, from its own segment', async () => {
    const deps = { preview: true };
    mocks.deps.mockReturnValue(deps);
    mocks.resolve.mockResolvedValue({ kind: 'open', release: { number: 0 }, ids: [A] });
    mocks.notice.mockResolvedValue(null);
    await expect(open({}, 'preview')).resolves.toMatchObject({ kind: 'open', release: 0 });
    expect(mocks.author).toHaveBeenCalledTimes(1);
    expect(mocks.deps).toHaveBeenCalledWith(0);
    expect(mocks.resolve).toHaveBeenCalledWith(deps, expect.objectContaining({ release: 0 }));
    expect(mocks.notice).toHaveBeenCalledWith(deps, { number: 0 }, {});
  });

  it('sends a visitor who is not the author to sign in, before anything is read', async () => {
    mocks.author.mockRejectedValue(new Error('REDIRECT /author/sign-in'));
    await expect(open({}, 'preview')).rejects.toThrow('REDIRECT /author/sign-in');
    expect(mocks.deps).not.toHaveBeenCalled();
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it('never asks for the author when a published release is read', async () => {
    mocks.resolve.mockResolvedValue({ kind: 'open', release: { number: 7 }, ids: [A] });
    mocks.notice.mockResolvedValue(null);
    await open({});
    expect(mocks.author).not.toHaveBeenCalled();
  });

  it('is a 404 for the number 0, which is not the preview’s address', async () => {
    await expect(open({}, '0')).rejects.toThrow('NOT_FOUND');
    expect(mocks.deps).not.toHaveBeenCalled();
  });

  it('is a 404 for a release that is not a number, without asking anyone', async () => {
    await expect(open({}, 'latest')).rejects.toThrow('NOT_FOUND');
    await expect(open({}, '07')).rejects.toThrow('NOT_FOUND');
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it('is a 404 for an item no release had', async () => {
    mocks.resolve.mockResolvedValue({ kind: 'unknown' });
    await expect(open({})).rejects.toThrow('NOT_FOUND');
  });

  it('answers a retired item with its page, not a redirect', async () => {
    mocks.resolve.mockResolvedValue({ kind: 'archived', type: 'event', title: 'The Lost Tribe' });
    await expect(open({})).resolves.toEqual({
      kind: 'archived',
      type: 'event',
      title: 'The Lost Tribe',
    });
  });

  describe('a retired edition', () => {
    it('redirects to the same address in the latest edition, with a notice and the query kept', async () => {
      mocks.resolve.mockResolvedValue({ kind: 'retired', current: 12 });
      await expect(open({ as: B, dates: 'ce' }, '3')).rejects.toThrow(
        `REDIRECT /r/12/lives/ali?as=${B}&dates=ce&notice=edition`,
      );
    });
  });

  describe('a slug', () => {
    it('redirects for good to the id, with no notice', async () => {
      mocks.resolve.mockResolvedValue({ kind: 'redirect', release: 7, ids: [A], moved: null });
      await expect(open({ dates: 'ce' })).rejects.toThrow(`PERMANENT /r/7/lives/${A}?dates=ce`);
    });
  });

  describe('a merged item', () => {
    it('redirects to the item it was merged into, naming the old one', async () => {
      mocks.resolve.mockResolvedValue({
        kind: 'redirect',
        release: 7,
        ids: [A],
        moved: { type: 'entity', id: OLD },
      });
      await expect(open({})).rejects.toThrow(`REDIRECT /r/7/lives/${A}?moved=entity%3A${OLD}`);
    });

    it('keeps the notice of the edition and replaces an older merge notice', async () => {
      mocks.resolve.mockResolvedValue({
        kind: 'redirect',
        release: 7,
        ids: [A],
        moved: { type: 'event', id: OLD },
      });
      await expect(open({ notice: 'edition', moved: `entity:${B}` })).rejects.toThrow(
        `REDIRECT /r/7/lives/${A}?notice=edition&moved=event%3A${OLD}`,
      );
    });
  });
});
