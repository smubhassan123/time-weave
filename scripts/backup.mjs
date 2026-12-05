// `npm run backup`: takes a full backup of the app, by hand, on the author's own machine (plan
// 13.1, M48; ADR 0004). It is never deployed and never scheduled. It needs, from your own `.env`:
//
//   SUPABASE_DB_URL              the database's connection string (Supabase dashboard, Connect)
//   SUPABASE_URL                 the project's URL
//   SUPABASE_SERVICE_ROLE_KEY    the service-role key, to read the private attachments bucket
//
// and Docker running (the Supabase CLI runs pg_dump in a container). It writes
// `backups/<UTC time>/`: roles.sql, schema.sql, data.sql, every Storage object under
// attachments/, and manifest.json. docs/operations.md says how to restore it and check it.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import {
  BACKUPS_DIRECTORY,
  MANIFEST_FILE,
  backupFolderName,
  describeDatabase,
  dumpPlan,
} from './backup-policy.mjs';
import { backupObjects } from './backup-run.mjs';
import { setting } from './setting.mjs';

function say(message) {
  process.stdout.write(`[backup] ${message}\n`);
}

function fail(message) {
  console.error(`[backup] ${message}`);
  process.exit(1);
}

const databaseUrl = setting('SUPABASE_DB_URL');
const url = setting('SUPABASE_URL');
const key = setting('SUPABASE_SERVICE_ROLE_KEY');
if (databaseUrl === undefined || url === undefined || key === undefined) {
  fail(
    'Set SUPABASE_DB_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env.local (or the environment).',
  );
}

const startedAt = Date.now();
const folder = join(BACKUPS_DIRECTORY, backupFolderName(startedAt));
mkdirSync(folder, { recursive: true });
say(`Writing ${folder}/ from ${describeDatabase(databaseUrl)}.`);

const files = [];
for (const { file, args } of dumpPlan(databaseUrl)) {
  // The CLI is the pinned devDependency (npm puts node_modules/.bin on PATH). Its own output is
  // shown, except what it would print about the connection.
  const run = spawnSync('supabase', [...args, '--file', join(folder, file)], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (run.status !== 0) {
    fail(`The database dump ${file} failed (is Docker running, and is SUPABASE_DB_URL right?).`);
  }
  say(`Dumped ${file}.`);
  files.push(file);
}

let objects;
try {
  const db = createClient(url, key, { auth: { persistSession: false } });
  objects = await backupObjects(db, {
    writeObject: (path, content) => {
      const target = join(folder, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    log: say,
    warn: (message) => {
      console.error(`[backup] ${message}`);
    },
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

writeFileSync(
  join(folder, MANIFEST_FILE),
  `${JSON.stringify(
    {
      createdAt: new Date(startedAt).toISOString(),
      database: files,
      attachments: { objects: objects.count, bytes: objects.bytes, skipped: objects.skipped },
    },
    null,
    2,
  )}\n`,
);
say(`Done: ${folder}/`);
