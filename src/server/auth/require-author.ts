import 'server-only';

import { isAuthApiError, isAuthSessionMissingError } from '@supabase/supabase-js';

import { AppError } from '@/server/http/errors';
import { createAuthorRepo } from '@/server/repo';
import { createSessionClient } from '@/server/supabase/session-client';
import type { SessionClient } from '@/server/supabase/session-client';

/** The signed-in author, with the session-bound client their requests run on (ADR 0004). */
export interface Author {
  readonly userId: string;
  readonly db: SessionClient;
}

/**
 * The one author check (ADR 0004): every author route and page goes through it before doing
 * anything else. No valid session is `unauthorized`; a signed-in user who is not the author is
 * `forbidden`. The database's row-level security stays the backstop.
 *
 * `getUser()` asks Supabase Auth to validate the token, rather than trusting the cookie.
 */
export async function requireAuthor(): Promise<Author> {
  const db = await createSessionClient();
  const { data, error } = await db.auth.getUser();
  if (error !== null) {
    // No session, or a token Supabase Auth refused, is the caller's to fix. Anything else (Auth
    // unreachable) is a server failure, not a reason to send the author to sign in again.
    if (isAuthSessionMissingError(error) || isAuthApiError(error)) {
      throw new AppError('unauthorized', 'Sign in as the author to continue.');
    }
    throw error;
  }
  if (!(await createAuthorRepo(db).isAuthor())) {
    throw new AppError('forbidden', 'Only the author can do this.');
  }
  return { userId: data.user.id, db };
}
