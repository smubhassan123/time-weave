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
//
// It also prunes old releases (M48, ADR 0001), only when asked, and also as a dry run first:
//
//   npm run cleanup -- --prune-releases                  list the releases it would prune
//   npm run cleanup -- --prune-releases --apply          prune them (and delete the uploads)
//   npm run cleanup -- --prune-releases --keep-months 12 --keep-recent 10
//
// It keeps the live release, every release of the last 24 months, and the 20 most recent.
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { parseCleanupArgs } from './cleanup-policy.mjs';
import { runCleanup } from './cleanup-run.mjs';
import { setting } from './setting.mjs';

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
