import 'server-only';

import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import { serverEnv } from '@/server/env';
import type { Database } from '@/shared/types';

/**
 * A Supabase client bound to the signed-in user's session (ADR 0004, author routes). It uses the
 * anon key plus the session cookie, so every query runs as the `authenticated` role and
 * row-level security applies. Create one per request: it reads this request's cookies.
 */
export type SessionClient = SupabaseClient<Database>;

export async function createSessionClient(): Promise<SessionClient> {
  const env = serverEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies. That is fine: the route that signs in or out
          // sets them, and a refreshed token is written the next time one of those runs.
        }
      },
    },
  });
}
