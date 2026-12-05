// `npm run cleanup`: removes temporary uploads that were never verified, past the retention
// period (plan 13.1, M46). The author runs it by hand, on their own machine, with the service-role
// key from their own `.env`. It is never deployed and never scheduled (ADR 0004).
//
//   npm run cleanup                         list what would be deleted (a dry run: nothing is deleted)
//   npm run cleanup -- --apply              delete it
//   npm run cleanup -- --older-than-days 1  change the retention (the default is 7 days)
//
// A verified file is never touched, and neither is any file an event attaches or a text or a
// release refers to (see scripts/cleanup-policy.mjs and scripts/cleanup-run.mjs).
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { parseCleanupArgs } from './cleanup-policy.mjs';
import { runCleanup } from './cleanup-run.mjs';
import { readDotenvValue } from './local-db-policy.mjs';

// The author's own files; the environment beats them.
const ENV_FILES = ['.env.local', '.env'];

/** A setting from the environment, then from the author's `.env` files. */
function setting(name) {
  const fromEnv = process.env[name];
  if (fromEnv !== undefined && fromEnv.trim() !== '') {
    return fromEnv.trim();
  }
  for (const file of ENV_FILES) {
    if (existsSync(file)) {
      const value = readDotenvValue(readFileSync(file, 'utf8'), name);
      if (value !== undefined && value.trim() !== '') {
        return value.trim();
      }
    }
  }
  return undefined;
}

function fail(message) {
  console.error(`[cleanup] ${message}`);
  process.exit(1);
}

const args = parseCleanupArgs(process.argv.slice(2));
if ('error' in args) {
  fail(args.error);
}
const url = setting('SUPABASE_URL');
const key = setting('SUPABASE_SERVICE_ROLE_KEY');
if (url === undefined || key === undefined) {
  fail('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env.local (or the environment).');
}

try {
  await runCleanup(createClient(url, key, { auth: { persistSession: false } }), args, {
    now: Date.now(),
    log: (message) => {
      process.stdout.write(`[cleanup] ${message}\n`);
    },
    warn: (message) => {
      console.error(`[cleanup] ${message}`);
    },
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
