import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/types';

import { serverEnv } from '../env';
import type { ServerEnv } from '../env';

/**
 * The server's database check, run once when the server starts (`src/instrumentation.ts`, ADR 0006).
 *
 * The environment is validated first and a bad one throws, so a misconfigured server fails fast
 * with the message from `src/server/env.ts`. The database is different: one failed round trip
 * is only logged, because a transient outage must not stop a Vercel cold start. Every request
 * that needs the database still reports its own error.
 */

/** The one table the check reads: it exists from the first release migration (M6), one row. */
const PROBE_TABLE = 'site_state';

const TIMEOUT_MS = 5000;

/** Postgres and PostgREST codes for "the table is not there" (not in the schema cache, undefined). */
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01']);

/** Gateway statuses that mean the API is up but the database behind it is not answering. */
const GATEWAY_STATUSES = new Set([502, 503, 504]);

export type DatabaseReadiness =
  | { status: 'ready' }
  | { status: 'unreachable'; detail: string }
  | { status: 'schema_missing'; detail: string }
  | { status: 'error'; detail: string };

interface ProbeError {
  code?: string | undefined;
  message: string;
}

interface ProbeResponse {
  error: ProbeError | null;
  /** The HTTP status; 0 when no response arrived (connection refused, timeout). */
  status: number;
}

/** The slice of the Supabase client the check uses, so tests can pass a stub. */
export interface ProbeClient {
  from(table: typeof PROBE_TABLE): {
    select(columns: 'singleton'): {
      limit(count: 1): {
        abortSignal(signal: AbortSignal): PromiseLike<ProbeResponse>;
      };
    };
  };
}

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
}

const defaultLogger: Logger = {
  info: (message) => process.stdout.write(`${message}\n`),
  warn: (message) => {
    console.warn(message);
  },
};

function detailOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One round trip: read at most one row of `site_state`. It is a GET and not a HEAD request
 * because postgrest-js drops the error of a failed HEAD request. Never throws.
 */
export async function checkDatabase(
  client: ProbeClient,
  timeoutMs: number = TIMEOUT_MS,
): Promise<DatabaseReadiness> {
  try {
    const { error, status } = await client
      .from(PROBE_TABLE)
      .select('singleton')
      .limit(1)
      .abortSignal(AbortSignal.timeout(timeoutMs));
    if (error === null) {
      return { status: 'ready' };
    }
    const code = error.code ?? '';
    if (MISSING_TABLE_CODES.has(code)) {
      return { status: 'schema_missing', detail: error.message };
    }
    if (status === 0 || GATEWAY_STATUSES.has(status)) {
      return { status: 'unreachable', detail: error.message || `HTTP ${String(status)}` };
    }
    const detail = [`HTTP ${String(status)}`, code, error.message]
      .filter((part) => part !== '')
      .join(' ');
    return { status: 'error', detail };
  } catch (error) {
    return { status: 'unreachable', detail: detailOf(error) };
  }
}

function isLocalHost(url: string): boolean {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The single log line for a result, with the fix when there is one. Never includes a key. */
export function describeReadiness(result: DatabaseReadiness, supabaseUrl: string): string {
  const local = isLocalHost(supabaseUrl);
  const where = local ? 'local' : 'hosted';
  switch (result.status) {
    case 'ready':
      return `[db] ready: ${where} database reachable (${supabaseUrl}).`;
    case 'unreachable':
      return local
        ? `[db] NOT reachable at ${supabaseUrl} (${result.detail}). Start it with \`npm run db:start\` (needs Docker), then reload.`
        : `[db] NOT reachable at ${supabaseUrl} (${result.detail}). Check SUPABASE_URL and the project status in the Supabase dashboard.`;
    case 'schema_missing':
      return local
        ? `[db] reachable at ${supabaseUrl}, but the schema is missing (${result.detail}). Apply the migrations with \`npm run db:reset\`.`
        : `[db] reachable at ${supabaseUrl}, but the schema is missing (${result.detail}). Apply the migrations to the hosted project: run the "Database migrations" workflow, or \`npx supabase db push\`.`;
    case 'error':
      return `[db] reachable at ${supabaseUrl}, but it refused the check (${result.detail}). Check SUPABASE_SERVICE_ROLE_KEY.`;
  }
}

export interface EnsureDatabaseReadyOptions {
  /** Defaults to `serverEnv()`, which throws a clear error for a missing or malformed variable. */
  env?: ServerEnv;
  /** Defaults to a service-role supabase-js client. */
  createProbe?: (env: ServerEnv) => ProbeClient;
  log?: Logger;
}

function createServiceRoleProbe(env: ServerEnv): ProbeClient {
  return createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Validates the environment (throws if it is wrong), checks the database once, and logs one
 * line. A database problem is logged and returned, never thrown.
 */
export async function ensureDatabaseReady(
  options: EnsureDatabaseReadyOptions = {},
): Promise<DatabaseReadiness> {
  const env = options.env ?? serverEnv();
  const log = options.log ?? defaultLogger;
  const probe = (options.createProbe ?? createServiceRoleProbe)(env);

  const result = await checkDatabase(probe);
  const line = describeReadiness(result, env.supabaseUrl);
  if (result.status === 'ready') {
    log.info(line);
  } else {
    log.warn(line);
  }
  return result;
}
