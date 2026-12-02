import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/server/http/errors';

import { requireAuthorPage } from './require-author-page';

const requireAuthor = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('./require-author', () => ({ requireAuthor: () => requireAuthor() }));

const REDIRECT = 'NEXT_REDIRECT';
const redirect = vi.hoisted(() =>
  vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  }),
);
vi.mock('next/navigation', () => ({ redirect: (path: string) => redirect(path) }));

describe('requireAuthorPage', () => {
  beforeEach(() => {
    requireAuthor.mockReset();
    redirect.mockClear();
  });

  it('returns the author', async () => {
    const author = { userId: 'u', db: {} };
    requireAuthor.mockResolvedValue(author);
    await expect(requireAuthorPage()).resolves.toBe(author);
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each(['unauthorized', 'forbidden'] as const)(
    'sends a %s visitor to the sign-in page',
    async (code) => {
      requireAuthor.mockRejectedValue(new AppError(code, 'No.'));
      await expect(requireAuthorPage()).rejects.toThrow(`${REDIRECT} /author/sign-in`);
    },
  );

  it('does not hide a failure that is not a refusal', async () => {
    requireAuthor.mockRejectedValue(new Error('database down'));
    await expect(requireAuthorPage()).rejects.toThrow('database down');
    expect(redirect).not.toHaveBeenCalled();
  });
});
