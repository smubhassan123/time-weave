import 'server-only';

import { z } from 'zod';

/**
 * The server's environment, read and checked in one place (ADR 0004, "The key").
 *
 * None of these variables is `NEXT_PUBLIC_*`: the browser never talks to Supabase, so neither
 * key may reach client code. Error messages name the variables and never print their values.
 */

const REQUIRED = 'is missing or empty';

const nonEmpty = z.string({ error: REQUIRED }).trim().min(1, { error: REQUIRED });

const serverEnvSchema = z
  .object({
    SUPABASE_URL: nonEmpty.pipe(
      z.url({ protocol: /^https?$/, error: 'must be a valid http(s) URL' }),
    ),
    SUPABASE_ANON_KEY: nonEmpty,
    SUPABASE_SERVICE_ROLE_KEY: nonEmpty,
  })
  .transform((env) => ({
    supabaseUrl: env.SUPABASE_URL,
    supabaseAnonKey: env.SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  }));

export type ServerEnv = Readonly<z.output<typeof serverEnvSchema>>;

/** A `NEXT_PUBLIC_*` name that looks like it carries a secret. */
const PUBLIC_SECRET_NAME = /^NEXT_PUBLIC_.*(SERVICE_ROLE|SECRET)/i;

/** Names (never values) of `NEXT_PUBLIC_*` variables that would expose a Supabase key. */
function leakedPublicVariables(source: Record<string, string | undefined>): string[] {
  const secrets = [source.SUPABASE_ANON_KEY, source.SUPABASE_SERVICE_ROLE_KEY]
    .map((value) => value?.trim())
    .filter((value): value is string => value !== undefined && value !== '');
  return Object.entries(source)
    .filter(
      ([name, value]) =>
        name.startsWith('NEXT_PUBLIC_') &&
        (PUBLIC_SECRET_NAME.test(name) || (value !== undefined && secrets.includes(value.trim()))),
    )
    .map(([name]) => name);
}

/**
 * Validates an environment source (usually `process.env`) and returns the typed values.
 * Throws one error that lists every problem, naming each variable and never its value.
 */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const problems: string[] = [];

  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    for (const issue of result.error.issues) {
      problems.push(`${issue.path.join('.')} ${issue.message}`);
    }
  }
  for (const name of leakedPublicVariables(source)) {
    problems.push(`${name} must not exist: NEXT_PUBLIC_* variables are sent to the browser`);
  }

  if (!result.success || problems.length > 0) {
    throw new Error(
      `Invalid server environment. Fix these variables (see .env.example):\n- ${problems.join('\n- ')}`,
    );
  }
  return Object.freeze(result.data);
}

let cached: ServerEnv | undefined;

/**
 * The validated environment, read from `process.env` on first use. It does not run at import
 * time, so `next build` succeeds without these variables.
 */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
