// `npm run dev` runs this first (the `predev` script): bring the local Supabase database up and
// current, so starting the app needs no separate manual step (ADR 0006). It never blocks dev:
// every problem is a warning, and the server reports a database it cannot reach when it starts.
//
//   SKIP_LOCAL_DB=1 npm run dev   skip this step
//
// It also skips when SUPABASE_URL (environment or a .env file) points at a hosted project.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

import { decideLocalDb, readDotenvValue } from './local-db-policy.mjs';

// Next.js's own precedence for `next dev`; the environment beats every file.
const ENV_FILES = ['.env.development.local', '.env.local', '.env.development', '.env'];

function say(message) {
  process.stdout.write(`[db] ${message}\n`);
}

function supabaseUrl() {
  const fromEnv = process.env.SUPABASE_URL;
  if (fromEnv !== undefined && fromEnv.trim() !== '') {
    return fromEnv;
  }
  for (const file of ENV_FILES) {
    if (!existsSync(file)) {
      continue;
    }
    const value = readDotenvValue(readFileSync(file, 'utf8'), 'SUPABASE_URL');
    if (value !== undefined && value.trim() !== '') {
      return value;
    }
  }
  return undefined;
}

/** Runs the pinned Supabase CLI (npm puts node_modules/.bin on PATH). */
function supabase(args, { quiet }) {
  return spawnSync('supabase', args, {
    stdio: quiet ? 'ignore' : 'inherit',
    encoding: 'utf8',
  });
}

function main() {
  const decision = decideLocalDb({
    skipFlag: process.env.SKIP_LOCAL_DB,
    supabaseUrl: supabaseUrl(),
  });
  if (!decision.run) {
    say(`skipped (${decision.reason}).`);
    return;
  }

  const docker = spawnSync('docker', ['info'], { stdio: 'ignore' });
  if (docker.error !== undefined || docker.status !== 0) {
    console.warn(
      '[db] Docker is not available, so the local database was not started. Start Docker, or set SKIP_LOCAL_DB=1 to silence this.',
    );
    return;
  }

  const status = supabase(['status'], { quiet: true });
  if (status.error !== undefined) {
    console.warn('[db] The Supabase CLI was not found. Run `npm ci`, then start the app again.');
    return;
  }

  if (status.status !== 0) {
    say('local Supabase stack is down; starting it (applies supabase/migrations)...');
    if (supabase(['start'], { quiet: false }).status !== 0) {
      console.warn('[db] `supabase start` failed. Fix the error above, or run `npm run db:start`.');
      return;
    }
  }

  say('applying any pending migrations...');
  if (supabase(['migration', 'up'], { quiet: false }).status !== 0) {
    console.warn('[db] `supabase migration up` failed. See the error above.');
    return;
  }
  say('local database is up and current.');
}

main();
