import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { signIn, signInErrorSchema, signOut } from './sign-in';
import { fakeSession } from './testing/fake-session';
import type { Visitor } from './testing/fake-session';

const createSessionClient = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('@/server/supabase/session-client', () => ({
  createSessionClient: () => createSessionClient(),
}));

const CREDENTIALS = { email: 'author@example.com', password: 'correct-password' };

function visit(visitor: Visitor) {
  const session = fakeSession(visitor);
  createSessionClient.mockResolvedValue(session.db);
  return session;
}

beforeEach(() => {
  createSessionClient.mockReset();
});

describe('signIn', () => {
  it.each([
    ['no email', { password: 'x' }],
    ['an email that is not one', { email: 'not-an-email', password: 'x' }],
    ['no password', { email: 'a@example.com', password: '' }],
    ['an unknown field', { ...CREDENTIALS, remember: true }],
    ['nothing', null],
  ])('refuses %s as input, without calling Supabase', async (_name, input) => {
    const session = visit('author');
    await expect(signIn(input)).resolves.toEqual({ ok: false, error: 'input' });
    expect(session.signInWithPassword).not.toHaveBeenCalled();
  });

  it('signs the author in with the trimmed email and the password exactly as typed', async () => {
    const session = fakeSession('author', ' pass word ');
    createSessionClient.mockResolvedValue(session.db);
    await expect(
      signIn({ email: '  author@example.com ', password: ' pass word ' }),
    ).resolves.toEqual({ ok: true });
    expect(session.signInWithPassword).toHaveBeenCalledWith({
      email: 'author@example.com',
      password: ' pass word ',
    });
    expect(session.signOut).not.toHaveBeenCalled();
  });

  it('refuses a wrong password', async () => {
    const session = visit('author');
    await expect(signIn({ ...CREDENTIALS, password: 'wrong' })).resolves.toEqual({
      ok: false,
      error: 'refused',
    });
    expect(session.rpc).not.toHaveBeenCalled();
  });

  it('signs a user who is not the author out again, and refuses them the same way', async () => {
    const wrongPassword = visit('author');
    const refusedForPassword = await signIn({ ...CREDENTIALS, password: 'wrong' });
    expect(wrongPassword.signOut).not.toHaveBeenCalled();

    const other = visit('other-user');
    const refusedForRole = await signIn(CREDENTIALS);
    expect(other.signOut).toHaveBeenCalledOnce();
    expect(refusedForRole).toEqual({ ok: false, error: 'refused' });
    expect(refusedForRole).toEqual(refusedForPassword);
  });

  it('does not call a failure of Supabase itself a wrong password', async () => {
    const session = visit('author');
    session.signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: new AuthRetryableFetchError('fetch failed', 0),
    });
    await expect(signIn(CREDENTIALS)).rejects.toBeInstanceOf(AuthRetryableFetchError);
  });

  it('shows one message for both refusals, and a different one for bad input', () => {
    expect(signInErrorSchema.options).toEqual(['input', 'refused']);
    expect(strings.author.signIn.errors.refused).not.toBe(strings.author.signIn.errors.input);
  });
});

describe('signOut', () => {
  it('ends the session', async () => {
    const session = visit('author');
    await signOut();
    expect(session.signOut).toHaveBeenCalledOnce();
  });
});
