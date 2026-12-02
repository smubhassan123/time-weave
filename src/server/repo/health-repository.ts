import 'server-only';

import { serviceRoleClient } from '@/server/supabase/service-role-client';

/** How long the database may take to answer before the health check calls it down. */
export const DB_PROBE_TIMEOUT_MS = 3000;

export interface DatabaseProbe {
  readonly ok: boolean;
  readonly latencyMs: number;
}

function timeoutAfter(ms: number): { promise: Promise<never>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('database probe timed out'));
    }, ms);
  });
  return {
    promise,
    cancel: () => {
      clearTimeout(timer);
    },
  };
}

/**
 * One cheap round trip through the service-role client (and so through the database).
 *
 * A head-only query on `authors` (no rows are returned): it reaches Postgres through the API
 * and proves the service-role key is accepted.
 *
 * Never throws and never returns error details: a failure of any kind (missing environment,
 * network, timeout, rejected key) is `ok: false`.
 */
export async function probeDatabase(
  timeoutMs: number = DB_PROBE_TIMEOUT_MS,
): Promise<DatabaseProbe> {
  const started = performance.now();
  const timeout = timeoutAfter(timeoutMs);
  let ok = false;
  try {
    const { error } = await Promise.race([
      serviceRoleClient().from('authors').select('user_id', { head: true }).limit(1),
      timeout.promise,
    ]);
    ok = error === null;
  } catch {
    ok = false;
  } finally {
    timeout.cancel();
  }
  return { ok, latencyMs: Math.round(performance.now() - started) };
}
