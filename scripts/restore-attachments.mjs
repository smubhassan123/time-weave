// `npm run restore:attachments -- backups/<folder>`: uploads the Storage objects of a backup
// (`npm run backup`) into the stack your own `.env` points at, as the last step of restoring to
// a local stack (docs/operations.md). Run by hand; never deployed.
//
// It only writes to this machine: it refuses a SUPABASE_URL that is not local, so a restore
// rehearsal can never overwrite the hosted project's files.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { ATTACHMENTS_DIRECTORY, keyOfObjectPath } from './backup-policy.mjs';
import { restoreObjects } from './backup-run.mjs';
import { isLocalUrl } from './local-db-policy.mjs';
import { setting } from './setting.mjs';

function fail(message) {
  console.error(`[restore] ${message}`);
  process.exit(1);
}

const folder = process.argv[2];
if (folder === undefined || process.argv.length > 3) {
  fail('Usage: npm run restore:attachments -- backups/<folder>');
}
const url = setting('SUPABASE_URL');
const key = setting('SUPABASE_SERVICE_ROLE_KEY');
if (url === undefined || key === undefined) {
  fail('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (of the local stack) in your .env.local.');
}
if (!isLocalUrl(url)) {
  fail('SUPABASE_URL does not point at this machine. This script restores to a local stack only.');
}

let keys;
try {
  const root = join(folder, ATTACHMENTS_DIRECTORY);
  keys = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      keyOfObjectPath(
        `${ATTACHMENTS_DIRECTORY}/${relative(root, join(entry.parentPath, entry.name))}`,
      ),
    )
    .filter((objectKey) => objectKey !== null);
} catch {
  fail(`${join(folder, ATTACHMENTS_DIRECTORY)} could not be read. Is that a backup folder?`);
}

try {
  await restoreObjects(createClient(url, key, { auth: { persistSession: false } }), {
    keys,
    readObject: (objectKey) => readFileSync(join(folder, ATTACHMENTS_DIRECTORY, objectKey)),
    log: (message) => {
      process.stdout.write(`[restore] ${message}\n`);
    },
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
