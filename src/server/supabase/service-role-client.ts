import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { serverEnv } from '@/server/env';
import type { Database } from '@/shared/types';

/**
 * The service-role client (ADR 0004, "The key"). It bypasses row-level security, so this is the
 * only file that creates it, and only repositories in `src/server` import it. Components, route
 * handlers, and other server code call repositories, never the client.
 *
 * It holds no session: nothing is persisted or refreshed, so it never acts as a user.
 */
export type ServiceRoleClient = SupabaseClient<Database>;

let client: ServiceRoleClient | undefined;

/** Created on first use, so importing this file (and `next build`) needs no environment. */
export function serviceRoleClient(): ServiceRoleClient {
  if (client === undefined) {
    const env = serverEnv();
    client = createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}
