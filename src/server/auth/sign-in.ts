import 'server-only';

import { isAuthApiError } from '@supabase/supabase-js';
import { z } from 'zod';

import { createRateLimiter } from '@/server/helpers/rate-limit';
import { createAuthorRepo } from '@/server/repo';
import { createSessionClient } from '@/server/supabase/session-client';
import type { SessionClient } from '@/server/supabase/session-client';

/** What the sign-in form sends. The password is never trimmed or checked beyond being there. */
const credentialsSchema = z.strictObject({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(1),
});

/** The ways a sign-in ends without a session, as the sign-in page's `?error=` codes. */
export const signInErrorSchema = z.enum(['input', 'refused', 'too_many']);
export type SignInError = z.infer<typeof signInErrorSchema>;

export type SignInResult =
  { readonly ok: true } | { readonly ok: false; readonly error: SignInError };

/** Sign-in attempts allowed per client address per minute. */
export const SIGN_IN_ATTEMPTS_PER_MINUTE = 5;

const attempts = createRateLimiter({ limit: SIGN_IN_ATTEMPTS_PER_MINUTE, windowMs: 60_000 });

/**
 * Counts one sign-in attempt from `ip` and says whether it may go ahead. Supabase Auth's own limit
 * sees the server's address, not the client's, so this is what stops one client guessing
 * passwords. Like the public limits, it is per server instance and in memory; the platform's
 * firewall rule on `POST /author/sign-in` holds across instances (docs/operations.md).
 */
export function signInAllowed(ip: string, now: number = Date.now()): boolean {
  return attempts.check(ip, now).allowed;
}

/**
 * Signs in with a password (ADR 0004, ADR 0006), through the session client, which sets the
 * session cookie. Only the author may stay signed in: any other user who signs in is signed out
 * again at once. A wrong password and a user who is not the author end the same way
 * (`refused`), so the answer never says which emails exist.
 *
 * There is no sign-up call anywhere: the author's user is created by the owner (ADR 0006).
 */
export async function signIn(input: unknown): Promise<SignInResult> {
  const credentials = credentialsSchema.safeParse(input);
  if (!credentials.success) {
    return { ok: false, error: 'input' };
  }
  const db = await createSessionClient();
  const { error } = await db.auth.signInWithPassword(credentials.data);
  if (error !== null) {
    if (isAuthApiError(error)) {
      return { ok: false, error: 'refused' };
    }
    throw error;
  }
  if (!(await createAuthorRepo(db).isAuthor())) {
    await signOutOf(db);
    return { ok: false, error: 'refused' };
  }
  return { ok: true };
}

/** Ends the session and clears its cookie. */
export async function signOut(): Promise<void> {
  await signOutOf(await createSessionClient());
}

async function signOutOf(db: SessionClient): Promise<void> {
  const { error } = await db.auth.signOut();
  if (error !== null) {
    throw error;
  }
}
