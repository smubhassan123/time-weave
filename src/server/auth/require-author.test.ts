import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/server/http/errors';

import { requireAuthor } from './require-author';
import { FAKE_USER_ID, fakeSession } from './testing/fake-session';
import type { Visitor } from './testing/fake-session';

const createSessionClient = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('@/server/supabase/session-client', () => ({
  createSessionClient: () => createSessionClient(),
}));

function visit(visitor: Visitor) {
  const session = fakeSession(visitor);
  createSessionClient.mockResolvedValue(session.db);
  return session;
}

describe('requireAuthor', () => {
  beforeEach(() => {
    createSessionClient.mockReset();
  });

  it('refuses a visitor with no session as unauthorized, without asking whether they are the author', async () => {
    const session = visit('anonymous');
    await expect(requireAuthor()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(session.rpc).not.toHaveBeenCalled();
  });

  it('refuses a signed-in user who is not the author as forbidden', async () => {
    visit('other-user');
    await expect(requireAuthor()).rejects.toMatchObject({ code: 'forbidden' });
    await expect(requireAuthor()).rejects.toBeInstanceOf(AppError);
  });

  it('lets the author through, with their id and the client their requests run on', async () => {
    const session = visit('author');
    await expect(requireAuthor()).resolves.toEqual({ userId: FAKE_USER_ID, db: session.db });
    expect(session.rpc).toHaveBeenCalledWith('is_author');
  });

  it('asks Supabase Auth to validate the token rather than trusting the cookie', async () => {
    const session = visit('author');
    await requireAuthor();
    expect(session.getUser).toHaveBeenCalledOnce();
  });
});
