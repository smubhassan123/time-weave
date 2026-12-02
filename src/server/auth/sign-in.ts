import 'server-only';

import { isAuthApiError } from '@supabase/supabase-js';
import { z } from 'zod';

import { createAuthorRepo } from '@/server/repo';
import { createSessionClient } from '@/server/supabase/session-client';
import type { SessionClient } from '@/server/supabase/session-client';

/** What the sign-in form sends. The password is never trimmed or checked beyond being there. */
const credentialsSchema = z.strictObject({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(1),
});

/** The two ways a sign-in ends without a session, as the sign-in page's `?error=` codes. */
export const signInErrorSchema = z.enum(['input', 'refused']);
export type SignInError = z.infer<typeof signInErrorSchema>;

export type SignInResult =
  { readonly ok: true } | { readonly ok: false; readonly error: SignInError };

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
