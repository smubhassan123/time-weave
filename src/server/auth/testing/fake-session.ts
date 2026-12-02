import 'server-only';

import { AuthApiError } from '@supabase/supabase-js';
import type { AuthError, User, UserResponse } from '@supabase/supabase-js';
import { vi } from 'vitest';

import type { SessionClient } from '@/server/supabase/session-client';

/** Who is behind the session cookie. */
export type Visitor = 'anonymous' | 'other-user' | 'author';

export const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000a1';

/**
 * A stand-in for the session client that answers the way Supabase does for each kind of
 * visitor: `auth.getUser()` fails without a session, and `is_author()` is true only for the
 * author. `signInWithPassword` accepts exactly `password` for this visitor.
 */
export function fakeSession(visitor: Visitor, password = 'correct-password') {
  const signedIn = visitor !== 'anonymous';
  const getUser = vi.fn((): Promise<UserResponse> =>
    Promise.resolve(
      signedIn
        ? { data: { user: { id: FAKE_USER_ID } as User }, error: null }
        : {
            data: { user: null },
            error: new AuthApiError('Auth session missing!', 400, 'session_not_found'),
          },
    ),
  );
  const rpc = vi.fn((_name: string) =>
    Promise.resolve({ data: visitor === 'author', error: null }),
  );
  const signInWithPassword = vi.fn(
    (credentials: {
      email: string;
      password: string;
    }): Promise<{ data: object; error: AuthError | null }> =>
      Promise.resolve(
        credentials.password === password && signedIn
          ? { data: {}, error: null }
          : {
              data: {},
              error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
            },
      ),
  );
  const signOut = vi.fn(() => Promise.resolve({ error: null }));
  const db = { auth: { getUser, signInWithPassword, signOut }, rpc } as unknown as SessionClient;
  return { db, getUser, rpc, signInWithPassword, signOut };
}
